import { useEffect } from "react";
import { AppState } from "react-native";
import { useClocheHotel } from "@/hooks/cloche-hotel";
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
  // Compte hôtel : l'activité de l'établissement compte dans la même cloche.
  const cloche = useClocheHotel();
  const nonLues = session ? (data?.unreadCount ?? 0) + cloche.nonLues : 0;
  const actualiserCloche = cloche.actualiser;

  useEffect(() => {
    void majBadgeApp(nonLues);
  }, [nonLues]);

  useEffect(() => {
    if (!session) return;
    const abonnement = AppState.addEventListener("change", (etat) => {
      if (etat === "active") { void refetch(); if (cloche.estHotel) void actualiserCloche(); }
    });
    return () => abonnement.remove();
  }, [session, refetch, cloche.estHotel, actualiserCloche]);

  return nonLues;
}
