import { Image } from "expo-image";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SectionConnexion } from "@/components/compte/SectionConnexion";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useFeedSubscription } from "@/hooks/useFeedSubscription";
import { useSocialHotel, type CompteSocialHotel } from "@/hooks/profil-hotel";
import { dateCourte, nomVoyageur } from "@/lib/format";
import { apresFermeture } from "@/lib/apresFermeture";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Fenêtres du propriétaire sur sa fiche hôtel — ports de
 * web/app/hotels/[id]/page.tsx HotelSettingsModal (⚙) — les notifications vont dans la cloche des onglets —
 * et HotelSocialListsModal (Abonnements / Fans). Les liens du site mènent
 * aux écrans natifs équivalents de l'espace pro.
 */

export function ParametresHotelSheet({ visible, onClose, nonLues, peutFaireLive, onNotifications }: {
  visible: boolean; onClose: () => void; nonLues: number; peutFaireLive: boolean; onNotifications: () => void;
}) {
  // Navigation après la fermeture du tiroir (sinon l'écran ouvert peut rester figé).
  const aller = (chemin: string) => { onClose(); apresFermeture(() => router.push(chemin as never)); };
  return (
    <Sheet visible={visible} onClose={onClose} title="Paramètres et compte" icon="settings">
      <Groupe titre="Mon établissement">
        <Ligne icone="edit" titre="Modifier la fiche de l'établissement" sousTitre="Nom, description, photos, adresse" onPress={() => aller("/pro/etablissement")} />
        <Ligne icone="space-dashboard" titre="Mon espace" sousTitre="Tableau de bord de gestion de l'hôtel" onPress={() => aller("/pro/hotel")} />
        <Ligne icone="hotel" titre="Chambres" sousTitre="Tarifs et disponibilités" onPress={() => aller("/pro/chambres")} />
        <Ligne icone="event-available" titre="Réservations" onPress={() => aller("/pro/reservations")} />
      </Groupe>
      <Groupe titre="Activité">
        <Ligne icone="notifications" titre="Notifications" badge={nonLues || undefined} onPress={() => { onClose(); apresFermeture(onNotifications); }} />
        {peutFaireLive ? <Ligne icone="videocam" titre="Lancer un live" sousTitre="En direct avec vos abonnés" onPress={() => aller("/lives/diffuser")} /> : null}
      </Groupe>
      <Groupe titre="Abonnement & paiements">
        <Ligne icone="workspace-premium" titre="Mon abonnement" sousTitre="Formule OTELIX et renouvellement" onPress={() => aller("/pro/abonnement")} />
        <Ligne icone="account-balance" titre="Moyen de versement" sousTitre="Où recevoir l'argent de vos réservations" onPress={() => aller("/pro/parametres")} />
      </Groupe>
      {/* Mentions légales et version : l'ancien écran compte y menait aussi. */}
      <Groupe titre="OTELIX">
        <Ligne icone="info-outline" titre="À propos d'OTELIX" sousTitre="Informations légales, version de l'appli" onPress={() => aller("/a-propos")} />
      </Groupe>
      <SectionConnexion />
    </Sheet>
  );
}

function Groupe({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.groupe}><Tr>{titre}</Tr></Text>
      <View style={styles.groupeCorps}>{children}</View>
    </View>
  );
}

function Ligne({ icone, titre, sousTitre, badge, onPress }: { icone: IconName; titre: string; sousTitre?: string; badge?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.ligne} accessibilityRole="button">
      <Icon name={icone} size={20} color={colors.white70} />
      <View style={{ flex: 1 }}>
        <Text style={styles.ligneTitre}><Tr>{titre}</Tr></Text>
        {sousTitre ? <Text style={styles.ligneSous}><Tr>{sousTitre}</Tr></Text> : null}
      </View>
      {badge ? <Text style={styles.badge}>{badge}</Text> : null}
      <Icon name="chevron-right" size={18} color={colors.white50} />
    </Pressable>
  );
}

export type OngletSocialHotel = "abonnements" | "fans";

