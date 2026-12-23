import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ENCRE, ROUGE, ROUGE_DEGRADE } from "@/components/cadeaux/commun";
import { HistoriqueAnnee } from "@/components/cadeaux/HistoriqueAnnee";
import { ParcoursCadeaux } from "@/components/cadeaux/ParcoursCadeaux";
import { PointRougeGratter } from "@/components/cadeaux/PointRougeGratter";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { useBonus, usePointRouge } from "@/hooks/queries";
import { lireVuLe, useNouveauxCadeaux } from "@/hooks/useNouveauxCadeaux";
import { formatFcfa, MIN_POINTS, pointsAvantConversion, pointsEnFcfa, pointsValeurFcfa } from "@/lib/points";
import type { BonusSolde } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { TAXI_ACTIF } from "@/lib/fonctionnalites";

type Statut = "disponible" | "utilise";
type Onglet = "tous" | "disponibles" | "historique";
type TypeCadeau = "taxi" | "restaurant" | "hotel" | "shopping" | "cashback";

interface Cadeau {
  id: string;
  titre: string;
  points: number;
  valeurFcfa: number;
  type: TypeCadeau;
  statut: Statut;
  badge: string;
  description: string;
  obtention: string;
  action: { ecran: Href; libelle: string };
  service: string;
  nouveau: boolean;
}

const CLE_UTILISES = "otelix_used_cadeau_ids";
const CLE_MASQUER = "otelix_hide_gift_amounts";
const PAGE = 8;

/** Libellé de base nettoyé de tout tag interne (formatCleanDescription du web). */
function descriptionPropre(brut: string): string {
  if (!brut) return "Bonus déductible sur vos services partenaires";
  const propre = brut.replace(/\[SCRATCH_DAILY\]/gi, "").replace(/\[SCRATCH_VIP\]/gi, "").replace(/\[SCRATCH_DOT\]/gi, "").replace(/:\s*\+\d+\s*pts/gi, "").trim();
  return propre.toLowerCase().includes("carte à gratter") ? "Tirage surprise quotidien" : propre;
}

/** Où et comment le cadeau s'utilise (getRewardUsageDescription du web). */
function usage(c: Cadeau): string {
  const l = c.description.toLowerCase();
  if (c.type === "taxi" || l.includes("taxi")) return "Cette réduction est liée à votre compte et sera déduite directement lors de votre prochaine course Taxi VIP.";
  if (c.type === "restaurant" || l.includes("room") || l.includes("bar") || l.includes("repas")) return "Cette réduction sera déduite directement de votre note lors de votre prochaine commande au Room Service.";
  if (c.type === "hotel" || l.includes("séjour") || l.includes("hôtel") || l.includes("hotel")) return "Cette remise sera déduite automatiquement du montant total de votre prochain séjour hôtelier.";
  if (c.type === "shopping" || l.includes("storiz")) return "Valable sur votre prochain achat d'articles ou vêtements auprès de nos enseignes partenaires.";
  return "Ce bonus est déjà crédité sur votre compte et sera déduit automatiquement sur vos prochaines réservations.";
}

const ICONE_TYPE: Record<TypeCadeau, IconName> = { taxi: "local-taxi", restaurant: "restaurant", hotel: "hotel", shopping: "checkroom", cashback: "redeem" };

