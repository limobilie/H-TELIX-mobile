/**
 * Formules d'abonnement hôtel : reprend web/lib/pricing.ts et
 * web/lib/plan-labels.ts. Les tarifs affichés viennent de plans_config ; les
 * valeurs ci-dessous ne servent que de repli, comme sur le site. Le montant
 * réellement payé est toujours recalculé par /api/jeko/subscription-checkout.
 */
export type DureeAbonnement = "1_mois" | "3_mois" | "1_an";
export type PlanPayant = "chambres_plus" | "privilege" | "prestige";

export const DUREES: { cle: DureeAbonnement; libelle: string }[] = [
  { cle: "1_mois", libelle: "1 mois" },
  { cle: "3_mois", libelle: "3 mois" },
  { cle: "1_an", libelle: "1 an" },
];

export const NB_MOIS: Record<DureeAbonnement, number> = { "1_mois": 1, "3_mois": 3, "1_an": 12 };

/** Tarifs de repli (OTELIX_PLANS du site). */
const REPLI: Record<PlanPayant, Record<DureeAbonnement, number>> = {
  chambres_plus: { "1_mois": 40_000, "3_mois": 120_000, "1_an": 480_000 },
  privilege: { "1_mois": 200_000, "3_mois": 500_000, "1_an": 2_000_000 },
  prestige: { "1_mois": 600_000, "3_mois": 1_500_000, "1_an": 6_500_000 },
};

const NOMS: Record<string, string> = {
  gratuit: "OTELIX FREE",
  demo: "OTELIX FREE",
  chambres_plus: "OTELIX FREE+",
  privilege: "OTELIX PRIVILÈGE",
  prestige: "OTELIX PRESTIGE",
};

export function nomPlan(id: string | null | undefined): string {
  return id ? NOMS[id] ?? id : "—";
}

/** Tarifs d'une formule lus dans plans_config. */
export type TarifsPlan = { mensuel?: number | null; trimestriel?: number | null; annuel?: number | null };

/** Même règle que getPrice / getMontant du site : tarif en base s'il est > 0, sinon repli. */
export function montantPlan(tarifs: Record<string, TarifsPlan>, plan: string, duree: DureeAbonnement): number {
  const t = tarifs[plan];
  const val = t ? (duree === "1_an" ? t.annuel : duree === "3_mois" ? t.trimestriel : t.mensuel) : null;
  if (typeof val === "number" && val > 0) return val;
  return (REPLI as Record<string, Record<DureeAbonnement, number>>)[plan]?.[duree] ?? 0;
}

/** Prix plein (mensuel × mois), économie et équivalent mensuel, comme computeDurationPricing. */
export function detailDuree(tarifs: Record<string, TarifsPlan>, plan: string, duree: DureeAbonnement) {
  const montant = montantPlan(tarifs, plan, duree);
  const prixPlein = montantPlan(tarifs, plan, "1_mois") * NB_MOIS[duree];
  return {
    montant,
    prixPlein,
    economie: Math.max(0, prixPlein - montant),
    mensuelEquivalent: Math.round(montant / NB_MOIS[duree]),
  };
}

export function libellePeriode(duree: DureeAbonnement): string {
  return duree === "1_an" ? "an" : duree === "3_mois" ? "3 mois" : "mois";
}
