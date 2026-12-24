import { useT } from "@/providers/LangProvider";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoutonCadre, CADRE } from "@/components/ui/BoutonCadre";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Loading, Message } from "@/components/ui/States";
import { useClientProfile, useClientStays } from "@/hooks/queries";
import { useNouveauxCadeaux } from "@/hooks/useNouveauxCadeaux";
import { dateCourte, fcfa, nombre } from "@/lib/format";
import type { SejourTimeline } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts, TAB_BAR_HEIGHT } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";
import { accueilPro } from "@/lib/espaces";
import { TAXI_ACTIF } from "@/lib/fonctionnalites";

// Rôles qui ont un espace professionnel (écran /pro, voir lib/espaces.ts).
const ROLES_PRO = ["hotel_admin", "hotel_staff", "superadmin", "super_admin", "comptable", "commercial", "responsable_commercial", "partenaire"];

const STATUTS: Record<string, { label: string; color: string }> = {
  confirmee: { label: "Confirmée", color: colors.success },
  en_attente: { label: "En attente", color: colors.amber },
  en_cours: { label: "En cours", color: colors.otelixRed },
  check_in: { label: "En cours", color: colors.otelixRed },
  terminee: { label: "Terminée", color: colors.white50 },
  check_out: { label: "Terminée", color: colors.white50 },
  annulee: { label: "Annulée", color: colors.white50 },
};

/**
 * Écran « compte » (identité, points, carnet, raccourcis) : utilisé par
 * l'onglet Profil des comptes professionnels, qui n'ont pas de profil
 * voyageur (comme sur le site, où ils arrivent sur leur espace).
 */
