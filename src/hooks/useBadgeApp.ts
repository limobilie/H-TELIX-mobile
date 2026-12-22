import { useEffect } from "react";
import { AppState } from "react-native";
import { useNotifications } from "@/hooks/queries";
import { majBadgeApp } from "@/lib/push";
import { useAuth } from "@/providers/AuthProvider";

/**
 * Garde la pastille de l'icône de l'appli égale au nombre de notifications non
 * lues. Les notifications sont relues au retour de l'appli au premier plan ;
 * l'ouverture de l'écran Notifications les marque lues, ce qui remet la
 * pastille à zéro.
 */
export function useBadgeApp(): number {
  const { session } = useAuth();
  const { data, refetch } = useNotifications();
  const nonLues = session ? data?.unreadCount ?? 0 : 0;

  useEffect(() => {
    void majBadgeApp(nonLues);
  }, [nonLues]);

  useEffect(() => {
    if (!session) return;
    const abonnement = AppState.addEventListener("change", (etat) => {
      if (etat === "active") void refetch();
    });
    return () => abonnement.remove();
  }, [session, refetch]);

  return nonLues;
}
