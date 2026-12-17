/**
 * Points OTELIX → FCFA (même règle que web/lib/finance/points.ts) :
 * 1 000 points = 500 FCFA, convertibles seulement à partir de 50 points.
 */
export const FCFA_PAR_POINT = 0.5;
export const MIN_POINTS = 50;

/** Montant FCFA utilisable : 0 tant que le seuil de 50 points n'est pas atteint. */
export function pointsEnFcfa(points: number): number {
  if (!Number.isFinite(points) || points < MIN_POINTS) return 0;
  return Math.round(points * FCFA_PAR_POINT);
}

/** Points manquants pour atteindre le seuil de conversion. */
export function pointsAvantConversion(points: number): number {
  return Math.max(0, MIN_POINTS - Math.max(0, points));
}