export function SocialHotelSheet({ hotelId, onglet, onOnglet, onClose, nbAbonnements, nbFans }: {
  hotelId: string; onglet: OngletSocialHotel | null; onOnglet: (o: OngletSocialHotel) => void; onClose: () => void; nbAbonnements: number; nbFans: number;
}) {
  const { T } = useT();
  const q = useSocialHotel(hotelId, onglet !== null);
  const d = q.data;
  const ouvrir = (href: string) => { onClose(); apresFermeture(() => router.push(href as never)); };

  return (
    <Sheet visible={onglet !== null} onClose={onClose} title={onglet === "fans" ? "Fans" : "Abonnements"} icon="groups">
      <View style={styles.onglets}>
        {(["abonnements", "fans"] as const).map((o) => (
          <Pressable key={o} onPress={() => onOnglet(o)} style={[styles.onglet, onglet === o && styles.ongletActif]} accessibilityRole="tab">
            <Text style={[styles.ongletTexte, onglet === o && { color: colors.white }]}>
              {T(o === "fans" ? "Fans" : "Abonnements")} ({o === "fans" ? nbFans : nbAbonnements})
            </Text>
          </Pressable>
        ))}
      </View>
      {q.isLoading || !d ? (
        <ActivityIndicator color={colors.white} style={{ marginVertical: 24 }} />
      ) : onglet === "fans" ? (
        d.fans.length === 0 && d.anonymousFans === 0 ? (
          <Vide icone="diversity-3" titre="Pas encore de fans" texte="Les voyageurs qui s'abonnent à votre établissement apparaîtront ici." />
        ) : (
          <View style={{ gap: 8 }}>
            {d.fans.map((f) => (
              <LigneVoyageur key={f.id} c={f} dateLabel="Fan depuis le" suivreLabel="S'abonner en retour" onPress={() => ouvrir(`/voyageurs/${f.id}`)} />
            ))}
            {d.anonymousFans > 0 ? <Text style={styles.anonymes}>{T("+ {n} visiteur(s) non connecté(s)", { n: d.anonymousFans })}</Text> : null}
          </View>
        )
      ) : d.travelers.length === 0 && d.places.length === 0 ? (
        <Vide icone="groups" titre="Aucun abonnement" texte="Abonnez-vous à des voyageurs, hôtels ou partenaires avec le bouton + sous leur photo dans le fil." />
      ) : (
        <View style={{ gap: 14 }}>
          {d.travelers.length ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.groupe}>{T("Voyageurs")} ({d.travelers.length})</Text>
              {d.travelers.map((t) => (
                <LigneVoyageur key={t.id} c={t} dateLabel="Suivi depuis le" suivreLabel="S'abonner" onPress={() => ouvrir(`/voyageurs/${t.id}`)} />
              ))}
            </View>
          ) : null}
          {d.places.length ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.groupe}>{T("Hôtels & partenaires")} ({d.places.length})</Text>
              {d.places.map((p) => (
                <Pressable key={p.id} style={styles.compte} onPress={() => ouvrir(p.partnerId ? `/partenaires/${p.partnerId}` : `/hotels/${p.hotelId}`)}>
                  <Avatar url={p.logoUrl} initiale={p.nom.charAt(0)} carre />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.compteNom} numberOfLines={1}>{p.nom}</Text>
                    <Text style={styles.compteDetail} numberOfLines={1}>{[p.ville, p.pays].filter(Boolean).join(", ")}</Text>
                  </View>
                  <Icon name="chevron-right" size={18} color={colors.white50} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      )}
    </Sheet>
  );
}

