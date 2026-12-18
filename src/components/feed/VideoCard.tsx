import { Image } from "expo-image";
import { useVideoPlayer, VideoView, type VideoPlayer } from "expo-video";
import { memo, useEffect, useRef, useState } from "react";
import { Pressable, Share, StyleSheet, View } from "react-native";
import { useCreatorViewTracker } from "@/hooks/useCreatorViewTracker";
import { useFeedComments } from "@/hooks/useFeedComments";
import { useFeedInteractions } from "@/hooks/useFeedInteractions";
import { API_URL } from "@/lib/config";
import type { HotelFeedItem } from "@/lib/types";
import { colors } from "@/theme";
import { Icon } from "../ui/Icon";
import { CommentsSheet } from "./CommentsSheet";
import { useAuth } from "@/providers/AuthProvider";
import { BoostSheet } from "./BoostSheet";
import { ReportSheet } from "./ReportSheet";
import { VideoActions } from "./VideoActions";
import { VideoOverlayInfo } from "./VideoOverlayInfo";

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

  // Hors écran, la pause manuelle est oubliée : la vidéo repart à son retour.
  const [etaitActive, setEtaitActive] = useState(isActive);
  if (etaitActive !== isActive) {
    setEtaitActive(isActive);
    if (!isActive) setPaused(false);
  }

  // Une vue par passage à l'écran (comme le web, qui compte à la lecture).
  const vueComptee = useRef(false);
  useEffect(() => {
    if (isActive && !vueComptee.current) {
      vueComptee.current = true;
      recordView();
    }
    if (!isActive) vueComptee.current = false;
  }, [isActive, recordView]);

  const partager = () => {
    const chemin = item.videoId ? `/v/${item.videoId}` : item.authorLink || "/";
    Share.share({ message: `Découvrez ${item.nom} sur OTELIX\n${API_URL}${chemin}` }).catch(() => {});
  };

  const miniature = item.thumbnailUrl || item.coverUrl;

  return (
    <View style={{ height, backgroundColor: colors.black }}>
      {miniature ? <Image source={{ uri: miniature }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      {isNear ? <Lecteur uri={item.videoUrl} playing={isActive && !paused} muted={isMuted} onTimeUpdate={suiviCreateur.onTimeUpdate} /> : null}

      <Pressable style={StyleSheet.absoluteFill} onPress={() => setPaused((p) => !p)} accessibilityLabel={paused ? "Lecture" : "Pause"}>
        {paused ? (
          <View style={styles.pause}>
            <Icon name="play-arrow" size={72} color="rgba(255,255,255,0.8)" />
          </View>
        ) : null}
      </Pressable>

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
  muted,
  onTimeUpdate,
}: {
  uri: string;
  playing: boolean;
  muted: boolean;
  onTimeUpdate?: (position: number) => void;
}) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = muted;
    p.timeUpdateEventInterval = 0.5;
  });

  // Position de lecture pour le suivi des vues créateur.
  useEffect(() => {
    if (!onTimeUpdate) return;
    const sub = player.addListener("timeUpdate", ({ currentTime }) => onTimeUpdate(currentTime));
    return () => sub.remove();
  }, [player, onTimeUpdate]);

  useEffect(() => {
    appliquerSon(player, muted);
  }, [player, muted]);

  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);

  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />;
}

// Le lecteur est un objet natif qu'on pilote par ses propriétés (API expo-video).
function appliquerSon(player: VideoPlayer, muted: boolean) {
  player.muted = muted;
}

const styles = StyleSheet.create({
  pause: { flex: 1, alignItems: "center", justifyContent: "center" },
});