export function EcranCompte() {
  const insets = useSafeAreaInsets();
  const { session, role, signOut } = useAuth();
  const profil = useClientProfile();
  const sejours = useClientStays();
  const cadeaux = useNouveauxCadeaux();

  if (!session) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Message
          icon="person"
          title="Mon profil"
          text="Connectez-vous pour retrouver votre carnet de voyage, vos séjours et vos points."
          actionLabel="Se connecter"
          onAction={() => router.push("/connexion")}
        />
        <View style={{ paddingHorizontal: 24, paddingBottom: insets.bottom + TAB_BAR_HEIGHT + 24 }}>
          <BoutonCadre label="À propos d'OTELIX" icon="info-outline" onPress={() => router.push("/a-propos")} />
        </View>
      </View>
    );
  }
  if (profil.isLoading) return <Loading />;

  const p = profil.data;
  const nomComplet = p ? `${p.prenom} ${p.nom}`.trim() : "";
  const estPro = role ? ROLES_PRO.includes(role) : false;

  const deconnexion = () =>
    alerte("Se déconnecter ?", undefined, [
      { text: "Annuler", style: "cancel" },
      { text: "Se déconnecter", style: "destructive", onPress: () => signOut() },
    ]);

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: TAB_BAR_HEIGHT + insets.bottom + 32 }}
      refreshControl={
        <RefreshControl
          refreshing={profil.isRefetching || sejours.isRefetching}
          onRefresh={() => { profil.refetch(); sejours.refetch(); }}
          tintColor={colors.white}
        />
      }
    >
      <View style={styles.cover}>
        {p?.coverUrl ? <Image source={{ uri: p.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.35)" }]} />
      </View>

      <View style={styles.head}>
        {/* Photo de profil : avatar_url uniquement, jamais la couverture (invariant web). */}
        <View style={styles.avatar}>
          {p?.avatarUrl ? (
            <Image source={{ uri: p.avatarUrl }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
          ) : (
            <Text style={styles.avatarText}>{(p?.prenom || session.user.email || "?").charAt(0).toUpperCase()}</Text>
          )}
        </View>
        <Text style={styles.name}>{nomComplet || session.user.email}</Text>
        {p?.tier ? <Text style={styles.tier}><Tr>Niveau</Tr> {p.tier}</Text> : null}
      </View>

      {p ? (
        <View style={styles.stats}>
            <Stat icone="hotel" valeur={nombre(p.nbSejours)} label="Séjours" />
            <Separateur />
            <Stat icone="stars" valeur={nombre(p.bonusPoints)} label="Points" />
            <Separateur />
            <Stat icone="location-city" valeur={nombre(sejours.data?.villes.length ?? 0)} label="Villes" />
        </View>
      ) : null}

      {estPro ? (
        <View style={styles.pro}>
          <BoutonCadre label="Mon espace professionnel" icon="work-outline" onPress={() => router.push((accueilPro(role) ?? "/pro") as never)} />
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}><Tr>{"Carnet de voyage"}</Tr></Text>
        {sejours.isLoading ? (
          <Text style={styles.muted}><Tr>{"Chargement…"}</Tr></Text>
        ) : (sejours.data?.sejours.length ?? 0) === 0 ? (
          <View style={styles.vide}>
            <Text style={styles.muted}><Tr>{"Aucun séjour pour le moment."}</Tr></Text>
            <Button label="Trouver un hôtel" icon="arrow-forward" onPress={() => router.push("/hotels")} />
          </View>
        ) : (
          <>
            {sejours.data!.sejours.slice(0, 3).map((s) => <Sejour key={s.id} s={s} />)}
            <BoutonCadre label="Ouvrir mon carnet de voyage" icon="menu-book" onPress={() => router.push("/carnet")} />
          </>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}><Tr>{"Mon séjour"}</Tr></Text>
        <BoutonCadre label="Pass séjour" icon="key" onPress={() => router.push("/sejour")} />
        <BoutonCadre label="Room service" icon="room-service" onPress={() => router.push("/room-service")} />
        {TAXI_ACTIF ? <BoutonCadre label="Réserver un taxi" icon="local-taxi" onPress={() => router.push("/taxi")} /> : null}
        <BoutonCadre label="Lives" icon="sensors" onPress={() => router.push("/lives")} />
        <Button label="Scanner un QR code de l’hôtel" icon="qr-code-scanner" onPress={() => router.push("/scanner")} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}><Tr>{"Mon compte"}</Tr></Text>
        <BoutonCadre label={cadeaux.total > 0 ? `Cadeaux (${cadeaux.total})` : "Cadeaux"} icon="redeem" onPress={() => router.push("/cadeaux")} />
        <BoutonCadre label="Statistiques" icon="insights" onPress={() => router.push("/depenses")} />
        <BoutonCadre label="Majordome IA" icon="support-agent" onPress={() => router.push("/majordome")} />
        <BoutonCadre label="Espace créateur" icon="video-library" onPress={() => router.push("/createur")} />
        <BoutonCadre label="Mes favoris" icon="favorite" onPress={() => router.push("/favoris")} />
        <BoutonCadre label="Boutique STORIZ Mode" icon="shopping-bag" onPress={() => router.push("/boutique")} />
        <BoutonCadre label="Mes publications" icon="video-library" onPress={() => router.push("/mes-videos")} />
        <BoutonCadre label="Paramètres et compte" icon="settings" onPress={() => router.push("/compte")} />
        <BoutonCadre label="À propos d'OTELIX" icon="info-outline" onPress={() => router.push("/a-propos")} />
      </View>

      <View style={styles.section}>
        <BoutonCadre label="Voir mon profil public" icon="public" onPress={() => { if (session.user.id) router.push(`/voyageurs/${session.user.id}`); }} />
      </View>

      <View style={styles.section}>
        <BoutonCadre label="Se déconnecter" icon="logout" onPress={deconnexion} />
      </View>
    </ScrollView>
  );
}

function Stat({ icone, valeur, label }: { icone: "hotel" | "stars" | "location-city"; valeur: string; label: string }) {
  return (
    <View style={styles.stat}>
      <View style={styles.statIcone}>
        <Icon name={icone} size={18} color={CADRE.icone} />
      </View>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={styles.statLabel}><Tr>{label}</Tr></Text>
    </View>
  );
}

/** Filet vertical entre deux chiffres. */
function Separateur() {
  return <View style={styles.separateur} />;
}

function Sejour({ s }: { s: SejourTimeline }) {
  const { T } = useT();
  const statut = STATUTS[s.statut ?? ""] ?? { label: s.statut ?? "", color: colors.white50 };
  return (
    <Pressable
      disabled={!s.hotelId}
      onPress={() => s.hotelId && router.push(`/hotels/${s.hotelId}`)}
      style={styles.sejour}
    >
      <View style={styles.sejourImg}>
        {s.coverUrl ? <Image source={{ uri: s.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="hotel" size={28} color={colors.white20} />}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.sejourNom} numberOfLines={1}>{s.hotelNom}</Text>
        <Text style={styles.muted} numberOfLines={1}>
          {[s.ville, s.pays].filter(Boolean).join(", ")}
        </Text>
        <Text style={styles.sejourDates}>
          {dateCourte(s.dateArrivee)} → {dateCourte(s.dateDepart)}
          {s.nuits ? ` · ${T(s.nuits > 1 ? "{n} nuits" : "{n} nuit", { n: s.nuits })}` : ""}
        </Text>
        <View style={styles.sejourBas}>
          <Text style={[styles.badge, { color: statut.color, borderColor: statut.color }]}>{statut.label}</Text>
          {typeof s.montantTotal === "number" ? <Text style={styles.montant}>{fcfa(s.montantTotal)}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cover: { height: 150, backgroundColor: colors.card },
  head: { alignItems: "center", marginTop: -48, gap: 4, paddingHorizontal: 16 },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: colors.background,
    backgroundColor: colors.card,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 34 },
  name: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22, marginTop: 6, textAlign: "center" },
  tier: { color: colors.hospitalityGold, fontFamily: fonts.interSemiBold, fontSize: 13, textTransform: "capitalize" },
  // Mêmes couleurs que les cartes de l'écran Notifications (CADRE).
  stats: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 18,
    borderRadius: 20,
    backgroundColor: CADRE.fond,
    borderWidth: 1,
    borderColor: CADRE.bordure,
    paddingVertical: 16,
  },
  stat: { flex: 1, alignItems: "center", gap: 4, paddingHorizontal: 6 },
  statIcone: { width: 36, height: 36, borderRadius: 18, backgroundColor: CADRE.pastille, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  statValue: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24 },
  statLabel: { color: colors.white50, fontFamily: fonts.interSemiBold, fontSize: 11, letterSpacing: 1.2, textTransform: "uppercase" },
  separateur: { width: 1, alignSelf: "stretch", marginVertical: 4, backgroundColor: colors.white08 },
  pro: { marginHorizontal: 16, marginTop: 16 },
  section: { paddingHorizontal: 16, marginTop: 24, gap: 12 },
  sectionTitle: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  vide: { gap: 12, alignItems: "flex-start" },
  muted: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13 },
  sejour: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  sejourImg: { width: 78, height: 78, borderRadius: 10, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  sejourNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  sejourDates: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12 },
  sejourBas: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  badge: { fontFamily: fonts.interSemiBold, fontSize: 11, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 },
  montant: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
});
