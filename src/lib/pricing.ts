/**
 * Prix client d'une réservation — copie fidèle de web/lib/finance/pricing.ts
 * (calculateRoomCommissionSplit + calculerPrixClientReservation), pour que
 * le récapitulatif affiche le même total que le web. Le montant réellement
 * facturé reste recalculé par le serveur (lib/actions/reservation.ts).
 *
 *   Mobile Money      : prix + 5 %
 *   Virement bancaire : prix + 3 % + 2 000 FCFA
 */
const BAREME = { mobileMoneyPct: 5, virementPct: 3, fraisVirement: 2000 } as const;

function estVirementBancaire(mode: string | null | undefined): boolean {
  return mode === "virement_civ" || mode === "virement_international";
}

export function prixClientReservation(prixHebergement: number, modeVersement?: string | null) {
  const prix = Math.max(0, Math.round(prixHebergement || 0));
  if (prix <= 0) return { prixHebergement: 0, fraisService: 0, prixClient: 0 };

  const virement = estVirementBancaire(modeVersement);
  const taux = virement ? BAREME.virementPct : BAREME.mobileMoneyPct;
  let partOtelix = Math.round((prix * taux) / 100 / 10) * 10;
  if (prix >= 50 && partOtelix === 0) partOtelix = 10;
  const fraisService = partOtelix + (virement ? BAREME.fraisVirement : 0);

  return { prixHebergement: prix, fraisService, prixClient: prix + fraisService };
}