/** Cadeaux = gains réels du compte (transactions positives liées à une réservation confirmée). */
function construireCadeaux(bonus: BonusSolde | undefined, utilises: string[], vuLe: number | null): Cadeau[] {
  const liste: Cadeau[] = [];
  (bonus?.transactions ?? []).forEach((tx, i) => {
    const pts = Number(tx.points) || 0;
    const valeur = tx.valeurFcfa || Math.round(pts * 0.5);
    if (pts <= 0 && valeur <= 0) return;
    if (tx.cadeauValide === false) return;
    const id = tx.id || `tx-${i}`;
    const utilise = utilises.includes(id);
    const l = (tx.label || "").toLowerCase();
    let type: TypeCadeau = "cashback";
    let action: Cadeau["action"] = { ecran: "/hotels", libelle: "Utiliser mon solde" };
    let service = "CASHBACK";
    if (l.includes("taxi")) {
      type = "taxi"; service = "TAXI VIP";
      // Taxi masqué (TAXI_ACTIF) : le gain reste utilisable comme solde.
      if (TAXI_ACTIF) action = { ecran: "/taxi", libelle: "Réserver un Taxi VIP" };
    } else if (l.includes("room") || l.includes("resto") || l.includes("repas")) {
      type = "restaurant"; action = { ecran: "/room-service", libelle: "Commander au Room Service" }; service = "RESTO";
    } else if (l.includes("séjour") || l.includes("hôtel") || l.includes("hotel")) {
      type = "hotel"; action = { ecran: "/hotels", libelle: "Découvrir les Hôtels" }; service = "HÔTEL";
    } else if (l.includes("storiz") || l.includes("mode")) {
      type = "shopping"; action = { ecran: "/boutique", libelle: "Voir Storiz Mode" }; service = "STORIZ";
    }
    liste.push({
      id,
      titre: `Bonus de ${valeur} F`,
      points: pts,
      valeurFcfa: valeur,
      type,
      statut: utilise ? "utilise" : "disponible",
      badge: utilise ? "Utilisé" : "Gagné",
      description: descriptionPropre(tx.label),
      obtention: tx.date ? `gagné le ${tx.date}` : "Récemment obtenu",
      action,
      service,
      nouveau: !utilise && vuLe !== null && Boolean(tx.createdAt) && new Date(tx.createdAt).getTime() > vuLe,
    });
  });
  return liste;
}

/**
 * Cadeaux — port de web/app/client/cadeaux : parcours (gains crédités), carte
 * de solde avec détail annuel, onglets, point rouge à gratter, grille des
 * cadeaux reçus et fenêtre de récompense. Toutes les valeurs viennent des API.
 * (La carte mystère du jour du site n'est plus proposée par le serveur :
 * /api/client/bonus/scratch renvoie toujours canScratchDaily = false.)
 */
