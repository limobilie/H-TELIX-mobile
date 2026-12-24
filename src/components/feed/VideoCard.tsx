import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useVideoPlayer, VideoView, type VideoPlayer, type VideoTrack } from "expo-video";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { useCreatorViewTracker } from "@/hooks/useCreatorViewTracker";
import { useFeedComments } from "@/hooks/useFeedComments";
import { useFeedInteractions } from "@/hooks/useFeedInteractions";
import { API_URL } from "@/lib/config";
import type { HotelFeedItem } from "@/lib/types";
import { colors, fonts } from "@/theme";
import { Tr } from "../ui/Tr";
import { Icon } from "../ui/Icon";
import { CommentsSheet } from "./CommentsSheet";
import { Filigrane, FILIGRANE_INTERVALLE_S } from "./Filigrane";
import { couperSonOutro, jouerSonOutro, Outro, OUTRO_DUREE_MS } from "./Outro";
import { useAuth } from "@/providers/AuthProvider";
import { BoostSheet } from "./BoostSheet";
import { ReportSheet } from "./ReportSheet";
import { VideoActions } from "./VideoActions";
import { nomAffiche, VideoOverlayInfo } from "./VideoOverlayInfo";
import { useT } from "@/providers/LangProvider";

type Props = {
  item: HotelFeedItem;
  height: number;
  /** Vidéo au centre de l'écran (lecture). */
  isActive: boolean;
  /** Vidéo voisine : lecteur préparé et données chargées à l'avance. */
  isNear: boolean;
  isMuted: boolean;
  /** Hauteur réservée en bas (barre d'onglets + zone sûre). */
  bottomInset: number;
};

