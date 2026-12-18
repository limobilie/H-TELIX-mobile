import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useTempsReel, type StatutReservation } from "./pro";

/**
 * Finances (reversements Jèko, web/app/admin/finances via /api/finances/hotel,
 * réservé à la direction) et Paiements (encaissements, web/app/admin/paiements).
 */

export type Versement = {
  id: string;
  montant: number;
  statut: "en_attente" | "en_cours" | "complete" | "echoue" | string;
  disponible_a: string;
  created_at: string;
  genius_reference: string | null;
};

export type Encaissement = {
  id: string;
  montant_total: number;
  commission_montant: number | null;
  montant_hotel: number | null;
  created_at: string;
  clients: { nom: string | null; prenom: string | null } | null;
};

export type Finances = {
  hotel: { nom: string; operateur_paiement: string | null; mode_versement: string | null; telephone: string | null } | null;
  stats: {
    totalEncaisses?: number;
    totalCommissionsOtelix?: number;
    totalEnAttenteVersement?: number;
    totalVerse?: number;
    prochainVersementLe?: string | null;
  };
  reservations: Encaissement[];
  payouts: Versement[];
  payoutsEchoues: Versement[];
};

export const STATUTS_VERSEMENT: Record<string, { libelle: string; couleur: string }> = {
  en_attente: { libelle: "En attente (délai 4 jours)", couleur: "#F59E0B" },
  en_cours: { libelle: "Envoyé", couleur: "#3B82F6" },
  complete: { libelle: "Reçu", couleur: "#10B981" },
  echoue: { libelle: "Échec", couleur: "#EF4444" },
};

export const OPERATEURS_VERSEMENT: Record<string, string> = { wave: "Wave", orange: "Orange Money", moov: "Moov Money", mtn: "MTN Money" };

export function useFinancesHotel(hotelId: string | null | undefined) {
  return useQuery({
    queryKey: ["pro", "finances", hotelId],
    enabled: Boolean(hotelId),
    retry: false,
    queryFn: () => api<Finances & { success?: boolean }>("/api/finances/hotel"),
  });
}

export type Paiement = {
  id: string;
  client_id: string | null;
  montant_total: number;
  statut: StatutReservation;
  created_at: string;
  date_arrivee: string;
  date_depart: string;
  nb_nuits: number | null;
};

export function usePaiements(hotelId: string | null | undefined) {
  const cle = ["pro", "paiements", hotelId] as const;
  useTempsReel(hotelId, ["reservations"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [res, cl] = await Promise.all([
        supabase
          .from("reservations")
          .select("id,chambre_id,client_id,montant_total,statut,created_at,date_arrivee,date_depart,nb_nuits")
          .eq("hotel_id", hotelId!)
          .order("created_at", { ascending: false }),
        supabase.from("clients").select("id,nom,prenom").eq("hotel_id", hotelId!),
      ]);
      if (res.error) throw new Error("Impossible de charger les paiements.");
      return {
        reservations: (res.data ?? []) as Paiement[],
        clients: (cl.data ?? []) as { id: string; nom: string; prenom: string }[],
      };
    },
  });
}
