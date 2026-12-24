import { useT } from "@/providers/LangProvider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoostSheet } from "@/components/feed/BoostSheet";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { VideoPlayerModal } from "@/components/video/VideoPlayerModal";
import { api, ApiError, qs } from "@/lib/api";
import { dateCourte, nombre } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";

/** GET /api/client/videos — vidéos publiées par le voyageur connecté. */
interface MaVideo {
  id: string;
  videoUrl: string;
  caption: string | null;
  status: string;
  createdAt: string;
  isBoosted: boolean;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  hotelId: string | null;
  hotelNom: string;
  hotelCoverUrl: string | null;
}

const STATUTS: Record<string, { label: string; color: string }> = {
  actif: { label: "Publiée", color: colors.success },
  masque: { label: "Retirée", color: colors.white60 },
};

/**
 * Mes publications — gestion des vidéos du voyageur (web : favoris →
 * « Mes vidéos publiées ») : statistiques, lecture, retrait, republication
 * (si la vidéo n'a pas été retirée par la modération) et boost.
 */
export default function MesVideosScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [lecture, setLecture] = useState<MaVideo | null>(null);
  const [boost, setBoost] = useState<MaVideo | null>(null);

  const videos = useQuery({
    queryKey: ["client", "mes-videos", session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => (await api<{ videos: MaVideo[] }>("/api/client/videos")).videos ?? [],
  });

  const rafraichir = () => {
    queryClient.invalidateQueries({ queryKey: ["client", "mes-videos"] });
    queryClient.invalidateQueries({ queryKey: ["feed"] });
    queryClient.invalidateQueries({ queryKey: ["traveler"] });
  };

  const retirer = useMutation({
    mutationFn: (id: string) => api(`/api/client/videos${qs({ videoId: id })}`, { method: "DELETE" }),
    onSuccess: rafraichir,
    onError: (e) => alerte("Retrait impossible", e instanceof ApiError ? e.message : "Réessayez dans un instant."),
  });

  const republier = useMutation({
    mutationFn: (id: string) => api("/api/client/videos", { method: "PATCH", body: { videoId: id, action: "restore" } }),
    onSuccess: rafraichir,
    onError: (e) => alerte("Republication impossible", e instanceof ApiError ? e.message : "Réessayez dans un instant."),
  });

  const confirmerRetrait = (v: MaVideo) =>
    alerte("Retirer cette vidéo ?", "Elle ne sera plus visible dans le feed. Vous pourrez la republier ensuite.", [
      { text: "Annuler", style: "cancel" },
      { text: "Retirer", style: "destructive", onPress: () => retirer.mutate(v.id) },
    ]);

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Mes publications" />
        <Message icon="video-library" title="Mes publications" text="Connectez-vous pour gérer vos vidéos." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }
  if (videos.isLoading) return <Loading />;

  const liste = videos.data ?? [];

  return (
    <View style={styles.page}>
      <ScreenHeader title="Mes publications" />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={videos.isRefetching} onRefresh={() => { videos.refetch(); }} tintColor={colors.white} />}
      >
        <Button label="Publier une vidéo" icon="add" onPress={() => router.push("/publier")} />
        {videos.isError ? (
          <Message icon="error-outline" title="Vidéos indisponibles" actionLabel="Réessayer" onAction={() => videos.refetch()} />
        ) : liste.length === 0 ? (
          <Text style={styles.vide}><Tr>{"Vous n’avez encore publié aucune vidéo."}</Tr></Text>
        ) : (
          liste.map((v) => {
            const statut = STATUTS[v.status] ?? { label: v.status, color: colors.white60 };
            const enCours = (retirer.isPending && retirer.variables === v.id) || (republier.isPending && republier.variables === v.id);
            return (
              <View key={v.id} style={styles.carte}>
                <Pressable onPress={() => setLecture(v)} style={styles.vignette} accessibilityLabel={T("Lire la vidéo")}>
                  {v.hotelCoverUrl ? <Image source={{ uri: v.hotelCoverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                  <View style={styles.vignetteVoile}>
                    <Icon name="play-arrow" size={30} />
                  </View>
                </Pressable>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.legende} numberOfLines={2}>{v.caption?.trim() || T("Sans légende")}</Text>
                  {v.hotelId ? <Text style={styles.meta} numberOfLines={1}>{v.hotelNom}</Text> : null}
                  <Text style={styles.meta}>{dateCourte(v.createdAt)}</Text>
                  <View style={styles.badges}>
                    <Text style={[styles.badge, { color: statut.color, borderColor: statut.color }]}>{statut.label}</Text>
                    {v.isBoosted ? <Text style={[styles.badge, { color: colors.amber, borderColor: colors.amber }]}><Tr>{"Boostée"}</Tr></Text> : null}
                  </View>
                  <View style={styles.stats}>
                    <Stat icon="visibility" valeur={v.viewsCount} />
                    <Stat icon="favorite" valeur={v.likesCount} />
                    <Stat icon="chat-bubble" valeur={v.commentsCount} />
                  </View>
                  <View style={styles.actions}>
                    {v.status === "masque" ? (
                      <Action icon="restore" label="Republier" onPress={() => republier.mutate(v.id)} disabled={enCours} />
                    ) : (
                      <Action icon="delete-outline" label="Retirer" onPress={() => confirmerRetrait(v)} disabled={enCours} danger />
                    )}
                    {v.status === "actif" && !v.isBoosted ? (
                      <Action icon="rocket-launch" label="Booster" onPress={() => setBoost(v)} disabled={enCours} />
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <VideoPlayerModal uri={lecture?.videoUrl ?? null} caption={lecture?.caption} onClose={() => setLecture(null)} />
      {boost ? <BoostSheet visible onClose={() => setBoost(null)} videoUrl={boost.videoUrl} hotelId={boost.hotelId} /> : null}
    </View>
  );
}

function Stat({ icon, valeur }: { icon: IconName; valeur: number }) {
  return (
    <View style={styles.stat}>
      <Icon name={icon} size={14} color={colors.white60} />
      <Text style={styles.meta}>{nombre(valeur)}</Text>
    </View>
  );
}

function Action({ icon, label, onPress, disabled, danger = false }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  const couleur = danger ? "#f87171" : colors.white85;
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[styles.action, disabled && { opacity: 0.4 }]} accessibilityRole="button">
      <Icon name={icon} size={16} color={couleur} />
      <Text style={[styles.actionTexte, { color: couleur }]}><Tr>{label}</Tr></Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", paddingVertical: 24 },
  carte: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  vignette: { width: 86, height: 140, borderRadius: 10, overflow: "hidden", backgroundColor: colors.card },
  vignetteVoile: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" },
  legende: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  meta: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  badge: { fontFamily: fonts.interSemiBold, fontSize: 11, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 },
  stats: { flexDirection: "row", gap: 14, marginTop: 2 },
  stat: { flexDirection: "row", alignItems: "center", gap: 4 },
  actions: { flexDirection: "row", gap: 8, marginTop: 6 },
  action: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.white15 },
  actionTexte: { fontFamily: fonts.interSemiBold, fontSize: 12 },
});
