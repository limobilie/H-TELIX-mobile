import { useT } from "@/providers/LangProvider";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CreateurDemandes } from "@/components/createur/CreateurDemandes";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { api, ApiError } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { dateCourte, fcfa, nombre } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

/** Réponse de GET /api/createur/dashboard (tous les montants sont calculés par le serveur). */
interface Mois {
  mois: string;
  vuesEligibles: number;
  nbPrivilege: number;
  nbPrestige: number;
  objectifPrivilege: number;
  objectifPrestige: number;
  statut: "en_cours" | "atteint" | "non_atteint";
  montantRetenu: number;
}
interface VideoCreateur {
  id: string;
  caption: string;
  title: string | null;
  createdAt: string;
  remunerationSuspendue: boolean;
  vuesTotales: number;
  vuesEligibles: number;
  vuesExclues: number;
  vuesEnAttente: number;
}
interface Tableau {
  createur: { statut: string; motifStatut: string | null; code: string; lienParrainage: string };
  parametres: {
    tauxVueFcfa: number;
    objectifPrivilege: number;
    objectifPrestige: number;
    tauxCommissionPct: number;
    dureeCommissionMois: number;
    reductionBienvenuePct: number;
  };
  moisCourant: Mois | null;
  historique: Mois[];
  periodeCourante: { libelle: string; vuesEligibles: number; montantTheorique: number; montantRetenuEstime: number };
  videos: VideoCreateur[];
  totauxVideos: { vuesTotales: number; vuesEligibles: number; vuesExclues: number; remunerationTheorique: number };
  parrainages: { id: string; hotel: string; formule: string | null; statutParrainage: string; commissionJusquau: string | null }[];
  totauxCommissions: { nbHotels: number; paiementsConfirmes: number; generees: number; enAttente: number; payees: number };
  totauxVues: { enAttenteValidation: number; valides: number; payes: number };
  releves: { id: string; periode: string; montantFinal: number }[];
  commissions: { id: string; hotel: string; encaisse_at: string | null; montant_du: number }[];
}

const STATUT_CREATEUR: Record<string, { label: string; color: string }> = {
  en_attente: { label: "En attente de validation", color: colors.amber },
  actif: { label: "Actif", color: colors.success },
  suspendu: { label: "Suspendu", color: "#fca5a5" },
  desactive: { label: "Désactivé", color: colors.white60 },
};
const STATUT_MOIS: Record<string, { label: string; color: string }> = {
  en_cours: { label: "En cours", color: colors.amber },
  atteint: { label: "Atteint", color: colors.success },
  non_atteint: { label: "Non atteint — vues non rémunérées", color: "#fca5a5" },
};
const STATUT_PARRAINAGE: Record<string, string> = {
  inscrit: "Inscrit — pas encore abonné",
  abonne: "Abonné — paiement confirmé",
  annule: "Abonnement annulé",
  rembourse: "Paiement remboursé",
  fraude_suspectee: "En vérification",
  refuse: "Refusé",
};

const MOIS_NOMS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const moisLabel = (iso: string) => {
  const [a, m] = iso.split("-").map(Number);
  return `${MOIS_NOMS[(m || 1) - 1]} ${a}`;
};

/**
 * Espace créateur — consultation de web/app/createur/tableau-de-bord :
 * objectifs du mois, vues, vidéos, parrainages et historique financier.
 * Les montants estimés restent signalés comme tels, jamais comme payés.
 */
