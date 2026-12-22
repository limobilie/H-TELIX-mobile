import { useQuery } from "@tanstack/react-query";
import { api, ApiError, qs } from "@/lib/api";
import { supabase } from "@/lib/supabase";

/**
 * OTELIX Exchange (web/app/admin/exchange) : mêmes routes /api/exchange/*.
 * Le module peut être coupé côté site (NEXT_PUBLIC_EXCHANGE_ACTIF) : les
 * routes répondent alors 503, et l'écran affiche le même message que le web.
 */
export type OpportuniteExchange = {
  id: string;
  source_hotel_id: string;
  source_hotel?: { id: string; nom: string; ville: string; etoiles: number; logo_url?: string | null } | null;
  client_nom: string;
  ville: string;
  etoiles_min: number;
  chambre_type: string;
  date_arrivee: string;
  date_depart: string;
  nb_nuits: number;
  budget_total: number;
  statut: string;
  commission_apporteur_3pct: number;
  commission_otelix_2pct: number;
  part_hotel_gagnant_95pct: number;
  created_at: string;
  assigned_hotel?: { nom: string; ville: string } | null;
};

export type StatsExchange = {
  totalOpportunitiesActives: number;
  totalCommissionsApporteur: number;
  totalChiffreGagne: number;
  nbOpportunitesTransferees: number;
  nbOpportunitesGagnees: number;
};

export type DonneesExchange =
  | { desactive: true; message: string }
  | {
      desactive: false;
      hotel: { id: string; nom: string; ville: string | null } | null;
      disponibles: OpportuniteExchange[];
      transferees: OpportuniteExchange[];
      gagnees: OpportuniteExchange[];
      stats: StatsExchange;
      exchangeActif: boolean;
    };

const STATS_VIDES: StatsExchange = {
  totalOpportunitiesActives: 0,
  totalCommissionsApporteur: 0,
  totalChiffreGagne: 0,
  nbOpportunitesTransferees: 0,
  nbOpportunitesGagnees: 0,
};

export function useExchange(hotelId: string | null | undefined) {
  return useQuery({
    queryKey: ["pro", "exchange", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async (): Promise<DonneesExchange> => {
      const { data: h } = await supabase.from("hotels").select("id, nom, ville").eq("id", hotelId!).maybeSingle();
      const hotel = (h ?? null) as { id: string; nom: string; ville: string | null } | null;
      const ville = hotel?.ville || "Abidjan";
      try {
        const opp = await api<{
          availableOpportunities?: OpportuniteExchange[];
          transferredOpportunities?: OpportuniteExchange[];
          wonOpportunities?: OpportuniteExchange[];
          stats?: StatsExchange;
        }>(`/api/exchange/opportunities${qs({ hotelId, ville })}`);
        const reglages = await api<{ exchangeActif?: boolean }>("/api/exchange/settings").catch(() => null);
        return {
          desactive: false,
          hotel,
          disponibles: opp.availableOpportunities ?? [],
          transferees: opp.transferredOpportunities ?? [],
          gagnees: opp.wonOpportunities ?? [],
          stats: opp.stats ?? STATS_VIDES,
          exchangeActif: typeof reglages?.exchangeActif === "boolean" ? reglages.exchangeActif : true,
        };
      } catch (e) {
        if (e instanceof ApiError && e.status === 503) return { desactive: true, message: e.message };
        throw e;
      }
    },
  });
}

/** Accepte une opportunité : l'hôtel attribué est déduit de la session côté serveur. */
export function accepterOpportunite(id: string, hotelId: string) {
  return api<{ success?: boolean; error?: string }>("/api/exchange/opportunities", {
    method: "PATCH",
    body: { opportunity_id: id, assigned_hotel_id: hotelId },
  });
}

export function changerParticipationExchange(actif: boolean) {
  return api<{ success?: boolean; error?: string }>("/api/exchange/settings", { method: "POST", body: { exchangeActif: actif } });
}

/** Exchange activé côté site ? (les routes répondent 503 quand il est coupé). */
export function useExchangeDisponible(actif: boolean) {
  return useQuery({
    queryKey: ["pro", "exchange-disponible"],
    enabled: actif,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      try {
        await api("/api/exchange/settings");
        return true;
      } catch (e) {
        return !(e instanceof ApiError && e.status === 503);
      }
    },
  });
}