export default function CadeauxScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { session, userId } = useAuth();
  const { Tauto } = useT();
  const queryClient = useQueryClient();
  const bonus = useBonus();
  const dot = usePointRouge();
  const { marquerVus } = useNouveauxCadeaux();

  const [vuAvant, setVuAvant] = useState<number | null>(null);
  const [utilises, setUtilises] = useState<string[]>([]);
  const [masquer, setMasquer] = useState(false);
  const [onglet, setOnglet] = useState<Onglet>("tous");
  const [limite, setLimite] = useState(PAGE);
  const [detail, setDetail] = useState(false);
  const [choisi, setChoisi] = useState<Cadeau | null>(null);
  const [gratte, setGratte] = useState(false);

  useEffect(() => {
    AsyncStorage.multiGet([CLE_UTILISES, CLE_MASQUER])
      .then(([[, u], [, m]]) => {
        try {
          const v = JSON.parse(u || "[]");
          if (Array.isArray(v)) setUtilises(v);
        } catch {
          /* mémoire locale illisible : ignorée */
        }
        setMasquer(m === "1");
      })
      .catch(() => {});
  }, []);

  // Écran ouvert : on retient la visite précédente (badges « Nouveau »), puis tout est marqué vu.
  const dernierGain = (bonus.data?.transactions ?? []).reduce<string | null>((max, t) => (t.createdAt && (!max || t.createdAt > max) ? t.createdAt : max), null);
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let actif = true;
      lireVuLe(userId).then((v) => {
        if (actif) setVuAvant((avant) => (avant === null ? v : avant));
        marquerVus(dernierGain).catch(() => {});
      });
      return () => { actif = false; };
    }, [userId, dernierGain, marquerVus]),
  );

  const cadeaux = useMemo(() => construireCadeaux(bonus.data, utilises, vuAvant), [bonus.data, utilises, vuAvant]);

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Cadeaux" />
        <Message icon="redeem" title="Vos cadeaux" text="Connectez-vous pour voir vos points et vos cadeaux." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }
  if (bonus.isLoading) return <Loading />;

  const aReserve = Boolean(bonus.data?.hasReservation);
  const points = bonus.data?.currentPoints ?? 0;
  const soldeFcfa = typeof bonus.data?.currentFcfa === "number" ? bonus.data.currentFcfa : pointsEnFcfa(points);
  const gagnes = (bonus.data?.transactions ?? []).reduce((s, t) => (Number(t.points) > 0 && t.cadeauValide !== false ? s + Number(t.points) : s), 0);
  const m = (v: string) => (masquer ? "••••" : v);

  const filtres = onglet === "disponibles" ? cadeaux.filter((c) => c.statut === "disponible") : onglet === "historique" ? cadeaux.filter((c) => c.statut === "utilise") : cadeaux;
  const affiches = filtres.slice(0, limite);
  const nbDispo = cadeaux.filter((c) => c.statut === "disponible").length;
  const nbHisto = cadeaux.filter((c) => c.statut === "utilise").length;
  const largeurCarte = (width - 32 - 10) / 2;

  const basculerMasquer = () => {
    setMasquer((v) => {
      AsyncStorage.setItem(CLE_MASQUER, v ? "0" : "1").catch(() => {});
      return !v;
    });
  };

  const changerOnglet = (o: Onglet) => {
    setOnglet(o);
    setLimite(PAGE);
  };

  // Points gagnés en grattant : appliqués tout de suite au solde affiché, puis resynchronisation.
  const credite = (_gagne: number, total: number | null) => {
    if (typeof total === "number") {
      queryClient.setQueryData<BonusSolde>(["client", "bonus", userId], (ancien) => (ancien ? { ...ancien, currentPoints: total, currentFcfa: pointsEnFcfa(total) } : ancien));
    }
    queryClient.invalidateQueries({ queryKey: ["client"] });
  };

  return (
    <View style={styles.page}>
      <ScrollView
        scrollEnabled={!gratte}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32, gap: 16 }}
        refreshControl={<RefreshControl refreshing={bonus.isRefetching || dot.isRefetching} onRefresh={() => { bonus.refetch(); dot.refetch(); }} tintColor={colors.white} />}
      >
        {/* 1. Parcours cadeaux */}
        <ParcoursCadeaux gagneFcfa={pointsValeurFcfa(gagnes)} masquer={masquer} onBasculerMasquer={basculerMasquer} />

        <Text style={styles.titre}><Tr>{"Vos cadeaux"}</Tr></Text>

        {/* 2. Carte de solde */}
        <View style={styles.solde}>
          <LinearGradient colors={["#1E1116", "#14121B", "#0A0B10"]} style={styles.soldeHaut}>
            <View style={styles.lueur} />
            <View style={styles.soldeReel}>
              <View style={styles.pointVert} />
              <Text style={styles.soldeReelTxt}><Tr>{"Solde Réel"}</Tr></Text>
            </View>
            <Image source={require("../../assets/images/otelix-logo.png")} style={{ width: 150, height: 64 }} contentFit="contain" />
          </LinearGradient>
          <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ruban}>
            <Icon name="account-balance-wallet" size={14} />
            <Text style={styles.rubanTxt}><Tr>{"Solde Cadeaux & Points OTELIX"}</Tr></Text>
          </LinearGradient>
          <View style={styles.soldeBas}>
            <View style={styles.soldeLigne}>
              <Text style={styles.soldeFcfa}>{m(soldeFcfa.toLocaleString("fr-FR"))}</Text>
              <Text style={styles.soldeDevise}>FCFA</Text>
              <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ptsPastille}>
                <Text style={styles.ptsPastilleTxt}>{m(points.toLocaleString("fr-FR"))} PTS</Text>
              </LinearGradient>
            </View>
            <Text style={styles.soldeNote}><Tr>{"Taux officiel : 1 000 Points = 500 FCFA. Déductibles sur vos réservations."}</Tr></Text>
            <Text style={styles.soldeCalcul}>
              {Tauto("Calcul :")} {m(points.toLocaleString("fr-FR"))} <Tr>pts × 0,5 =</Tr> {m(formatFcfa(pointsValeurFcfa(points)))} FCFA
            </Text>
            {points < MIN_POINTS ? (
              <View style={{ gap: 4 }}>
                <View style={styles.barre}>
                  <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: "100%", width: `${Math.min(100, (points / MIN_POINTS) * 100)}%`, borderRadius: 999 }} />
                </View>
                <Text style={styles.soldeNote}>
                  {Tauto("Convertible en argent dès 50 pts (50 pts × 0,5 = 25 FCFA).")}{" "}
                  <Text style={{ color: ROUGE, fontFamily: fonts.interBold }}>{Tauto("Encore")} {pointsAvantConversion(points)} pts</Text>
                </Text>
              </View>
            ) : null}

            {!aReserve ? (
              <Pressable onPress={() => router.push("/hotels")}>
                <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cta}>
                  <Icon name="hotel" size={17} />
                  <Text style={styles.ctaTxt}><Tr>{"Réserver pour débloquer mes Cadeaux"}</Tr></Text>
                </LinearGradient>
              </Pressable>
            ) : (
              <View style={styles.info}>
                <Icon name="check-circle" size={15} color="#10b981" />
                <Text style={styles.infoTxt}><Tr>{"1 cadeau par réservation confirmée"}</Tr></Text>
              </View>
            )}
          </View>
          <View style={styles.detailBord}>
            <Pressable onPress={() => setDetail((v) => !v)} style={styles.detailBouton} accessibilityState={{ expanded: detail }}>
              <Icon name="receipt-long" size={19} color={ROUGE} />
              <Text style={styles.detailTxt}><Tr>{"Détail"}</Tr></Text>
              <Icon name={detail ? "expand-less" : "expand-more"} size={22} color="rgba(0,0,0,0.5)" />
            </Pressable>
            {detail ? (
              <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
                <HistoriqueAnnee transactions={(bonus.data?.transactions ?? []).filter((t) => t.cadeauValide !== false)} masquer={masquer} />
              </View>
            ) : null}
          </View>
        </View>

        {/* 3. Onglets */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Puce actif={onglet === "tous"} onPress={() => changerOnglet("tous")} libelle="Tous" nombre={cadeaux.length} />
          <Puce actif={onglet === "disponibles"} onPress={() => changerOnglet("disponibles")} libelle="Disponibles" nombre={nbDispo} icone="check-circle" vert />
          <Puce actif={onglet === "historique"} onPress={() => changerOnglet("historique")} libelle="Historique" nombre={nbHisto} icone="history" />
        </ScrollView>

        {/* 4. Point rouge OTELIX : un grattage par réservation confirmée */}
        {aReserve ? (
          <View style={styles.blanc}>
            {dot.isLoading ? <ActivityIndicator color={ROUGE} style={{ paddingVertical: 40 }} /> : <PointRougeGratter statut={dot.data} onCredite={credite} onGeste={setGratte} />}
          </View>
        ) : null}

        {/* 5. Grille des cadeaux */}
        {!aReserve ? (
          <View style={[styles.blanc, { gap: 12 }]}>
            <View style={styles.videIcone}><Icon name="card-giftcard" size={26} color={ROUGE} /></View>
            <Text style={styles.videTitre}><Tr>{"Vos cadeaux arrivent avec vos réservations"}</Tr></Text>
            <Text style={styles.videTexte}><Tr>{"Chaque réservation confirmée vous rapporte un cadeau et un grattage du point rouge OTELIX. Plus vous réservez, plus vous gagnez."}</Tr></Text>
            <Pressable onPress={() => router.push("/hotels")}>
              <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cta}>
                <Icon name="travel-explore" size={17} />
                <Text style={styles.ctaTxt}><Tr>{"Découvrir les Hôtels & Réserver"}</Tr></Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : filtres.length === 0 ? (
          <View style={[styles.blanc, { gap: 10, paddingVertical: 36 }]}>
            <View style={styles.videIcone}><Icon name="card-giftcard" size={26} color={ROUGE} /></View>
            <Text style={styles.videTitre}><Tr>{"Aucun cadeau dans cette catégorie"}</Tr></Text>
            <Text style={styles.videTexte}><Tr>{"Chaque réservation d'hôtel vous rapporte des cadeaux et remises déductibles directement."}</Tr></Text>
          </View>
        ) : (
          <>
            <View style={styles.grille}>
              {affiches.map((c) => (
                <CarteCadeau key={c.id} cadeau={c} largeur={largeurCarte} onPress={() => setChoisi(c)} />
              ))}
            </View>
            {filtres.length > limite ? (
              <Pressable onPress={() => setLimite((l) => l + PAGE)} style={styles.plus}>
                <Icon name="expand-more" size={18} color="#FF4D55" />
                <Text style={styles.plusTxt}><Tr>{"Afficher plus de cadeaux"}</Tr></Text>
                <Text style={styles.plusNb}>({affiches.length} / {filtres.length})</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* 6. Fenêtre de récompense */}
      <Modal visible={choisi !== null} transparent animationType="fade" onRequestClose={() => setChoisi(null)}>
        <View style={styles.voile}>
          {choisi ? (
            <View style={styles.fenetre}>
              <Pressable onPress={() => setChoisi(null)} style={styles.fermer} accessibilityLabel={Tauto("Fermer")} hitSlop={8}>
                <Icon name="close" size={18} color={ENCRE} />
              </Pressable>
              <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fenetreIcone}>
                <Icon name={ICONE_TYPE[choisi.type]} size={30} />
              </LinearGradient>
              <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fenetreBadge}>
                <Text style={styles.fenetreBadgeTxt}>
                  {choisi.service !== "CASHBACK" ? `${Tauto(choisi.badge)} • ${choisi.service}` : Tauto(choisi.badge)}
                </Text>
              </LinearGradient>
              <Text style={styles.fenetreMontant}>
                {m(choisi.valeurFcfa.toLocaleString("fr-FR"))} <Text style={styles.fenetreDevise}>FCFA</Text>
              </Text>
              <Text style={styles.fenetrePts}>{m(choisi.points.toLocaleString("fr-FR"))} {Tauto("Points OTELIX")}</Text>
              <View style={styles.fenetreUsage}><Text style={styles.fenetreUsageTxt}>{Tauto(usage(choisi))}</Text></View>
              <Pressable
                onPress={() => {
                  const ecran = choisi.action.ecran;
                  setChoisi(null);
                  router.push(ecran);
                }}
              >
                <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cta}>
                  <Text style={styles.ctaTxt}>{Tauto(choisi.action.libelle)}</Text>
                  <Icon name="arrow-forward" size={17} />
                </LinearGradient>
              </Pressable>
              <Pressable onPress={() => setChoisi(null)} style={styles.secondaire}>
                <Text style={styles.secondaireTxt}><Tr>{"Fermer"}</Tr></Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

function Puce({ actif, onPress, libelle, nombre, icone, vert = false }: { actif: boolean; onPress: () => void; libelle: string; nombre: number; icone?: IconName; vert?: boolean }) {
  const couleur = actif ? colors.black : vert ? "#34d399" : colors.white70;
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.puce,
        vert && { borderColor: "rgba(16,185,129,0.2)" },
        actif && { backgroundColor: vert ? "#10b981" : colors.white, borderColor: vert ? "#10b981" : colors.white },
      ]}
    >
      {icone ? <Icon name={icone} size={13} color={couleur} /> : null}
      <Text style={[styles.puceTxt, { color: couleur }]}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.puceNb, { color: couleur }]}>({nombre})</Text>
    </Pressable>
  );
}

