import { useT } from "@/providers/LangProvider";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BiensImmobilier } from "@/components/partenaires/BiensImmobilier";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { VideoPlayerModal } from "@/components/video/VideoPlayerModal";
import { useFeedSubscription } from "@/hooks/useFeedSubscription";
import { api, ApiError } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { nombre } from "@/lib/format";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

/** GET /api/partenaires/[id] (fiche publique d'un partenaire actif). */
interface Partenaire {
  id: string;
  nom: string;
  logo_url: string | null;
  cover_url: string | null;
  lien: string | null;
  description: string | null;
  videos: { id: string; video_url: string; caption: string | null; created_at: string }[];
}

/** Les images internes du site (/images/…) sont servies par le web. */
const urlImage = (u: string | null) => (u ? (u.startsWith("/") ? `${API_URL}${u}` : u) : null);

/**
 * Fiche partenaire — vue visiteur de web/app/partenaires/[id] : bannière,
 * logo, description, lien du site, abonnement et vidéos publiées.
 */
export default function PartenaireScreen() {
  const { T } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [video, setVideo] = useState<Partenaire["videos"][number] | null>(null);

  const fiche = useQuery({
    queryKey: ["partenaires", "detail", id],
    enabled: Boolean(id),
    queryFn: async () => {
      try {
        return (await api<{ partner: Partenaire }>(`/api/partenaires/${encodeURIComponent(id!)}`)).partner;
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
  });
  const abonnement = useFeedSubscription({ partnerId: fiche.data?.id });

  if (fiche.isLoading) return <Loading />;
  const p = fiche.data;
  if (!p) {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <Message
          icon="storefront"
          title={fiche.isError ? "Fiche indisponible" : "Partenaire introuvable"}
          actionLabel={fiche.isError ? "Réessayer" : undefined}
          onAction={fiche.isError ? () => fiche.refetch() : undefined}
        />
      </View>
    );
  }

  // Même détection que le web (isLimobilieNom) : le catalogue immobilier est celui de Limobilié.
  const immobilier = p.nom.toLowerCase().includes("limobili");
  const banniere = urlImage(p.cover_url);
  const logo = urlImage(p.logo_url);
  const tuile = (width - 4) / 3;
  const lien = p.lien && /^https?:\/\//i.test(p.lien) ? p.lien : p.lien ? `https://${p.lien}` : null;

  return (
    <View style={styles.page}>
      <ScreenHeader
        transparent
        right={
          <Pressable
            onPress={() => Share.share({ message: `Découvrez ${p.nom} sur OTELIX\n${API_URL}/partenaires/${p.id}` }).catch(() => {})}
            style={styles.round}
            accessibilityLabel={T("Partager")}
          >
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
          <View style={styles.logo}>
            {logo ? (
              <Image source={{ uri: logo }} style={{ width: "100%", height: "100%" }} contentFit="contain" />
            ) : (
              <Text style={styles.logoText}>{p.nom.charAt(0).toUpperCase()}</Text>
            )}
          </View>
          <View style={styles.nomRow}>
            <Text style={styles.nom}>{p.nom}</Text>
            <Icon name="verified" size={18} color={colors.verified} />
          </View>
          <Text style={styles.type}><Tr>{"Partenaire OTELIX"}</Tr></Text>

          <View style={styles.stats}>
            <Stat valeur={p.videos.length} label="Vidéos" />
            <Stat valeur={abonnement.totalSubscribers} label="Fans" />
          </View>

          <View style={styles.actions}>
            {lien ? <Button label="SITE WEB" variant="secondary" onPress={() => WebBrowser.openBrowserAsync(lien)} style={{ flex: 1 }} /> : null}
            <Button
              label={abonnement.isSubscribed ? "ABONNÉ" : "S'ABONNER"}
              onPress={abonnement.toggle}
              loading={abonnement.isPending}
              style={[{ flex: 1, minHeight: 40, borderRadius: 3 }, abonnement.isSubscribed && { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white20 }]}
            />
          </View>

          {p.description ? <Text style={styles.description}>{p.description}</Text> : null}
        </View>

        {immobilier ? <BiensImmobilier /> : null}

        {p.videos.length > 0 ? (
          <View style={styles.grid}>
            {p.videos.map((v) => (
              <Pressable key={v.id} onPress={() => setVideo(v)} style={{ width: tuile, height: tuile * 1.6, backgroundColor: colors.skeleton }}>
                {logo ? <Image source={{ uri: logo }} style={[StyleSheet.absoluteFill, { opacity: 0.25 }]} contentFit="contain" /> : null}
                <View style={styles.play}>
                  <Icon name="play-circle-outline" size={34} color={colors.white85} />
                </View>
                {v.caption ? <Text style={styles.caption} numberOfLines={2}>{v.caption}</Text> : null}
              </Pressable>
            ))}
          </View>
        ) : (
          <Text style={styles.aucune}><Tr>{"Aucune vidéo publiée pour le moment."}</Tr></Text>
        )}
      </ScrollView>

      <VideoPlayerModal uri={video?.video_url ?? null} caption={video?.caption} onClose={() => setVideo(null)} />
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

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  round: { width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" },
  banner: { height: 190, backgroundColor: colors.card },
  head: { alignItems: "center", marginTop: -50, paddingHorizontal: 16, gap: 6 },
  logo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: colors.background,
    backgroundColor: colors.white,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: { color: colors.black, fontFamily: fonts.syneBold, fontSize: 34 },
  nomRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22, textAlign: "center" },
  type: { color: colors.white60, fontFamily: fonts.interMedium, fontSize: 13 },
  stats: { flexDirection: "row", alignSelf: "stretch", marginTop: 10 },
  statValue: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  statLabel: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  actions: { flexDirection: "row", gap: 8, alignSelf: "stretch", marginTop: 12 },
  description: { color: colors.white85, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20, marginTop: 12, alignSelf: "stretch" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 2, marginTop: 20 },
  play: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  caption: { position: "absolute", left: 6, right: 6, bottom: 6, color: colors.white, fontFamily: fonts.interMedium, fontSize: 11 },
  aucune: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", marginTop: 32 },
});