function LigneVoyageur({ c, dateLabel, suivreLabel, onPress }: { c: CompteSocialHotel; dateLabel: string; suivreLabel: string; onPress: () => void }) {
  const { Tauto } = useT();
  const abo = useFeedSubscription({ travelerId: c.id });
  // Nom complet (jamais le @username — invariant web).
  const nom = nomVoyageur(c.fullName) !== "Voyageur" ? nomVoyageur(c.fullName) : nomVoyageur((c.username ?? "").replace(/^@/, ""));
  return (
    <Pressable style={styles.compte} onPress={onPress} accessibilityRole="button">
      <Avatar url={c.avatarUrl} initiale={nom.charAt(0)} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Text style={styles.compteNom} numberOfLines={1}>{nom}</Text>
          {c.isCertified ? <Icon name="verified" size={14} color={colors.verified} /> : null}
        </View>
        <Text style={styles.compteDetail}>{Tauto(dateLabel)} {dateCourte(c.followedAt)}</Text>
      </View>
      {!abo.canSubscribe ? null : (
        <Pressable onPress={abo.toggle} disabled={abo.isPending} style={[styles.suivre, abo.isSubscribed && styles.suivreActif]}>
          <Text style={styles.suivreTexte}>{Tauto(abo.isSubscribed ? "Abonné" : suivreLabel)}</Text>
        </Pressable>
      )}
    </Pressable>
  );
}

function Avatar({ url, initiale, carre = false }: { url: string | null; initiale: string; carre?: boolean }) {
  return (
    <View style={[styles.avatar, carre && { borderRadius: 10 }]}>
      {/* Avatar / logo uniquement, jamais la couverture (invariant web). */}
      {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Text style={styles.initiale}>{(initiale || "?").toUpperCase()}</Text>}
    </View>
  );
}

function Vide({ icone, titre, texte }: { icone: IconName; titre: string; texte: string }) {
  return (
    <View style={styles.vide}>
      <Icon name={icone} size={36} color="#E5000A" />
      <Text style={styles.videTitre}><Tr>{titre}</Tr></Text>
      <Text style={styles.videTexte}><Tr>{texte}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notif: { flexDirection: "row", gap: 10, padding: 12, borderRadius: 4, borderWidth: 1 },
  notifLue: { backgroundColor: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.05)" },
  notifNonLue: { backgroundColor: "rgba(255,255,255,0.06)", borderColor: colors.white20 },
  notifIcone: { width: 32, height: 32, borderRadius: 3, backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  notifTitre: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12, flex: 1 },
  notifDate: { color: "rgba(255,255,255,0.4)", fontFamily: fonts.inter, fontSize: 10 },
  notifTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11, lineHeight: 15 },
  ligneEntre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  vide: { alignItems: "center", gap: 6, paddingVertical: 28, paddingHorizontal: 12 },
  videTitre: { color: colors.white, fontFamily: fonts.interBold, fontSize: 14, textAlign: "center" },
  videTexte: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, textAlign: "center" },
  bouton: { flex: 1, height: 40, borderRadius: 3, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  boutonTexte: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 11, textTransform: "uppercase", letterSpacing: 1, textAlign: "center" },
  groupe: { color: colors.white50, fontFamily: fonts.interBold, fontSize: 11, textTransform: "uppercase", letterSpacing: 1, paddingHorizontal: 4 },
  groupeCorps: { borderRadius: 16, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: colors.white10, overflow: "hidden" },
  ligne: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white10 },
  ligneTitre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  ligneSous: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, marginTop: 1 },
  badge: { minWidth: 20, paddingHorizontal: 6, height: 20, borderRadius: 10, backgroundColor: "#e50914", color: colors.white, fontFamily: fonts.interBold, fontSize: 11, textAlign: "center", lineHeight: 20, overflow: "hidden" },
  onglets: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: colors.white10 },
  onglet: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: "center" },
  ongletActif: { backgroundColor: "#E5000A" },
  ongletTexte: { color: colors.white60, fontFamily: fonts.interBold, fontSize: 12 },
  anonymes: { color: "rgba(255,255,255,0.4)", fontFamily: fonts.inter, fontSize: 11, textAlign: "center", paddingTop: 4 },
  compte: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: colors.white10 },
  compteNom: { color: colors.white, fontFamily: fonts.interBold, fontSize: 14, flexShrink: 1 },
  compteDetail: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11, marginTop: 1 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  initiale: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  suivre: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: "#E5000A" },
  suivreActif: { backgroundColor: colors.white10, borderWidth: 1, borderColor: colors.white20 },
  suivreTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11 },
});