/** Carte plein écran du flux — port de web/components/feed/VideoCard.tsx. */
export const VideoCard = memo(function VideoCard({ item, height, isActive, isNear, isMuted, bottomInset }: Props) {
  const { T } = useT();
  const [paused, setPaused] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showBoost, setShowBoost] = useState(false);
  const { userId } = useAuth();
  // Booster : uniquement SA PROPRE vidéo de voyageur (le serveur revérifie).
  const canBoost = item.authorType === "client" && !!userId && item.authorId === userId && !item.isBoosted;
  const { isLiked, likeCount, viewCount, recordView, toggleLike } = useFeedInteractions({
    hotelId: item.hotelId,
    partnerId: item.partnerId,
    videoId: item.videoId,
    videoUrl: item.videoUrl,
    enabled: isNear,
  });
  const { commentCount } = useFeedComments(item.videoId, isNear);
  // OTELIX Créateur : temps réellement regardé des vidéos de voyageurs (comme le web).
  const suiviCreateur = useCreatorViewTracker({
    videoId: item.videoId,
    enabled: item.authorType === "client" && Boolean(item.videoId),
    isActive,
  });

  // Écran de fin OTELIX (logo + nom + jingle) avant chaque reprise, comme le web.
  const [outro, setOutro] = useState(false);
  const minuteurOutro = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Format de la vidéo : horizontale ou carrée (ratio >= 0,7) affichée en entier, comme le web.
  const [ratio, setRatio] = useState<number | null>(null);
  const horizontale = ratio !== null && ratio >= 0.7;

  // Hors écran, la pause manuelle est oubliée : la vidéo repart à son retour.
  const [etaitActive, setEtaitActive] = useState(isActive);
  if (etaitActive !== isActive) {
    setEtaitActive(isActive);
    if (!isActive) {
      setPaused(false);
      setOutro(false);
    }
  }

  // Pas de lecteur ni de filigrane sur une photo publiée (même test que le web).
  const estPhoto = /\.(jpe?g|png|webp|gif|avif)($|\?)/i.test(item.videoUrl || "");

  // Une vue par passage à l'écran (comme le web : une photo compte après 2 s d'affichage).
  const vueComptee = useRef(false);
  useEffect(() => {
    if (!isActive) {
      vueComptee.current = false;
      return;
    }
    if (vueComptee.current) return;
    const compter = () => {
      vueComptee.current = true;
      recordView();
    };
    if (!estPhoto) {
      compter();
      return;
    }
    const t = setTimeout(compter, 2000);
    return () => clearTimeout(t);
  }, [isActive, recordView, estPhoto]);

  // Photos de voyageurs : temps d'affichage compté pour OTELIX Créateur (comme le web).
  const ajouterSecondes = suiviCreateur.addSeconds;
  useEffect(() => {
    if (!estPhoto || !isActive) return;
    const debut = Date.now();
    return () => ajouterSecondes((Date.now() - debut) / 1000);
  }, [estPhoto, isActive, ajouterSecondes]);

  // Vidéo illisible : message « Vidéo non disponible » (comme le web).
  const [erreur, setErreur] = useState(false);
  const signalerErreur = useCallback(() => setErreur(true), []);

  // Toucher : pause / lecture, avec l'icône qui s'affiche brièvement (comme le web).
  const [flash, setFlash] = useState<"play" | "pause" | null>(null);
  const [anim] = useState(() => new Animated.Value(0));
  const minuteurFlash = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (minuteurFlash.current) clearTimeout(minuteurFlash.current); }, []);
  const basculer = () => {
    if (outro || erreur) return;
    const suite = !paused;
    setPaused(suite);
    setFlash(suite ? "pause" : "play");
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 500, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    if (minuteurFlash.current) clearTimeout(minuteurFlash.current);
    minuteurFlash.current = setTimeout(() => setFlash(null), 500);
  };

  // Filigrane : change de place toutes les 5 s de lecture (comme le web).
  const [filigranePos, setFiligranePos] = useState(0);
  const suiviTemps = suiviCreateur.onTimeUpdate;
  const onTemps = useCallback(
    (t: number) => {
      suiviTemps?.(t);
      const pos = Math.floor(Math.max(0, t) / FILIGRANE_INTERVALLE_S);
      setFiligranePos((p) => (p === pos ? p : pos));
    },
    [suiviTemps],
  );
  const finVideo = useCallback(() => {
    if (minuteurOutro.current) return;
    setOutro(true);
    if (!isMuted && isActive) jouerSonOutro();
    minuteurOutro.current = setTimeout(() => {
      minuteurOutro.current = null;
      setOutro(false);
      setFiligranePos(0);
    }, OUTRO_DUREE_MS);
  }, [isMuted, isActive]);
  useEffect(() => () => { if (minuteurOutro.current) clearTimeout(minuteurOutro.current); }, []);
  // Son coupé, ou CETTE vidéo quittée : le jingle (commun au flux) s'arrête et
  // l'écran de fin est abandonné. Les cartes voisines n'y touchent pas.
  const avantActive = useRef(isActive);
  useEffect(() => {
    const quittee = avantActive.current && !isActive;
    avantActive.current = isActive;
    if (quittee && minuteurOutro.current) {
      clearTimeout(minuteurOutro.current);
      minuteurOutro.current = null;
    }
    if (isActive && isMuted) couperSonOutro();
    if (quittee) couperSonOutro();
  }, [isMuted, isActive]);

  const partager = () => {
    const chemin = item.videoId ? `/v/${item.videoId}` : item.authorLink || "/";
    Share.share({ message: `Découvrez ${item.nom} sur OTELIX\n${API_URL}${chemin}` }).catch(() => {});
  };

  const miniature = item.thumbnailUrl || item.coverUrl;

  return (
    <View style={{ height, backgroundColor: colors.black }}>
      {estPhoto ? (
        <Photo uri={item.videoUrl} />
      ) : erreur ? (
        <View style={[StyleSheet.absoluteFill, styles.erreur]}>
          {item.coverUrl ? <Image source={{ uri: item.coverUrl }} style={[StyleSheet.absoluteFill, { opacity: 0.6 }]} contentFit="cover" /> : null}
          <Icon name="videocam-off" size={30} color={colors.otelixRed} />
          <Text style={styles.erreurTxt}><Tr>{"Vidéo non disponible"}</Tr></Text>
        </View>
      ) : miniature ? (
        <Image source={{ uri: miniature }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : null}
      {isNear && !estPhoto && !erreur ? <Lecteur
          uri={item.videoUrl}
          playing={isActive && !paused}
          outro={outro}
          muted={isMuted}
          contain={horizontale}
          onTimeUpdate={onTemps}
          onRatio={setRatio}
          onFin={finVideo}
          onErreur={signalerErreur}
        /> : null}

      {/* Dégradé haut et bas, comme le web (lisibilité du texte et des boutons). */}
      <LinearGradient colors={["rgba(0,0,0,0.4)", "transparent", "rgba(0,0,0,0.85)"]} style={StyleSheet.absoluteFill} pointerEvents="none" />

      {/* Toucher la vidéo : pause / lecture (rien sur une photo, comme le web). */}
      {!estPhoto && !erreur ? (
        <Pressable style={StyleSheet.absoluteFill} onPress={basculer} accessibilityRole="button" accessibilityLabel={paused ? T("Lecture") : T("Pause")}>
          <View style={styles.centre} pointerEvents="none">
            {flash ? (
              <Animated.View
                style={[
                  styles.rond,
                  styles.rondFlash,
                  { opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }] },
                ]}
              >
                <Icon name={flash === "play" ? "play-arrow" : "pause"} size={36} />
              </Animated.View>
            ) : paused ? (
              <View style={styles.rond}>
                <Icon name="play-arrow" size={36} />
              </View>
            ) : null}
          </View>
        </Pressable>
      ) : null}

      {isNear && !estPhoto && !erreur ? (
        <Filigrane position={filigranePos} visible={!outro} format={ratio ? { ratio, mode: horizontale ? "contain" : "cover" } : null} />
      ) : null}
      {outro ? <Outro nom={nomAffiche(item)} /> : null}

      <VideoActions
        item={item}
        bottom={bottomInset + 16}
        isLiked={isLiked}
        likeCount={likeCount}
        commentCount={commentCount}
        viewCount={viewCount}
        onLike={toggleLike}
        onComments={() => setShowComments(true)}
        onShare={partager}
        onBoost={canBoost ? () => setShowBoost(true) : undefined}
        onReport={() => setShowReport(true)}
      />
      <VideoOverlayInfo item={item} bottom={bottomInset + 14} />

      {showComments ? (
        <CommentsSheet
          visible={showComments}
          onClose={() => setShowComments(false)}
          videoId={item.videoId}
          titre={item.title || item.nom}
        />
      ) : null}
      {showReport ? (
        <ReportSheet
          visible={showReport}
          onClose={() => setShowReport(false)}
          contentType="video"
          contentId={item.videoId || item.hotelId}
          hotelId={item.hotelId}
        />
      ) : null}
      {showBoost ? (
        <BoostSheet visible={showBoost} onClose={() => setShowBoost(false)} videoUrl={item.videoUrl} hotelId={item.hotelId} />
      ) : null}
    </View>
  );
});

