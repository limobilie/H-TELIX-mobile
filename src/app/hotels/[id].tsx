import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useState } from "react";
import { Linking, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AvisSheet } from "@/components/hotels/AvisSheet";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Stars } from "@/components/ui/Stars";
import { Loading, Message } from "@/components/ui/States";
import { useFeedSubscription } from "@/hooks/useFeedSubscription";
import { useHotelDetail, useHotelStats, useHotelVideos, type HotelVideo } from "@/hooks/queries";
import { api, qs } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { capitaliser, nombre } from "@/lib/format";
import { noterConsultation } from "@/lib/historique";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

/**
 * Fiche publique d'un établissement — vue visiteur de
 * web/app/hotels/[id]/page.tsx : bannière, avatar, nom + étoiles + lieu,
 * compteurs, boutons À PROPOS / RÉSERVEZ / S'ABONNER / partage, grille
 * des vidéos.
 */
export default function HotelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { data: hotel, isLoading, isError, refetch } = useHotelDetail(id);
  const { data: stats } = useHotelStats(hotel?.id);
  const { data: videos = [] } = useHotelVideos(hotel);
  const abonnement = useFeedSubscription({ hotelId: hotel?.id });
  const [aPropos, setAPropos] = useState(false);
  const [video, setVideo] = useState<HotelVideo | null>(null);
  const [avisOuvert, setAvisOuvert] = useState(false);
  const { userId } = useAuth();
  // Séjour terminé et pas encore évalué dans cet hôtel (vérifié par le serveur).
  const avisEligible = useQuery({
    queryKey: ["avis-eligible", hotel?.id, userId],
    enabled: Boolean(hotel?.id && userId),
    queryFn: async () =>
      (await api<{ reservationId: string | null }>(`/api/client/reviews${qs({ eligible_for_hotel: hotel!.id })}`)).reservationId,
  });

  // Historique local des établissements consultés (onglet Historique des favoris).
  useEffect(() => {
    if (!hotel?.id) return;
    const tarifs = (hotel.chambres ?? []).map((c) => c.tarif_nuit ?? 0).filter((t) => t > 0);
    noterConsultation({
      hotelId: hotel.id,
      nom: hotel.nom,
      ville: hotel.ville,
      pays: hotel.pays,
      coverUrl: hotel.cover_url ?? hotel.gallery?.[0] ?? null,
      etoiles: hotel.etoiles,
      minTarif: tarifs.length > 0 ? Math.min(...tarifs) : null,
    });
  }, [hotel]);

  if (isLoading) return <Loading />;
  if (isError || !hotel) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader />
        <Message icon="hotel" title="Établissement introuvable" actionLabel="Réessayer" onAction={() => refetch()} />
      </View>
    );
  }

  const banniere = hotel.cover_url ?? hotel.gallery?.[0] ?? null;
  const lieu = [hotel.quartier, hotel.ville, hotel.pays].filter(Boolean).join(", ");
  const tuile = (width - 4) / 3;
  // Chambres proposées à la réservation, de la moins chère à la plus chère.
  const chambres = [...(hotel.chambres ?? [])]
    .filter((c) => (c.tarif_nuit ?? 0) > 0)
    .sort((a, b) => (a.tarif_nuit ?? 0) - (b.tarif_nuit ?? 0));

  const partager = () =>
    Share.share({ message: `Découvrez ${hotel.nom} sur OTELIX\n${API_URL}/hotels/${hotel.id}` }).catch(() => {});

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        transparent
        right={
          <Pressable onPress={partager} style={styles.round} accessibilityLabel="Partager">
            <Icon name="reply" size={20} style={{ transform: [{ scaleX: -1 }] }} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={styles.banner}>
          {banniere ? <Image source={{ uri: banniere }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <LinearGradient colors={["rgba(0,0,0,0.35)", "transparent", colors.background]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
        </View>

        <View style={styles.head}>
          <View style={styles.avatar}>
            {hotel.logo_url ? (
              <Image source={{ uri: hotel.logo_url }} style={{ width: "100%", height: "100%" }} contentFit="contain" />
            ) : (
              <Text style={styles.avatarText}>{hotel.nom.charAt(0).toUpperCase()}</Text>
            )}
            <View style={styles.verified}>
              <Icon name="verified" size={20} color={colors.verified} />
            </View>
          </View>

          <View style={styles.nomRow}>
            <Text style={styles.nom}>{hotel.nom}</Text>
            {hotel.etoiles ? <Stars count={hotel.etoiles} size={14} /> : null}
          </View>
          {lieu ? (
            <View style={styles.lieu}>
              <Icon name="location-on" size={14} color={colors.otelixRed} />
              <Text style={styles.lieuText}>{lieu}</Text>
            </View>
          ) : null}
          {hotel.type_etablissement ? <Text style={styles.type}>{hotel.type_etablissement.replace(/_/g, " ")}</Text> : null}

          <View style={styles.stats}>
            <Stat valeur={videos.length} label="Vidéos" />
            <Stat valeur={stats?.sejours ?? 0} label="Séjours" />
            <Stat valeur={abonnement.totalSubscribers} label="Fans" />
          </View>

          <View style={styles.actions}>
            <Button label="À PROPOS" variant="secondary" onPress={() => setAPropos(true)} style={{ flex: 1 }} />
            <Button
              label="RÉSERVEZ"
              variant="secondary"
              onPress={() => router.push({ pathname: "/reservation", params: { hotel: hotel.id } })}
              style={{ flex: 1 }}
            />
            <Button
              label={abonnement.isSubscribed ? "ABONNÉ" : "S'ABONNER"}
              onPress={abonnement.toggle}
              loading={abonnement.isPending}
              style={[{ flex: 1, minHeight: 40, borderRadius: 3 }, abonnement.isSubscribed && { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white20 }]}
            />
          </View>
          {avisEligible.data ? (
            <Button label="Donner mon avis sur mon séjour" icon="rate-review" variant="secondary" onPress={() => setAvisOuvert(true)} style={{ alignSelf: "stretch", marginTop: 10 }} />
          ) : null}
        </View>

        {chambres.length > 0 ? (
          <View style={{ marginTop: 22, gap: 10 }}>
            <Text style={styles.sectionTitre}><Tr>{"Chambres"}</Tr></Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
              {chambres.map((c) => {
                const dispo = c.statut === "libre" || c.statut === "nettoyage";
                return (
                  <Pressable key={c.id} onPress={() => router.push(`/chambres/${c.id}`)} style={styles.chambre}>
                    <View style={styles.chambreImg}>
                      {c.photo_url ? (
                        <Image source={{ uri: c.photo_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                      ) : (
                        <Icon name="bed" size={28} color={colors.white20} />
                      )}
                      {!dispo ? <Text style={styles.chambreIndispo}><Tr>{"Non disponible"}</Tr></Text> : null}
                    </View>
                    <View style={{ padding: 10, gap: 2 }}>
                      <Text style={styles.chambreNom} numberOfLines={1}>{capitaliser(c.type.replace(/[-_]/g, " "))}</Text>
                      {c.capacite ? <Text style={styles.chambreInfo}>{c.capacite} <Tr>pers.</Tr>{c.surface ? ` · ${c.surface} m²` : ""}</Text> : null}
                      {c.tarif_nuit ? <Text style={styles.chambrePrix}>{nombre(c.tarif_nuit)} FCFA <Text style={styles.chambreInfo}><Tr>{"/ nuit"}</Tr></Text></Text> : null}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {videos.length > 0 ? (
          <View style={styles.grid}>
            {videos.map((v) => (
              <Pressable key={v.id} onPress={() => setVideo(v)} style={{ width: tuile, height: tuile * 1.6, backgroundColor: colors.skeleton }}>
                {v.thumbnail || banniere ? (
                  <Image source={{ uri: (v.thumbnail || banniere)! }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : null}
                <LinearGradient colors={["transparent", "rgba(0,0,0,0.7)"]} style={StyleSheet.absoluteFill} />
                <View style={styles.vues}>
                  <Icon name="play-arrow" size={16} />
                  <Text style={styles.vuesText}>{nombre(v.views)}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : (
          <Text style={styles.aucune}><Tr>{"Aucune vidéo publiée pour le moment."}</Tr></Text>
        )}
      </ScrollView>

      <AProposModal visible={aPropos} onClose={() => setAPropos(false)} hotel={hotel} />
      {avisEligible.data ? (
        <AvisSheet visible={avisOuvert} onClose={() => setAvisOuvert(false)} hotelId={hotel.id} hotelNom={hotel.nom} reservationId={avisEligible.data} />
      ) : null}
      {video ? <LecteurPleinEcran uri={video.url} onClose={() => setVideo(null)} /> : null}
    </View>
  );
}

function Stat({ valeur, label }: { valeur: number; label: string }) {
  return (
    <View style={{ alignItems: "center", flex: 1 }}>
      <Text style={styles.statValue}>{nombre(valeur)}</Text>
      <Text style={styles.statLabel}><Tr>{label}</Tr></Text>
    </View>
  );
}

function LecteurPleinEcran({ uri, onClose }: { uri: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={["portrait"]}>
      <View style={{ flex: 1, backgroundColor: colors.black }}>
        <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls />
        <Pressable onPress={onClose} style={[styles.round, { position: "absolute", top: insets.top + 8, left: 12 }]} accessibilityLabel="Fermer">
          <Icon name="close" size={22} />
        </Pressable>
      </View>
    </Modal>
  );
}

function AProposModal({
  visible,
  onClose,
  hotel,
}: {
  visible: boolean;
  onClose: () => void;
  hotel: NonNullable<ReturnType<typeof useHotelDetail>["data"]>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.handle} />
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
          <Text style={styles.sheetTitle}>{hotel.nom}</Text>
          {hotel.description ? <Text style={styles.body}>{hotel.description}</Text> : null}

          {hotel.features?.length ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.sheetSub}><Tr>{"Équipements"}</Tr></Text>
              <View style={styles.features}>
                {hotel.features.map((f) => (
                  <Text key={f} style={styles.feature}>
                    {f.replace(/_/g, " ")}
                  </Text>
                ))}
              </View>
            </View>
          ) : null}

          <View style={{ gap: 10 }}>
            <Text style={styles.sheetSub}><Tr>{"Contact"}</Tr></Text>
            {hotel.adresse ? <Ligne icon="location-on" text={[hotel.adresse, hotel.quartier, hotel.ville].filter(Boolean).join(", ")} /> : null}
            {lienItineraire(hotel) ? (
              <Ligne icon="directions" text="Itinéraire GPS" onPress={() => Linking.openURL(lienItineraire(hotel)!).catch(() => {})} />
            ) : null}
            {hotel.telephone ? <Ligne icon="phone" text={hotel.telephone} onPress={() => Linking.openURL(`tel:${hotel.telephone}`)} /> : null}
            {hotel.email ? <Ligne icon="mail" text={hotel.email} onPress={() => Linking.openURL(`mailto:${hotel.email}`)} /> : null}
          </View>

          <Button
            label="Réserver"
            icon="arrow-forward"
            onPress={() => {
              onClose();
              router.push({ pathname: "/reservation", params: { hotel: hotel.id } });
            }}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}

/**
 * Itinéraire vers l'hôtel (comme « Itinéraire GPS » sur le web) : coordonnées
 * GPS si l'hôtel les a renseignées, sinon son adresse. Le lien Google Maps
 * ouvre l'appli de cartes installée, ou le navigateur.
 */
function lienItineraire(h: { nom: string; adresse: string | null; quartier: string | null; ville: string; pays: string; latitude?: number | string | null; longitude?: number | string | null }): string | null {
  const lat = h.latitude == null || h.latitude === "" ? NaN : Number(h.latitude);
  const lng = h.longitude == null || h.longitude === "" ? NaN : Number(h.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }
  if (!h.adresse) return null;
  const destination = [h.nom, h.adresse, h.quartier, h.ville, h.pays].filter(Boolean).join(", ");
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

function Ligne({ icon, text, onPress }: { icon: "location-on" | "phone" | "mail" | "directions"; text: string; onPress?: () => void }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
      <Icon name={icon} size={18} color={colors.otelixRed} />
      <Text style={[styles.body, onPress && { textDecorationLine: "underline" }]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18, paddingHorizontal: 16 },
  chambre: { width: 190, borderRadius: 14, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  chambreImg: { height: 120, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  chambreIndispo: { position: "absolute", top: 8, left: 8, color: colors.white, backgroundColor: "rgba(0,0,0,0.65)", fontFamily: fonts.interSemiBold, fontSize: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: "hidden" },
  chambreNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  chambreInfo: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  chambrePrix: { color: colors.white, fontFamily: fonts.interBold, fontSize: 14, marginTop: 2 },
  round: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderWidth: 1,
    borderColor: colors.white15,
    alignItems: "center",
    justifyContent: "center",
  },
  banner: { height: 230, backgroundColor: colors.card },
  head: { alignItems: "center", paddingHorizontal: 16, marginTop: -56, gap: 6 },
  avatar: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.white,
    borderWidth: 3,
    borderColor: colors.background,
    padding: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.black, fontFamily: fonts.syneBold, fontSize: 36 },
  verified: { position: "absolute", bottom: -6, alignSelf: "center", backgroundColor: colors.background, borderRadius: 12, padding: 1 },
  nomRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "center", marginTop: 8 },
  nom: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 24, textAlign: "center" },
  lieu: { flexDirection: "row", alignItems: "center", gap: 4 },
  lieuText: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  type: { color: colors.white50, fontFamily: fonts.interMedium, fontSize: 12, textTransform: "capitalize" },
  stats: { flexDirection: "row", alignSelf: "stretch", marginTop: 12 },
  statValue: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 19 },
  statLabel: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  actions: { flexDirection: "row", gap: 8, alignSelf: "stretch", marginTop: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 2, marginTop: 20 },
  vues: { position: "absolute", left: 6, bottom: 6, flexDirection: "row", alignItems: "center", gap: 2 },
  vuesText: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  aucune: { color: colors.white50, fontFamily: fonts.inter, textAlign: "center", marginTop: 32 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.6)" },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "85%", backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.white20, marginTop: 8 },
  sheetTitle: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sheetSub: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  body: { color: colors.white85, fontFamily: fonts.inter, fontSize: 14, lineHeight: 21 },
  features: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  feature: {
    color: colors.white85,
    fontFamily: fonts.interMedium,
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.white15,
    textTransform: "capitalize",
  },
});
