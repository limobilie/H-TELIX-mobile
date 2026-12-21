import { apiPartagerPdf } from "@/lib/api";

/**
 * Libellés, couleurs et calculs partagés de l'espace comptable — repris de
 * web/lib/finance/labels.ts et des pages web/app/comptable/(protege)/*.
 */

export const CATEGORIES_DEPENSE = ["hebergement", "salaires", "marketing", "frais_paiement", "juridique", "autre"] as const;
export type CategorieDepense = (typeof CATEGORIES_DEPENSE)[number];

export const LIBELLE_CATEGORIE: Record<string, string> = {
  hebergement: "Hébergement serveur",
  salaires: "Salaires",
  marketing: "Marketing",
  frais_paiement: "Frais de paiement",
  juridique: "Juridique",
  autre: "Autre",
};
export const COULEUR_CATEGORIE: Record<string, string> = {
  hebergement: "#3B6FD9",
  salaires: "#E5000A",
  marketing: "#8B5CF6",
  frais_paiement: "#0EA5A4",
  juridique: "#C2650F",
  autre: "#6B7280",
};

/** Couleurs des graphiques de l'espace comptable. */
export const TEAL = "#0EA5A4";
export const ROUGE = "#E5000A";

export const METHODE_FINANCE: Record<string, { libelle: string; couleur: string }> = {
  wave: { libelle: "Wave", couleur: "#1DC8CD" },
  orange_money: { libelle: "Orange Money", couleur: "#FF6600" },
  mtn_momo: { libelle: "MTN MoMo", couleur: "#E3B90E" },
  moov_money: { libelle: "Moov Money", couleur: "#B05CC9" },
  carte: { libelle: "Carte", couleur: "#5B8DEF" },
  especes: { libelle: "Espèces", couleur: "#10B981" },
  inconnu: { libelle: "Non renseigné", couleur: "rgba(255,255,255,0.5)" },
};
export const STATUT_RESA_FINANCE: Record<string, { libelle: string; couleur: string }> = {
  confirmee: { libelle: "Confirmée", couleur: "#10B981" },
  check_in: { libelle: "Check-in", couleur: "#E5000A" },
  check_out: { libelle: "Check-out", couleur: "#8B5CF6" },
  annulee: { libelle: "Annulée", couleur: "#FF5A5F" },
  en_attente: { libelle: "En attente", couleur: "#3B6FD9" },
};
export const ABO_FINANCE: Record<string, { libelle: string; couleur: string }> = {
  actif: { libelle: "Actif", couleur: "#10B981" },
  impayé: { libelle: "Impayé", couleur: "#FF5A5F" },
  suspendu: { libelle: "Suspendu", couleur: "rgba(255,255,255,0.6)" },
  essai: { libelle: "Essai", couleur: "#3B6FD9" },
};
export const PAYOUT_TYPE_FINANCE: Record<string, string> = {
  commission_commercial: "Commission commerciale",
  reversement_hotel: "Reversement hôtel",
  remboursement_reservation: "Remboursement réservation",
};
export const PAYOUT_STATUT_FINANCE: Record<string, { libelle: string; couleur: string }> = {
  en_attente: { libelle: "En attente", couleur: "#3B6FD9" },
  en_cours: { libelle: "En cours", couleur: "#C2650F" },
  complete: { libelle: "Complété", couleur: "#10B981" },
  echoue: { libelle: "Échoué", couleur: "#FF5A5F" },
};
export const NIVEAU_LOG: Record<string, { libelle: string; couleur: string }> = {
  info: { libelle: "Info", couleur: "#3B6FD9" },
  success: { libelle: "Succès", couleur: "#10B981" },
  warning: { libelle: "Attention", couleur: "#D4A017" },
  error: { libelle: "Erreur", couleur: "#FF5A5F" },
};

/** Montant absolu formaté comme fmt() du web (le signe est géré à part). */
export function fmt(n: number): string {
  return Math.round(Math.abs(n)).toLocaleString("fr-FR");
}
export function dateFr(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}
export function dateHeureFr(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Premier jour du mois courant décalé de `decalage` mois, au format AAAA-MM-01. */
export function moisCle(decalage = 0): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - decalage);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}
/** Mois glissant (AAAA-MM) et son libellé court, `decalage` mois avant aujourd'hui. */
export function moisGlissant(decalage: number, avecAnnee = false): { cle: string; libelle: string } {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - decalage);
  return {
    cle: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
    libelle: d.toLocaleDateString("fr-FR", avecAnnee ? { month: "short", year: "2-digit" } : { month: "short" }),
  };
}
export function joursDepuis(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}
export function joursAvant(iso: string): number {
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
}

/** Commissions du mois non encore versées (même calcul que trésorerie/dashboard web). */
export function commissionsAVerser(
  commissions: { commercial_id: string; mois: string; montant_fcfa: number }[],
  paiements: { commercial_id: string; mois: string }[],
  mois: string,
): number {
  const parCommercial = new Map<string, number>();
  commissions.filter((c) => c.mois === mois).forEach((c) => parCommercial.set(c.commercial_id, (parCommercial.get(c.commercial_id) ?? 0) + c.montant_fcfa));
  let total = 0;
  parCommercial.forEach((montant, id) => {
    if (!paiements.some((p) => p.commercial_id === id && p.mois === mois)) total += montant;
  });
  return total;
}

/** Export PDF tabulaire (POST /api/finance/export-pdf) puis feuille de partage. */
export function partagerPdfTableau(
  nomFichier: string,
  corps: { titre: string; sousTitre?: string; colonnes: string[]; lignes: (string | number)[][] },
): Promise<void> {
  return apiPartagerPdf("/api/finance/export-pdf", corps, nomFichier);
}

/** Valide une date saisie AAAA-MM-JJ. */
export function dateValide(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s).getTime());
}