function Lecteur({
  uri,
  playing,
  outro,
  muted,
  contain,
  onTimeUpdate,
  onRatio,
  onFin,
  onErreur,
}: {
  uri: string;
  playing: boolean;
  /** Écran de fin affiché : lecture suspendue, puis reprise depuis le début. */
  outro: boolean;
  muted: boolean;
  /** Vidéo horizontale ou carrée : affichée en entier (bandes noires), comme le web. */
  contain: boolean;
  onTimeUpdate?: (position: number) => void;
  onRatio: (ratio: number) => void;
  onFin: () => void;
  onErreur: () => void;
}) {
  const player = useVideoPlayer(uri, (p) => {
    // Pas de boucle native : la fin déclenche l'écran de fin OTELIX, puis la reprise.
    p.loop = false;
    p.muted = muted;
    p.timeUpdateEventInterval = 0.5;
  });

  // Position de lecture : suivi des vues créateur + place du filigrane.
  useEffect(() => {
    if (!onTimeUpdate) return;
    const sub = player.addListener("timeUpdate", ({ currentTime }) => onTimeUpdate(currentTime));
    return () => sub.remove();
  }, [player, onTimeUpdate]);

  useEffect(() => {
    const sub = player.addListener("playToEnd", onFin);
    return () => sub.remove();
  }, [player, onFin]);

  // Erreur de lecture : jusqu'à 2 nouveaux essais avant « Vidéo non disponible »
  // (comme le web : une coupure réseau passagère ne masque pas la vidéo pour de bon).
  const lectureVoulue = useRef(playing && !outro);
  useEffect(() => {
    lectureVoulue.current = playing && !outro;
  }, [playing, outro]);
  useEffect(() => {
    let essais = 0;
    let minuteur: ReturnType<typeof setTimeout> | null = null;
    let actif = true;
    const sub = player.addListener("statusChange", ({ status }) => {
      if (status !== "error") return;
      if (essais >= 2) {
        onErreur();
        return;
      }
      essais += 1;
      if (minuteur) clearTimeout(minuteur);
      minuteur = setTimeout(() => {
        minuteur = null;
        if (!actif) return;
        player
          .replaceAsync(uri)
          .then(() => {
            if (actif && lectureVoulue.current) player.play();
          })
          .catch(() => onErreur());
      }, 800 * essais);
    });
    return () => {
      actif = false;
      if (minuteur) clearTimeout(minuteur);
      sub.remove();
    };
  }, [player, uri, onErreur]);

  // Dimensions de la vidéo (équivalent de videoWidth / videoHeight du web).
  useEffect(() => {
    const signaler = (t: VideoTrack | null | undefined) => {
      if (t?.size?.width && t.size.height) onRatio(t.size.width / t.size.height);
    };
    signaler(player.videoTrack);
    const sub = player.addListener("videoTrackChange", ({ videoTrack }) => signaler(videoTrack));
    return () => sub.remove();
  }, [player, onRatio]);

  useEffect(() => {
    appliquerSon(player, muted);
  }, [player, muted]);

  // Fin de l'écran de fin : la vidéo repart du début.
  const outroAvant = useRef(outro);
  useEffect(() => {
    if (outroAvant.current && !outro) revenirAuDebut(player);
    outroAvant.current = outro;
    if (playing && !outro) player.play();
    else player.pause();
  }, [player, playing, outro]);

  return (
    <VideoView
      player={player}
      style={[StyleSheet.absoluteFill, contain && { backgroundColor: colors.black }]}
      contentFit={contain ? "contain" : "cover"}
      nativeControls={false}
    />
  );
}

