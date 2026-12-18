import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { api } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { ecranPourCheminSite, lienPartenaireSur } from "@/lib/liens";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** GET /api/publicites (web) — publicités actives, triées par ordre. */
type Pub = {
  id: string;
  titre: string;
  description: string | null;
  titre_en: string | null;
  description_en: string | null;
  image_url: string | null;
  video_url: string | null;
  lien: string | null;
  actif: boolean;
  date_debut: string | null;
  date_fin: string | null;
};

const DUREE_MS = 5000;

/** Même filtre de dates que web/components/ui/CarouselPub.tsx. */
function enCours(p: Pub, aujourdhui: string): boolean {
  if (!p.actif) return false;
  if (p.date_debut && aujourdhui < p.date_debut) return false;
  if (p.date_fin && aujourdhui > p.date_fin) return false;
  return true;
}

/** Ouvre le lien d'une publicité : écran de l'appli si possible, sinon navigateur intégré (http(s) seulement). */
function ouvrir(lien: string | null) {
  if (!lien) return;
  const ecran = lien.startsWith("/") ? ecranPourCheminSite(lien) : null;
  if (ecran) {
    router.push(ecran as never);
    return;
  }
  const sur = lienPartenaireSur(lien, API_URL);
  if (sur) WebBrowser.openBrowserAsync(sur).catch(() => {});
}

/**
 * Carrousel « Publicités & Partenaires » de la liste des hôtels — port de
 * web/components/ui/CarouselPub.tsx : affiche 16:9 (image ou vidéo),
 * défilement automatique toutes les 5 s, points de pagination.
 */
export function CarrouselPub() {
  const { T, lang } = useT();
  const { width } = useWindowDimensions();
  const largeur = width - 32;
  const liste = useRef<FlatList<Pub>>(null);
  const [index, setIndex] = useState(0);

  const { data } = useQuery({
    queryKey: ["publicites"],
    staleTime: 2 * 60_000,
    queryFn: async () => {
      const aujourdhui = new Date().toISOString().split("T")[0];
      return (await api<Pub[]>("/api/publicites")).filter((p) => enCours(p, aujourdhui));
    },
  });
  const pubs = data ?? [];

  // Défilement automatique.
  useEffect(() => {
    if (pubs.length <= 1) return;
    const t = setTimeout(() => {
      const suivant = (index + 1) % pubs.length;
      liste.current?.scrollToIndex({ index: suivant, animated: true });
      setIndex(suivant);
    }, DUREE_MS);
    return () => clearTimeout(t);
  }, [index, pubs.length]);

  // Fonction stable exigée par FlatList (onViewableItemsChanged ne doit pas changer).
  const [surVisible] = useState(() => ({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    const i = viewableItems[0]?.index;
    if (typeof i === "number") setIndex(i);
  });

  if (pubs.length === 0) return null;

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.label}>
        <View style={styles.barre} />
        <Text style={styles.labelTexte}>{T("Publicités & Partenaires")}</Text>
      </View>
      <FlatList
        ref={liste}
        data={pubs}
        keyExtractor={(p) => p.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={surVisible}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        getItemLayout={(_d, i) => ({ length: largeur, offset: largeur * i, index: i })}
        style={{ width: largeur }}
        renderItem={({ item, index: i }) => (
          <Pressable
            onPress={() => ouvrir(item.lien)}
            disabled={!item.lien}
            style={[styles.affiche, { width: largeur, height: (largeur * 9) / 16 }]}
            accessibilityRole={item.lien ? "link" : "image"}
            accessibilityLabel={(lang === "en" && item.titre_en) || item.titre}
          >
            {item.video_url ? (
              <VideoPub uri={item.video_url} actif={i === index} />
            ) : item.image_url ? (
              <Image source={{ uri: item.image_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : null}
          </Pressable>
        )}
      />
      {pubs.length > 1 ? (
        <View style={styles.points}>
          {pubs.map((p, i) => (
            <View key={p.id} style={[styles.point, i === index && styles.pointActif]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function VideoPub({ uri, actif }: { uri: string; actif: boolean }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
  });
  useEffect(() => {
    if (actif) player.play();
    else player.pause();
  }, [player, actif]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />;
}

const styles = StyleSheet.create({
  label: { flexDirection: "row", alignItems: "center", gap: 8 },
  barre: { width: 4, height: 16, borderRadius: 2, backgroundColor: colors.otelixRed },
  labelTexte: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 12, textTransform: "uppercase", letterSpacing: 1 },
  affiche: { borderRadius: 16, overflow: "hidden", backgroundColor: colors.card },
  points: { flexDirection: "row", justifyContent: "center", gap: 6 },
  point: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.white20 },
  pointActif: { width: 18, backgroundColor: colors.otelixRed },
});
