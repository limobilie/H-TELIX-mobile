import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
 * Profil voyageur — reprend le carnet de voyage du web
 * (app/client/carnet-voyage) : identité, niveau, points, séjours réels.
 */
export default function ProfilScreen() {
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
          <Button label="À propos d'OTELIX" icon="info-outline" variant="secondary" onPress={() => router.push("/a-propos")} />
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
        {p?.tier ? <Text style={styles.tier}>Niveau {p.tier}</Text> : null}
      </View>

      {p ? (
        <View style={styles.stats}>
          <Stat valeur={nombre(p.nbSejours)} label="Séjours" />
          <Stat valeur={nombre(p.bonusPoints)} label="Points" />
          <Stat valeur={nombre(sejours.data?.villes.length ?? 0)} label="Villes" />
        </View>
      ) : null}

      {estPro ? (
        <Pressable style={styles.pro} onPress={() => router.push((accueilPro(role) ?? "/pro") as never)} accessibilityRole="button">
          <Icon name="work-outline" size={18} color={colors.hospitalityGold} />
          <Text style={styles.proText}><Tr>{"Mon espace professionnel"}</Tr></Text>
          <Text style={styles.proLink}><Tr>{"Ouvrir"}</Tr></Text>
        </Pressable>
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
            <Button label="Ouvrir mon carnet de voyage" icon="menu-book" variant="secondary" onPress={() => router.push("/carnet")} />
          </>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}><Tr>{"Mon séjour"}</Tr></Text>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label="Pass séjour" icon="key" variant="secondary" onPress={() => router.push("/sejour")} style={{ flex: 1 }} />
          <Button label="Room service" icon="room-service" variant="secondary" onPress={() => router.push("/room-service")} style={{ flex: 1 }} />
        </View>
        <Button label="Scanner un QR code de l’hôtel" icon="qr-code-scanner" onPress={() => router.push("/scanner")} />
        <Button label="Réserver un taxi" icon="local-taxi" variant="secondary" onPress={() => router.push("/taxi")} />
        <Button label="Lives" icon="sensors" variant="secondary" onPress={() => router.push("/lives")} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}><Tr>{"Mon compte"}</Tr></Text>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label={cadeaux.total > 0 ? `Cadeaux (${cadeaux.total})` : "Cadeaux"} icon="redeem" variant="secondary" onPress={() => router.push("/cadeaux")} style={{ flex: 1 }} />
          <Button label="Statistiques" icon="insights" variant="secondary" onPress={() => router.push("/depenses")} style={{ flex: 1 }} />
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label="Majordome IA" icon="support-agent" variant="secondary" onPress={() => router.push("/majordome")} style={{ flex: 1 }} />
          <Button label="Espace créateur" icon="video-library" variant="secondary" onPress={() => router.push("/createur")} style={{ flex: 1 }} />
        </View>
        <Button label="Mes favoris" icon="favorite" variant="secondary" onPress={() => router.push("/favoris")} />
        <Button label="Boutique STORIZ Mode" icon="shopping-bag" variant="secondary" onPress={() => router.push("/boutique")} />
        <Button label="Mes publications" icon="video-library" variant="secondary" onPress={() => router.push("/mes-videos")} />
        <Button label="Paramètres et compte" icon="settings" variant="secondary" onPress={() => router.push("/compte")} />
        <Button label="À propos d'OTELIX" icon="info-outline" variant="secondary" onPress={() => router.push("/a-propos")} />
      </View>

      <View style={styles.section}>
        <Button label="Voir mon profil public" variant="secondary" icon="public" onPress={() => session.user.id && router.push(`/voyageurs/${session.user.id}`)} />
      </View>

      <View style={styles.section}>
        <Button label="Se déconnecter" variant="secondary" icon="logout" onPress={deconnexion} />
      </View>
    </ScrollView>
  );
}

function Stat({ valeur, label }: { valeur: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{valeur}</Text>
      <Text style={styles.statLabel}><Tr>{label}</Tr></Text>
    </View>
  );
}

function Sejour({ s }: { s: SejourTimeline }) {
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
          {s.nuits ? ` · ${s.nuits} nuit${s.nuits > 1 ? "s" : ""}` : ""}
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
  stats: { flexDirection: "row", marginHorizontal: 16, marginTop: 18, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 14 },
  statValue: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  statLabel: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  pro: { flexDirection: "row", alignItems: "center", gap: 8, margin: 16, marginBottom: 0, padding: 12, borderRadius: 12, backgroundColor: "rgba(201,148,58,0.12)" },
  proText: { flex: 1, color: colors.white85, fontFamily: fonts.inter, fontSize: 13 },
  proLink: { color: colors.hospitalityGold, fontFamily: fonts.interBold, fontSize: 13 },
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