export default function CreateurScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [toutesVideos, setToutesVideos] = useState(false);
  const tableau = useQuery({
    queryKey: ["createur", "dashboard", session?.user.id],
    enabled: Boolean(session),
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
    queryFn: () => api<Tableau>("/api/createur/dashboard"),
  });

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Espace créateur" />
        <Message icon="video-library" title="Espace créateur" text="Connectez-vous pour suivre vos vidéos et vos gains." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
        <View style={{ paddingHorizontal: 24, paddingBottom: insets.bottom + 24 }}>
          <Button label="Devenir créateur" icon="video-library" variant="secondary" onPress={() => router.push("/inscription-createur")} />
        </View>
      </View>
    );
  }
  if (tableau.isLoading) return <Loading />;
  if (tableau.isError || !tableau.data) {
    const pasInscrit = tableau.error instanceof ApiError && tableau.error.status === 404;
    return (
      <View style={styles.page}>
        <ScreenHeader title="Espace créateur" />
        {pasInscrit ? (
          <Message
            icon="video-library"
            title="Programme OTELIX Créateur"
            text="Publiez des vidéos, parrainez des hôtels et soyez rémunéré. Le Compte Créateur se crée avec une adresse e-mail dédiée."
            actionLabel="Devenir créateur"
            onAction={() => router.push("/inscription-createur")}
          />
        ) : (
          <Message icon="error-outline" title="Tableau de bord indisponible" actionLabel="Réessayer" onAction={() => tableau.refetch()} />
        )}
      </View>
    );
  }

  const d = tableau.data;
  const c = d.createur;
  const p = d.parametres;
  const m = d.moisCourant;
  const statut = STATUT_CREATEUR[c.statut] ?? STATUT_CREATEUR.en_attente;
  const videos = toutesVideos ? d.videos : d.videos.slice(0, 5);

  return (
    <View style={styles.page}>
      <ScreenHeader title="Espace créateur" />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={tableau.isRefetching} onRefresh={() => { tableau.refetch(); }} tintColor={colors.white} />}
      >
        <View style={styles.statut}>
          <Text style={styles.muted}><Tr>{"Statut du compte"}</Tr></Text>
          <Text style={[styles.badge, { color: statut.color, borderColor: statut.color }]}>{statut.label}</Text>
        </View>
        {c.motifStatut ? <Text style={styles.muted}>{c.motifStatut}</Text> : null}

        <Button label="Publier une vidéo" icon="add" onPress={() => router.push("/publier")} />

        {m ? (
          <Carte titre={`Objectifs de ${moisLabel(m.mois)}`} icon="flag">
            <Objectif label="Hôtels Privilège recrutés" valeur={m.nbPrivilege} max={m.objectifPrivilege} />
            <Objectif label="Hôtels Prestige recrutés" valeur={m.nbPrestige} max={m.objectifPrestige} />
            <View style={styles.rangee}>
              <Text style={styles.muted}><Tr>{"Statut du mois"}</Tr></Text>
              <Text style={[styles.fort, { color: STATUT_MOIS[m.statut]?.color ?? colors.white }]}>{STATUT_MOIS[m.statut]?.label ?? m.statut}</Text>
            </View>
            <Text style={styles.note}>
              <Tr>{"Les deux objectifs sont cumulatifs. Un hôtel compte dès que son premier abonnement est payé et confirmé. Les vues d’un mois ne sont rémunérées que si ce mois est atteint ; vos commissions de parrainage restent dues dans tous les cas."}</Tr></Text>
          </Carte>
        ) : null}

        <Carte titre={`Période en cours${d.periodeCourante.libelle ? ` — ${d.periodeCourante.libelle}` : ""}`} icon="date-range">
          <View style={styles.grille}>
            <Stat label="Vues éligibles" valeur={nombre(d.periodeCourante.vuesEligibles)} />
            <Stat label="Rémunération théorique" valeur={fcfa(d.periodeCourante.montantTheorique)} aide={`${p.tauxVueFcfa} FCFA / vue éligible`} />
          </View>
          <Stat label="Montant retenu (estimation)" valeur={fcfa(d.periodeCourante.montantRetenuEstime)} aide="Mois atteints uniquement — validé à la clôture, non payé" />
        </Carte>

        <Carte titre="Mes vidéos" icon="video-library">
          <View style={styles.grille}>
            <Stat label="Vues totales" valeur={nombre(d.totauxVideos.vuesTotales)} />
            <Stat label="Vues éligibles" valeur={nombre(d.totauxVideos.vuesEligibles)} />
            <Stat label="Vues exclues" valeur={nombre(d.totauxVideos.vuesExclues)} />
            <Stat label="Rémunération théorique" valeur={fcfa(d.totauxVideos.remunerationTheorique)} aide="Avant contrôle des objectifs" />
          </View>
          {d.videos.length === 0 ? (
            <Text style={styles.muted}><Tr>{"Aucune vidéo publiée pour le moment."}</Tr></Text>
          ) : (
            videos.map((v) => (
              <View key={v.id} style={styles.ligne}>
                <Text style={styles.fort} numberOfLines={1}>{v.title || v.caption || T("Vidéo sans titre")}</Text>
                <Text style={styles.muted}>
                  {nombre(v.vuesTotales)} <Tr>vues ·</Tr> {nombre(v.vuesEligibles)} <Tr>éligibles ·</Tr> {nombre(v.vuesExclues)} exclues
                  {v.vuesEnAttente ? ` · ${T("{n} en vérification", { n: nombre(v.vuesEnAttente) })}` : ""}
                </Text>
                {v.remunerationSuspendue ? <Text style={[styles.muted, { color: "#fca5a5" }]}><Tr>{"Rémunération suspendue pour vérification"}</Tr></Text> : null}
              </View>
            ))
          )}
          {d.videos.length > 5 ? (
            <Pressable onPress={() => setToutesVideos((v) => !v)}>
              <Text style={styles.lien}>{toutesVideos ? T("Voir moins") : T("Voir les {n} vidéos", { n: d.videos.length })}</Text>
            </Pressable>
          ) : null}
        </Carte>

        <Carte titre="Parrainer un hôtel" icon="handshake">
          <Text style={styles.note}>
            <Tr>Chaque nouvel hôtel qui s’inscrit avec votre code obtient</Tr> {p.reductionBienvenuePct} <Tr>% sur un mois de son premier abonnement. Vous touchez</Tr> {p.tauxCommissionPct} <Tr>% de chaque paiement encaissé pendant</Tr> {p.dureeCommissionMois} <Tr>mois.</Tr>
          </Text>
          <View style={styles.code}>
            <Text style={styles.muted}><Tr>{"Votre code"}</Tr></Text>
            <Text style={styles.codeValeur} selectable>{c.code}</Text>
          </View>
          <Button
            label="Partager mon lien"
            icon="share"
            variant="secondary"
            onPress={() => Share.share({ message: `Inscrivez votre établissement sur OTELIX avec mon code ${c.code} : ${c.lienParrainage}` }).catch(() => {})}
          />
        </Carte>

        <Carte titre="Mes hôtels parrainés et commissions" icon="apartment">
          <View style={styles.grille}>
            <Stat label="Hôtels parrainés" valeur={nombre(d.totauxCommissions.nbHotels)} />
            <Stat label="Paiements confirmés" valeur={nombre(d.totauxCommissions.paiementsConfirmes)} />
            <Stat label="Commissions générées" valeur={fcfa(d.totauxCommissions.generees)} />
            <Stat label="En attente" valeur={fcfa(d.totauxCommissions.enAttente)} aide="Non payé" />
            <Stat label="Payées" valeur={fcfa(d.totauxCommissions.payees)} />
          </View>
          {d.parrainages.length === 0 ? (
            <Text style={styles.muted}><Tr>{"Aucun hôtel parrainé pour le moment."}</Tr></Text>
          ) : (
            d.parrainages.map((h) => (
              <View key={h.id} style={styles.ligne}>
                <Text style={styles.fort} numberOfLines={1}>{h.hotel}</Text>
                <Text style={styles.muted}>
                  {STATUT_PARRAINAGE[h.statutParrainage] ?? h.statutParrainage}
                  {h.formule ? ` · ${h.formule}` : ""}
                </Text>
                {h.commissionJusquau ? <Text style={styles.muted}><Tr>Commissions jusqu’au</Tr> {dateCourte(h.commissionJusquau)}</Text> : null}
              </View>
            ))
          )}
        </Carte>

        {d.historique.length > 0 ? (
          <Carte titre="Historique des mois" icon="history">
            {d.historique.map((h) => (
              <View key={h.mois} style={styles.ligne}>
                <View style={styles.rangee}>
                  <Text style={[styles.fort, { textTransform: "capitalize" }]}>{moisLabel(h.mois)}</Text>
                  <Text style={[styles.petit, { color: STATUT_MOIS[h.statut]?.color ?? colors.white }]}>
                    {h.statut === "non_atteint" ? T("Non atteint") : STATUT_MOIS[h.statut]?.label ?? h.statut}
                  </Text>
                </View>
                <Text style={styles.muted}>
                  <Tr>Privilège</Tr> {h.nbPrivilege}/{h.objectifPrivilege} <Tr>· Prestige</Tr> {h.nbPrestige}/{h.objectifPrestige} · {nombre(h.vuesEligibles)} <Tr>vues éligibles</Tr>
                </Text>
                <Text style={styles.muted}><Tr>Montant retenu (estimation) :</Tr> {fcfa(h.montantRetenu)}</Text>
              </View>
            ))}
          </Carte>
        ) : null}

        <Carte titre="Historique financier" icon="account-balance-wallet">
          <View style={styles.grille}>
            <Stat label="Vues — en attente de validation" valeur={fcfa(d.totauxVues.enAttenteValidation)} />
            <Stat label="Vues — validées" valeur={fcfa(d.totauxVues.valides)} />
            <Stat label="Vues — payées" valeur={fcfa(d.totauxVues.payes)} />
          </View>
          <Pressable onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/createur/tableau-de-bord`)}>
            <Text style={styles.lien}><Tr>{"Relevés détaillés sur le site"}</Tr></Text>
          </Pressable>
        </Carte>

        {/* Demandes : hôtel non référencé (§5.2), contestations (§3.4) — comme le web. */}
        <CreateurDemandes
          releves={(d.releves ?? []).map((r) => ({ id: r.id, label: `${r.periode} · ${fcfa(r.montantFinal)}` }))}
          commissions={(d.commissions ?? []).map((cm) => ({ id: cm.id, label: `${cm.hotel} · ${cm.encaisse_at ? dateCourte(cm.encaisse_at) : "—"} · ${fcfa(cm.montant_du)}` }))}
          parrainages={d.parrainages.map((h) => ({ id: h.id, label: h.hotel }))}
        />
      </ScrollView>
    </View>
  );
}

function Carte({ titre, icon, children }: { titre: string; icon: IconName; children: ReactNode }) {
  return (
    <View style={styles.carte}>
      <View style={styles.carteHead}>
        <Icon name={icon} size={20} color="#FF4D55" />
        <Text style={styles.carteTitre}><Tr>{titre}</Tr></Text>
      </View>
      {children}
    </View>
  );
}

function Stat({ label, valeur, aide }: { label: string; valeur: string; aide?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}><Tr>{label}</Tr></Text>
      <Text style={styles.statValeur}>{valeur}</Text>
      {aide ? <Text style={styles.statAide}>{aide}</Text> : null}
    </View>
  );
}

function Objectif({ label, valeur, max }: { label: string; valeur: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((valeur / max) * 100)) : 0;
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.rangee}>
        <Text style={styles.muted}><Tr>{label}</Tr></Text>
        <Text style={styles.fort}>{valeur} / {max}</Text>
      </View>
      <View style={styles.barre}>
        <View style={[styles.barreRemplie, { width: `${pct}%` }, pct >= 100 && { backgroundColor: colors.success }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  statut: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  badge: { fontFamily: fonts.interBold, fontSize: 12, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  carte: { borderRadius: 20, padding: 16, gap: 12, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: colors.white10 },
  carteHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  carteTitre: { flex: 1, color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { flexGrow: 1, flexBasis: "45%", padding: 12, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.3)", borderWidth: 1, borderColor: colors.white10 },
  statLabel: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  statValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16, marginTop: 2 },
  statAide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 10, marginTop: 2 },
  rangee: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  barre: { height: 8, borderRadius: 4, backgroundColor: colors.white10, overflow: "hidden" },
  barreRemplie: { height: "100%", backgroundColor: colors.otelixRed },
  ligne: { gap: 3, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  fort: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  petit: { fontFamily: fonts.interSemiBold, fontSize: 12 },
  muted: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, lineHeight: 17 },
  note: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, lineHeight: 18 },
  lien: { color: "#FF4D55", fontFamily: fonts.interSemiBold, fontSize: 13 },
  code: { padding: 12, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.35)", borderWidth: 1, borderColor: colors.white10 },
  codeValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20, marginTop: 2 },
});
