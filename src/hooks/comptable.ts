import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/AuthProvider";
import { mfaRequis } from "@/hooks/superadmin";

/**
 * Espace comptable natif — routes /api/finance/* (requireFinanceAccess :
 * comptable ou superadmin). Les autres données (paiements, analytiques,
 * payouts, commerciaux, logs) réutilisent les hooks de hooks/superadmin.ts,
 * ces routes étant ouvertes au comptable côté serveur.
 * Clés sous ["superadmin", …] : rechargées après la double authentification.
 */

export type DepenseOtelix = { id: string; montant: number; libelle: string; categorie: string; date_depense: string; created_at: string };
export type BudgetOtelix = { id: string; categorie: string; mois: string; montant_prevu: number };

export function useDepensesFinance() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "depenses-otelix", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{ depenses?: DepenseOtelix[] } | null>("/api/finance/depenses");
      return Array.isArray(d?.depenses) ? d.depenses : [];
    },
  });
}

export function ajouterDepenseFinance(corps: { montant: number; libelle: string; categorie: string; dateDepense: string }) {
  return api<unknown>("/api/finance/depenses", { method: "POST", body: corps });
}
export function supprimerDepenseFinance(id: string) {
  return api<unknown>("/api/finance/depenses", { method: "DELETE", body: { id } });
}

export function useBudgetsFinance() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "budgets-otelix", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{ budgets?: BudgetOtelix[] } | null>("/api/finance/budget");
      return Array.isArray(d?.budgets) ? d.budgets : [];
    },
  });
}

/** mois au format AAAA-MM-01 (validé par le serveur). */
export function enregistrerBudgetFinance(categorie: string, mois: string, montantPrevu: number) {
  return api<unknown>("/api/finance/budget", { method: "POST", body: { categorie, mois, montantPrevu } });
}

/** Tables suivies par l'observation comptable du web (database/migrations/add-observation-realtime.sql). */
const TABLES_FINANCE = ["hotels", "reservations", "abonnements", "commissions", "commission_paiements", "depenses", "payouts", "system_logs"];
let numeroCanal = 0;

/**
 * Mise à jour en temps réel, comme web/components/superadmin/ComptableObservation :
 * tout changement d'une table financière recharge les données de l'écran.
 * Les rafales d'évènements sont regroupées (un seul rechargement par seconde).
 */
export function useTempsReelFinance() {
  const qc = useQueryClient();
  const { userId } = useAuth();
  useEffect(() => {
    if (!userId) return;
    let minuterie: ReturnType<typeof setTimeout> | null = null;
    const recharger = () => {
      if (minuterie) return;
      minuterie = setTimeout(() => {
        minuterie = null;
        qc.invalidateQueries({ queryKey: ["superadmin"] });
      }, 1000);
    };
    let canal = supabase.channel(`finance-${userId}-${++numeroCanal}`);
    for (const table of TABLES_FINANCE) {
      canal = canal.on("postgres_changes", { event: "*", schema: "public", table }, recharger);
    }
    canal.subscribe();
    return () => {
      if (minuterie) clearTimeout(minuterie);
      supabase.removeChannel(canal);
    };
  }, [qc, userId]);
}
