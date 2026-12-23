import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";
import { useClocheHotel } from "@/hooks/cloche-hotel";
import { useNotifications } from "@/hooks/queries";
import { majBadgeApp } from "@/lib/push";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/AuthProvider";

/**
 * Garde la pastille de l'icône de l'appli égale au nombre de notifications non
 * lues. L'ouverture de l'écran Notifications les marque lues (côté serveur),
 * ce qui remet la pastille à zéro.
 *
 * « Lu » synchronisé entre appareils : après une lecture, le serveur diffuse
 * un signal Realtime sur le canal `notifs-lues-<id du compte>` (voir
 * web/lib/notifications/signalLu.ts) ; l'appli recharge alors aussitôt sa
 * cloche, et inversement le web suit les lectures faites ici. Les
 * notifications sont aussi relues au retour de l'appli au premier plan.
 */
export function useBadgeApp(): number {
  const { session, userId } = useAuth();
  const qc = useQueryClient();
  const { data } = useNotifications();
  // Compte hôtel : l'activité de l'établissement compte dans la même cloche.
  const cloche = useClocheHotel();
  const nonLues = session ? (data?.unreadCount ?? 0) + cloche.nonLues : 0;

  useEffect(() => {
    void majBadgeApp(nonLues);
  }, [nonLues]);

  useEffect(() => {
    if (!session || !userId) return;
    const recharger = () => {
      void qc.invalidateQueries({ queryKey: ["client", "notifications"] });
      void qc.invalidateQueries({ queryKey: ["hotel", "cloche"] });
    };
    const canal = supabase
      .channel(`notifs-lues-${userId}`)
      .on("broadcast", { event: "maj" }, recharger)
      .subscribe();
    const abonnement = AppState.addEventListener("change", (etat) => {
      if (etat === "active") recharger();
    });
    return () => {
      abonnement.remove();
      void supabase.removeChannel(canal);
    };
  }, [session, userId, qc]);

  return nonLues;
}
