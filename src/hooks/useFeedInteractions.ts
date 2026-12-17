import { useCallback, useEffect, useRef, useState } from "react";
import { api, qs } from "@/lib/api";
import { getVisitorId } from "@/lib/visitor";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Options = {
  hotelId: string;
  partnerId: string | null;
  videoId?: string | null;
  videoUrl: string;
  /** Faux tant que la carte est loin de l'écran : aucun appel serveur. */
  enabled: boolean;
};

/**
 * Likes et vues d'une vidéo du flux — même logique que
 * web/lib/hooks/useFeedInteractions.ts : le like porte sur la vidéo
 * (feed_videos.id), jamais sur l'hôtel ; mise à jour optimiste annulée si
 * le serveur refuse ; vues comptées par URL de vidéo.
 */
export function useFeedInteractions({ hotelId, partnerId, videoId, videoUrl, enabled }: Options) {
  const [isLiked, setIsLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [viewCount, setViewCount] = useState(0);
  const likeEnCours = useRef(false);
  const vraiVideoId = videoId && UUID.test(videoId) ? videoId : null;

  useEffect(() => {
    if (!enabled) return;
    let actif = true;
    (async () => {
      const visitorId = await getVisitorId();
      const [likes, vues] = await Promise.all([
        vraiVideoId
          ? api<{ totalLikes?: number; isLiked?: boolean }>(`/api/feed/likes${qs({ videoId: vraiVideoId, visitorId })}`).catch(() => null)
          : Promise.resolve(null),
        hotelId || partnerId
          ? api<{ byVideo?: Record<string, number> }>(
              `/api/feed/views${qs(hotelId ? { hotelId } : { partnerId })}`,
            ).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (!actif) return;
      if (likes && typeof likes.totalLikes === "number") {
        setLikeCount(likes.totalLikes);
        if (typeof likes.isLiked === "boolean") setIsLiked(likes.isLiked);
      }
      const v = vues?.byVideo?.[videoUrl];
      if (typeof v === "number") setViewCount(v);
    })();
    return () => { actif = false; };
  }, [enabled, vraiVideoId, hotelId, partnerId, videoUrl]);

  const recordView = useCallback(() => {
    setViewCount((n) => n + 1);
    if (!hotelId && !partnerId) return;
    api("/api/feed/views", {
      method: "POST",
      body: { hotelId: hotelId || undefined, partnerId: hotelId ? undefined : partnerId, videoUrl },
    }).catch(() => {});
  }, [hotelId, partnerId, videoUrl]);

  const toggleLike = useCallback(async () => {
    if (!vraiVideoId || likeEnCours.current) return;
    likeEnCours.current = true;
    const suivant = !isLiked;
    setIsLiked(suivant);
    setLikeCount((n) => (suivant ? n + 1 : Math.max(0, n - 1)));
    try {
      const visitorId = await getVisitorId();
      const r = await api<{ totalLikes?: number; isLiked?: boolean }>("/api/feed/likes", {
        method: "POST",
        body: { videoId: vraiVideoId, visitorId, action: "toggle" },
      });
      if (typeof r.totalLikes === "number") setLikeCount(r.totalLikes);
      if (typeof r.isLiked === "boolean") setIsLiked(r.isLiked);
    } catch {
      // Like non enregistré : retour à l'état précédent.
      setIsLiked(!suivant);
      setLikeCount((n) => (suivant ? Math.max(0, n - 1) : n + 1));
    } finally {
      likeEnCours.current = false;
    }
  }, [isLiked, vraiVideoId]);

  return { isLiked, likeCount, viewCount, recordView, toggleLike, canLike: Boolean(vraiVideoId) };
}