function CarteCadeau({ cadeau: c, largeur, onPress }: { cadeau: Cadeau; largeur: number; onPress: () => void }) {
  const { Tauto } = useT();
  const utilise = c.statut === "utilise";
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.carte, { width: largeur }, utilise && { opacity: 0.6 }, pressed && { transform: [{ scale: 0.98 }] }]}>
      <LinearGradient colors={utilise ? ["#0E1017", "#0E1017"] : ["#181115", "#12131D", "#0A0B10"]} style={styles.carteHaut}>
        {!utilise ? <View style={styles.lueurCarte} /> : null}
        <Image source={require("../../assets/images/otelix-logo.png")} style={[{ width: "80%", height: 52 }, utilise && { opacity: 0.25 }]} contentFit="contain" />
      </LinearGradient>
      {c.nouveau ? (
        <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.nouveau}>
          <Icon name="notifications-active" size={11} />
          <Text style={styles.nouveauTxt}><Tr>{"Nouveau"}</Tr></Text>
        </LinearGradient>
      ) : null}
      <View style={[styles.carteRuban, utilise ? styles.rubanUtilise : styles.rubanDispo]}>
        <Icon name={utilise ? "done-all" : "check-circle"} size={12} color={utilise ? "#4f46e5" : "#047857"} />
        <Text style={[styles.carteRubanTxt, { color: utilise ? "#4f46e5" : "#047857" }]}>{Tauto(c.badge)}</Text>
      </View>
      <View style={styles.carteBas}>
        <View style={styles.carteTitreLigne}>
          <Text style={[styles.carteTitre, utilise && { color: "rgba(0,0,0,0.5)" }]} numberOfLines={2}>{c.titre}</Text>
          {utilise ? (
            <View style={[styles.cartePts, { backgroundColor: "rgba(0,0,0,0.05)" }]}><Text style={[styles.cartePtsTxt, { color: "rgba(0,0,0,0.4)" }]}>{c.points.toLocaleString("fr-FR")} pts</Text></View>
          ) : (
            <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cartePts}>
              <Text style={styles.cartePtsTxt}>{c.points.toLocaleString("fr-FR")} pts</Text>
            </LinearGradient>
          )}
        </View>
        <Text style={styles.carteDesc} numberOfLines={2}>{Tauto(c.description)}</Text>
        <View style={styles.cartePied}>
          {c.nouveau ? (
            <Text style={styles.carteAction} numberOfLines={1}><Tr>{"Touchez pour utiliser votre cadeau"}</Tr></Text>
          ) : (
            <Text style={styles.carteDate} numberOfLines={1}>{c.obtention}</Text>
          )}
          <Icon name="arrow-forward" size={13} color={ROUGE} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#0B0C10" },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18, paddingHorizontal: 4 },
  solde: { borderRadius: 22, overflow: "hidden", backgroundColor: colors.white },
  soldeHaut: { height: 128, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  lueur: { position: "absolute", width: 190, height: 190, borderRadius: 95, backgroundColor: "rgba(229,0,10,0.18)" },
  soldeReel: { position: "absolute", top: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.4)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
  pointVert: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#34d399" },
  soldeReelTxt: { color: "rgba(255,255,255,0.7)", fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.8 },
  ruban: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 6 },
  rubanTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.8 },
  soldeBas: { padding: 16, gap: 8 },
  soldeLigne: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: 8 },
  soldeFcfa: { color: ENCRE, fontFamily: fonts.syneExtraBold, fontSize: 30 },
  soldeDevise: { color: "rgba(0,0,0,0.5)", fontFamily: fonts.interBold, fontSize: 13 },
  ptsPastille: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, alignSelf: "center" },
  ptsPastilleTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  soldeNote: { color: "rgba(0,0,0,0.55)", fontFamily: fonts.inter, fontSize: 11, lineHeight: 16 },
  soldeCalcul: { color: ENCRE, fontFamily: fonts.interSemiBold, fontSize: 11 },
  barre: { height: 6, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.08)", overflow: "hidden" },
  cta: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 14, borderRadius: 18, marginTop: 4 },
  ctaTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13 },
  info: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 10, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.04)", borderWidth: 1, borderColor: "rgba(0,0,0,0.1)", marginTop: 4 },
  infoTxt: { color: "rgba(0,0,0,0.6)", fontFamily: fonts.interSemiBold, fontSize: 12 },
  detailBord: { borderTopWidth: 1, borderTopColor: "rgba(0,0,0,0.06)" },
  detailBouton: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  detailTxt: { flex: 1, color: ENCRE, fontFamily: fonts.interBold, fontSize: 14 },
  puce: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
  puceTxt: { fontFamily: fonts.interBold, fontSize: 12 },
  puceNb: { fontFamily: fonts.interMedium, fontSize: 10, opacity: 0.75 },
  blanc: { alignItems: "center", paddingVertical: 24, paddingHorizontal: 20, borderRadius: 24, backgroundColor: colors.white },
  videIcone: { width: 54, height: 54, borderRadius: 27, backgroundColor: "rgba(229,0,10,0.1)", borderWidth: 1, borderColor: "rgba(229,0,10,0.2)", alignItems: "center", justifyContent: "center" },
  videTitre: { color: ENCRE, fontFamily: fonts.interBold, fontSize: 14, textAlign: "center" },
  videTexte: { color: "rgba(0,0,0,0.55)", fontFamily: fonts.inter, fontSize: 12, textAlign: "center", lineHeight: 17, maxWidth: 300 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  carte: { borderRadius: 18, overflow: "hidden", backgroundColor: colors.white },
  carteHaut: { height: 112, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  lueurCarte: { position: "absolute", width: 130, height: 130, borderRadius: 65, backgroundColor: "rgba(229,0,10,0.18)" },
  nouveau: { position: "absolute", top: 8, right: 8, flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  nouveauTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 9, textTransform: "uppercase", letterSpacing: 0.6 },
  carteRuban: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 4, borderTopWidth: 1, borderBottomWidth: 1 },
  rubanDispo: { backgroundColor: "#ecfdf5", borderColor: "#a7f3d0" },
  rubanUtilise: { backgroundColor: "#eef2ff", borderColor: "#e0e7ff" },
  carteRubanTxt: { fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.8 },
  carteBas: { padding: 10, gap: 6, flex: 1 },
  carteTitreLigne: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 4 },
  carteTitre: { flex: 1, color: ENCRE, fontFamily: fonts.interBold, fontSize: 13, lineHeight: 17 },
  cartePts: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  cartePtsTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10 },
  carteDesc: { color: "rgba(0,0,0,0.55)", fontFamily: fonts.inter, fontSize: 10, lineHeight: 14 },
  cartePied: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: "rgba(0,0,0,0.06)", marginTop: "auto" },
  carteDate: { flex: 1, color: "rgba(0,0,0,0.45)", fontFamily: fonts.inter, fontSize: 10 },
  carteAction: { flex: 1, color: ROUGE, fontFamily: fonts.interBold, fontSize: 10 },
  plus: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, alignSelf: "center", paddingHorizontal: 20, paddingVertical: 11, borderRadius: 18, backgroundColor: colors.white },
  plusTxt: { color: ENCRE, fontFamily: fonts.interBold, fontSize: 12 },
  plusNb: { color: "rgba(0,0,0,0.4)", fontFamily: fonts.inter, fontSize: 10 },
  voile: { flex: 1, backgroundColor: "rgba(0,0,0,0.85)", alignItems: "center", justifyContent: "center", padding: 16 },
  fenetre: { width: "100%", maxWidth: 380, borderRadius: 26, backgroundColor: colors.white, padding: 24, gap: 12, alignItems: "stretch" },
  fermer: { position: "absolute", top: 14, right: 14, zIndex: 2, width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.05)", alignItems: "center", justifyContent: "center" },
  fenetreIcone: { alignSelf: "center", width: 64, height: 64, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  fenetreBadge: { alignSelf: "center", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  fenetreBadgeTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.8 },
  fenetreMontant: { color: ENCRE, fontFamily: fonts.syneExtraBold, fontSize: 32, textAlign: "center" },
  fenetreDevise: { fontSize: 20, color: "rgba(0,0,0,0.5)" },
  fenetrePts: { color: ROUGE, fontFamily: fonts.interBold, fontSize: 12, textAlign: "center", marginTop: -8 },
  fenetreUsage: { padding: 14, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.04)", borderWidth: 1, borderColor: "rgba(0,0,0,0.06)" },
  fenetreUsageTxt: { color: ENCRE, fontFamily: fonts.inter, fontSize: 12, lineHeight: 18, textAlign: "center" },
  secondaire: { paddingVertical: 10, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.04)", alignItems: "center" },
  secondaireTxt: { color: "rgba(0,0,0,0.5)", fontFamily: fonts.interSemiBold, fontSize: 12 },
});
