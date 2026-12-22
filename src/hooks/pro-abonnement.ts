import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { ouvrirPaiement, type IssuePaiement } from "@/lib/paiement";
import type { DureeAbonnement, PlanPayant, TarifsPlan } from "@/lib/plans";
import { supabase } from "@/lib/supabase";

/**
 * Abonnement de l'hôtel : mêmes lectures que web/app/admin/abonnement,
 * choisir-plan et upgrade (client Supabase soumis au RLS). Le paiement passe
 * par /api/jeko/subscription-checkout, qui recalcule le montant côté serveur.
 */
export type HotelAbonnement = {
  nom: string;
  plan: string;
  date_expiration: string | null;
  statut_abonnement: string;
};

export type PaiementAbonnement = {
  id: string;
  plan: string;
  montant: number;
  date_debut: string;
  date_fin: string;
  statut: string;
  moyen_paiement: string | null;
  created_at: string;
};

type LignePlan = { id: string; prix_mensuel: number | null; prix_trimestriel: number | null; prix_annuel: number | null };

/** Tarifs de plans_config, indexés par formule. */
async function lireTarifs(): Promise<Record<string, TarifsPlan>> {
  const { data } = await supabase.from("plans_config").select("id, prix_mensuel, prix_trimestriel, prix_annuel");
  const map: Record<string, TarifsPlan> = {};
  for (const p of (data ?? []) as LignePlan[]) {
    map[p.id] = { mensuel: p.prix_mensuel, trimestriel: p.prix_trimestriel, annuel: p.prix_annuel };
  }
  return map;
}

export function useTarifsPlans() {
  return useQuery({ queryKey: ["pro", "plans-config"], staleTime: 10 * 60_000, queryFn: lireTarifs });
}

export function useAbonnement(hotelId: string | null | undefined) {
  return useQuery({
    queryKey: ["pro", "abonnement", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [h, hist] = await Promise.all([
        supabase.from("hotels").select("nom, plan, date_expiration, statut_abonnement").eq("id", hotelId!).maybeSingle(),
        supabase.from("abonnements").select("*").eq("hotel_id", hotelId!).order("created_at", { ascending: false }),
      ]);
      if (h.error) throw h.error;
      return {
        hotel: (h.data ?? null) as HotelAbonnement | null,
        historique: (hist.data ?? []) as PaiementAbonnement[],
      };
    },
  });
}

/** Offre de bienvenue OTELIX Créateur (hôtel parrainé) : −X % sur un mois, une fois. */
export function useBienvenueCreateur(actif: boolean) {
  return useQuery({
    queryKey: ["pro", "bienvenue-createur"],
    enabled: actif,
    queryFn: async () => {
      const d = await api<{ eligible?: boolean; pct?: number }>("/api/createur/bienvenue").catch(() => null);
      return d?.eligible ? Number(d.pct) || 0 : 0;
    },
  });
}

/** Prépare le paiement Jèko de la formule puis ouvre la page de paiement. */
export async function payerAbonnement(plan: PlanPayant, duree: DureeAbonnement): Promise<IssuePaiement> {
  const r = await api<{ checkout_url?: string; error?: string }>("/api/jeko/subscription-checkout", {
    method: "POST",
    body: { plan, duree, retour_app: true },
  });
  if (!r.checkout_url) throw new Error(r.error ?? "Erreur lors de la préparation du paiement. Réessayez.");
  return ouvrirPaiement(r.checkout_url);
}