// Le lecteur est un objet natif qu'on pilote par ses propriétés (API expo-video).
function appliquerSon(player: VideoPlayer, muted: boolean) {
  player.muted = muted;
}

function revenirAuDebut(player: VideoPlayer) {
  player.currentTime = 0;
}

/**
 * Photo publiée — comme le web : plein écran si verticale, entière sur fond
 * flou si horizontale ou carrée (ratio >= 0,7).
 */
function Photo({ uri }: { uri: string }) {
  const [ratio, setRatio] = useState<number | null>(null);
  const horizontale = ratio !== null && ratio >= 0.7;
  return (
    <View style={StyleSheet.absoluteFill}>
      {horizontale ? <Image source={{ uri }} style={[StyleSheet.absoluteFill, { opacity: 0.4 }]} contentFit="cover" blurRadius={30} /> : null}
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        contentFit={horizontale ? "contain" : "cover"}
        onLoad={(e) => {
          const { width, height } = e.source;
          if (width && height) setRatio(width / height);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: "center", justifyContent: "center" },
  rond: { width: 64, height: 64, borderRadius: 32, backgroundColor: "rgba(0,0,0,0.5)", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  rondFlash: { backgroundColor: "rgba(0,0,0,0.6)", borderWidth: 0 },
  erreur: { alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#111116" },
  erreurTxt: { color: colors.white85, fontFamily: fonts.inter, fontSize: 12 },
});
