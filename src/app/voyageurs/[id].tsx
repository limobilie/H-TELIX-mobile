import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, Share, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SocialListsSheet, type OngletSocial } from "@/components/social/SocialListsSheet";
import { SignalementSheet } from "@/components/support/SignalementSheet";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Stars } from "@/components/ui/Stars";
import { Loading, Message } from "@/components/ui/States";
import { VideoPlayerModal } from "@/components/video/VideoPlayerModal";
import { useTravelerProfile } from "@/hooks/queries";
import { useFeedSubscription } from "@/hooks/useFeedSubscription";
import { API_URL } from "@/lib/config";
import { nombre, nomVoyageur, moisAnnee } from "@/lib/format";
import type { TravelerVideo } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

type Onglet = "videos" | "hotels";

/**
 * Profil public d'un voyageur — port de web/app/voyageurs/[id]/page.tsx
 * (vue visiteur) : couverture, avatar, badges, statistiques, abonnement,
 * vidéos publiées et hôtels visités.
 */
export default function VoyageurScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { userId } = useAuth();
  const profil = useTravelerProfile(id, userId);
  const t = profil.data;
  const abonnement = useFeedSubscription({ travelerId: t?.id ?? null });
  const [onglet, setOnglet] = useState<Onglet>("videos");
  const [lecture, setLecture] = useState<TravelerVideo | null>(null);
  const [signalement, setSignalement] = useState(false);
  // Listes Fans / Abonnements : visibles par le propriétaire seul (comme le web).
  const [social, setSocial] = useState<OngletSocial | null>(null);

  if (profil.isLoading) return <Loading />;
  if (!t) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="Voyageur" />
        <Message
          icon="person-off"
          title="Voyageur introuvable"
          text="Ce profil de voyageur n’existe pas ou n’est plus public sur la communauté OTELIX."
          actionLabel="Explorer le flux OTELIX"
          onAction={() => router.replace("/")}
        />
      </View>
    );
  }

  const estMoi = Boolean(userId && userId === t.id);
  const nom = nomVoyageur(t.prenom, t.nom) !== "Voyageur" ? nomVoyageur(t.prenom, t.nom) : nomVoyageur(t.fullName);
  const lieu = [t.ville, t.pays].filter(Boolean).join(", ");
  const cote = (width - 32 - 8) / 3;
  const partager = () =>
    Share.share({ message: `Découvrez le profil de ${nom} sur OTELIX\n${API_URL}/voyageurs/${t.username || t.id}` }).catch(() => {});

  const entete = (
    <View>
      <View style={styles.cover}>
        {t.coverUrl ? <Image source={{ uri: t.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.35)" }]} />
      </View>
      <View style={styles.head}>
        {/* Avatar : avatar_url uniquement, jamais la couverture (invariant web). */}
        <View style={styles.avatar}>
          {t.avatarUrl ? (
            <Image source={{ uri: t.avatarUrl }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
          ) : (
            <Text style={styles.avatarText}>{nom.charAt(0)}</Text>
          )}
        </View>
        <View style={styles.nomLigne}>
          <Text style={styles.nom}>{nom}</Text>
          {t.isCertified ? <Icon name="verified" size={20} color={colors.verified} /> : null}
        </View>
        <View style={styles.badges}>
          {t.estCreateur ? <Text style={[styles.badge, styles.badgeCreateur]}><Tr>{"Créateur"}</Tr></Text> : null}
          {t.missWe?.titre ? <Text style={[styles.badge, styles.badgeMiss]}>{t.missWe.titre}</Text> : null}
          {t.tier ? <Text style={[styles.badge, styles.badgeTier]}>{t.tier}</Text> : null}
        </View>
        {lieu ? (
          <Text style={styles.muted}>
            <Icon name="place" size={13} color={colors.white50} /> {lieu}
          </Text>
        ) : null}
        {t.bio ? <Text style={styles.bio}>{t.bio}</Text> : null}
        {t.memberSince ? (
          <Text style={styles.muted}>
            <Tr>{"Membre depuis"}</Tr> {moisAnnee(t.memberSince)}
          </Text>
        ) : null}
      </View>

      <View style={styles.stats}>
        <Stat valeur={nombre(abonnement.totalSubscribers || t.followersCount)} label="Fans" onPress={estMoi ? () => setSocial("fans") : undefined} />
        <Stat valeur={nombre(t.followingCount ?? 0)} label="Abonnements" onPress={estMoi ? () => setSocial("abonnements") : undefined} />
        <Stat valeur={nombre(t.totalLikes)} label="Likes" />
        <Stat valeur={nombre(t.nbSejours)} label="Séjours" />
      </View>

      <View style={styles.boutons}>
        {estMoi ? (
          <Button label="Mon carnet" icon="person" variant="secondary" onPress={() => router.push("/profil")} style={{ flex: 1 }} />
        ) : (
          <Button
            label={abonnement.isSubscribed ? "ABONNÉ" : "S’ABONNER"}
            icon={abonnement.isSubscribed ? "check" : "person-add"}
            variant={abonnement.isSubscribed ? "secondary" : "primary"}
            loading={abonnement.isPending}
            onPress={abonnement.toggle}
            style={{ flex: 1 }}
          />
        )}
        <Button label="PARTAGER" icon="share" variant="secondary" onPress={partager} style={{ flex: 1 }} />
      </View>

      {/* Miss Wê : statistiques visibles par elle seule (comme sur le web). */}
      {estMoi && t.missWe ? (
        <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
          <Button label="Mes statistiques Miss Wê" icon="emoji-events" variant="secondary" onPress={() => router.push("/miss-statistiques")} />
        </View>
      ) : null}

      <Pressable onPress={() => setSignalement(true)} style={styles.signaler} accessibilityRole="button" hitSlop={6}>
        <Icon name="flag" size={15} color={colors.white50} />
        <Text style={styles.signalerText}><Tr>{"Signaler un problème"}</Tr></Text>
      </Pressable>

      <View style={styles.onglets}>
        <OngletBtn actif={onglet === "videos"} label={`Vidéos (${t.videos.length})`} onPress={() => setOnglet("videos")} />
        <OngletBtn actif={onglet === "hotels"} label={`Séjours (${t.visitedHotels.length})`} onPress={() => setOnglet("hotels")} />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {onglet === "videos" ? (
        <FlatList
          key="videos"
          data={t.videos}
          numColumns={3}
          keyExtractor={(v) => v.id}
          ListHeaderComponent={entete}
          columnWrapperStyle={{ gap: 4, paddingHorizontal: 16 }}
          contentContainerStyle={{ gap: 4, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={profil.isRefetching} onRefresh={() => { profil.refetch(); }} tintColor={colors.white} />}
          ListEmptyComponent={
            <Text style={[styles.muted, styles.vide]}>
              <Tr>{"Aucune vidéo publiée pour le moment. Les vidéos partagées par ce voyageur apparaîtront ici."}</Tr></Text>
          }
          renderItem={({ item }) => (
            <Pressable onPress={() => setLecture(item)} style={[styles.tuile, { width: cote, height: cote * 1.6 }]} accessibilityLabel={item.caption || "Vidéo"}>
              {item.hotel_cover ? <Image source={{ uri: item.hotel_cover }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              <View style={styles.tuileVoile} />
              <Icon name="play-arrow" size={30} color={colors.white85} />
              <View style={styles.tuileBas}>
                <Icon name="visibility" size={12} color={colors.white} />
                <Text style={styles.tuileTxt}>{nombre(item.views ?? 0)}</Text>
              </View>
              {item.hotel_nom ? (
                <Text numberOfLines={1} style={styles.tuileHotel}>
                  {item.hotel_nom}
                </Text>
              ) : null}
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          key="hotels"
          data={t.visitedHotels}
          keyExtractor={(h) => h.id}
          ListHeaderComponent={entete}
          contentContainerStyle={{ gap: 10, paddingBottom: insets.bottom + 32 }}
          ListEmptyComponent={<Text style={[styles.muted, styles.vide]}><Tr>{"Aucun séjour public pour le moment."}</Tr></Text>}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push(`/hotels/${item.id}`)} style={styles.hotel}>
              <View style={styles.hotelImg}>
                {item.cover_url ? <Image source={{ uri: item.cover_url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="hotel" size={26} color={colors.white20} />}
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.hotelNom} numberOfLines={1}>{item.nom}</Text>
                <Text style={styles.muted} numberOfLines={1}>{[item.ville, item.pays].filter(Boolean).join(", ")}</Text>
                {item.etoiles ? <Stars count={item.etoiles} /> : null}
              </View>
              <Icon name="chevron-right" size={22} color={colors.white50} />
            </Pressable>
          )}
        />
      )}

      <ScreenHeader title="" transparent />
      <VideoPlayerModal uri={lecture?.video_url ?? null} caption={lecture?.caption} onClose={() => setLecture(null)} />
      {estMoi ? (
        <SocialListsSheet visible={social !== null} onglet={social ?? "fans"} onOnglet={setSocial} onClose={() => setSocial(null)} />
      ) : null}
      <SignalementSheet visible={signalement} onClose={() => setSignalement(false)} profileId={t.id} />
    </View>
  );
}

function Stat({ valeur, label, onPress }: { valeur: string; label: string; onPress?: () => void }) {
  return (
    <Pressable style={styles.stat} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined}>
      <Text style={styles.statValue}>{valeur}</Text>
      <Text style={[styles.statLabel, onPress && { textDecorationLine: "underline" }]}><Tr>{label}</Tr></Text>
    </Pressable>
  );
}

function OngletBtn({ actif, label, onPress }: { actif: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.onglet, actif && styles.ongletActif]} accessibilityRole="tab" accessibilityState={{ selected: actif }}>
      <Text style={[styles.ongletTxt, actif && { color: colors.white }]}><Tr>{label}</Tr></Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  signaler: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8, marginTop: 2 },
  signalerText: { color: colors.white50, fontFamily: fonts.interMedium, fontSize: 12 },
  cover: { height: 170, backgroundColor: colors.card },
  head: { alignItems: "center", marginTop: -50, gap: 6, paddingHorizontal: 20 },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 3,
    borderColor: colors.background,
    backgroundColor: "#0f172a",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 36 },
  nomLigne: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22, textAlign: "center" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" },
  badge: { fontFamily: fonts.interBold, fontSize: 11, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: "hidden", textTransform: "uppercase" },
  badgeCreateur: { color: colors.white, backgroundColor: colors.otelixRed },
  badgeMiss: { color: "#1a1206", backgroundColor: colors.hospitalityGold },
  badgeTier: { color: colors.hospitalityGold, borderWidth: 1, borderColor: colors.hospitalityGold },
  bio: { color: colors.white85, fontFamily: fonts.inter, fontSize: 14, textAlign: "center", lineHeight: 20 },
  muted: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13 },
  stats: { flexDirection: "row", marginHorizontal: 16, marginTop: 18, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 14 },
  statValue: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  statLabel: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  boutons: { flexDirection: "row", gap: 10, paddingHorizontal: 16, marginTop: 16, alignItems: "center" },
  onglets: { flexDirection: "row", marginTop: 20, marginBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.white08 },
  onglet: { flex: 1, alignItems: "center", paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: "transparent" },
  ongletActif: { borderBottomColor: colors.otelixRed },
  ongletTxt: { color: colors.white50, fontFamily: fonts.syneBold, fontSize: 14 },
  vide: { textAlign: "center", paddingHorizontal: 32, marginTop: 24 },
  tuile: { borderRadius: 10, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  tuileVoile: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.25)" },
  tuileBas: { position: "absolute", left: 6, bottom: 6, flexDirection: "row", alignItems: "center", gap: 3 },
  tuileTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11 },
  tuileHotel: { position: "absolute", top: 6, left: 6, right: 6, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 10 },
  hotel: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  hotelImg: { width: 64, height: 64, borderRadius: 10, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  hotelNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
});
