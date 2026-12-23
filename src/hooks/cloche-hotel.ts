import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/AuthProvider";

/**
 * Cloche d'un compte hôtel (hotel_admin / hotel_staff) — GET/POST
 * /api/hotel/cloche, même source que le web : activité de gestion
 * (réservations, arrivées, départs, tickets, room service), nouveaux abonnés,
 * avis et notifications de l'hôtel, regroupés dans l'onglet Notifications avec
 * les notifications personnelles. « Lu » enregistré côté serveur.
 */
export type ElementCloche = {
  id: string;
  type: string;
  titre: string;
  texte: string;
  date: string;
  icone: string;
  couleur: string;
  lienWeb: string | null;
  ecranMobile: string | null;
};
type Fil = { elements: ElementCloche[]; nonLues: number; luJusquau: string | null };

export const ROLES_HOTEL = ["hotel_admin", "hotel_staff"];

export function useClocheHotel() {
  const { userId, role } = useAuth();
  const qc = useQueryClient();
  const estHotel = Boolean(userId) && ROLES_HOTEL.includes(role ?? "");
  const cle = ["hotel", "cloche", userId] as const;

  const fil = useQuery({
    queryKey: cle,
    enabled: estHotel,
    refetchInterval: 60_000,
    queryFn: () => api<Fil>("/api/hotel/cloche"),
  });

  const toutLire = useMutation({
    mutationFn: () => api("/api/hotel/cloche", { method: "POST" }),
    onMutate: () => {
      qc.setQueryData<Fil>(cle, (d) => (d ? { ...d, nonLues: 0, luJusquau: new Date().toISOString() } : d));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: cle }),
  });

  return {
    estHotel,
    elements: estHotel ? fil.data?.elements ?? [] : [],
    nonLues: estHotel ? fil.data?.nonLues ?? 0 : 0,
    luJusquau: fil.data?.luJusquau ?? null,
    chargement: estHotel && fil.isLoading,
    actualiser: () => fil.refetch(),
    toutLire: () => toutLire.mutate(),
  };
}
