import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";
import { api } from "@/lib/api";
import { getVisitorId } from "@/lib/visitor";

/**
 * OTELIX Créateur — port de web/lib/hooks/useCreatorViewTracker.ts : mesure le
 * temps réellement regardé d'une vidéo de voyageur et l'envoie à
 * POST /api/createur/views quand la vidéo quitte l'écran (défilement, appli
 * en arrière-plan, démontage). Le serveur décide seul de l'éligibilité de la
 * vue (durée minimale, doublons, antifraude — cahier §6.2). Ne touche pas au
 * compteur de vues du flux (/api/feed/views).
 */
async function envoyer(videoId: string, secondes: number) {
  const visitorId = await getVisitorId().catch(() => undefined);
  await api("/api/createur/views", {
    method: "POST",
    body: { videoId, watchedSeconds: Math.round(secondes * 10) / 10, visitorId },
  }).catch(() => {});
}

export function useCreatorViewTracker({ videoId, enabled, isActive }: { videoId?: string | null; enabled: boolean; isActive: boolean }) {
  const regarde = useRef(0);
  const dernier = useRef<number | null>(null);

  const vider = useCallback(() => {
    const secondes = regarde.current;
    regarde.current = 0;
    dernier.current = null;
    if (!enabled || !videoId || secondes < 1) return;
    envoyer(videoId, secondes);
  }, [enabled, videoId]);

  // Fin de visionnage : la vidéo n'est plus à l'écran.
  useEffect(() => {
    if (!isActive) vider();
  }, [isActive, vider]);

  // Appli en arrière-plan / composant démonté.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (etat) => {
      if (etat !== "active") vider();
    });
    return () => {
      sub.remove();
      vider();
    };
  }, [vider]);

  /** Position de lecture (événement timeUpdate) : n'additionne que la lecture continue. */
  const onTimeUpdate = useCallback(
    (position: number) => {
      if (!enabled || !isActive) return;
      const precedent = dernier.current;
      if (precedent !== null) {
        const delta = position - precedent;
        if (delta > 0 && delta < 1.5) regarde.current += delta;
      }
      dernier.current = position;
    },
    [enabled, isActive],
  );

  /** Photos de voyageurs : durée d'affichage ajoutée d'un bloc (addSeconds du web). */
  const addSeconds = useCallback(
    (secondes: number) => {
      if (enabled && secondes > 0) regarde.current += secondes;
    },
    [enabled],
  );

  return { onTimeUpdate, addSeconds };
}
