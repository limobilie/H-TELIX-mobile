/** 12 500 → « 12 500 » (séparateur français, comme toLocaleString("fr-FR") du web). */
export function nombre(n: number | null | undefined): string {
  const v = Math.round(Number(n) || 0);
  return v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function fcfa(n: number | null | undefined): string {
  return `${nombre(n)} FCFA`;
}

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** "2026-12-24" → « 24 déc. 2026 ». */
export function dateCourte(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Date du jour décalée de `jours`, au format AAAA-MM-JJ (heure locale). */
export function isoJour(jours = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + jours);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function ajouterJours(iso: string, jours: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + jours);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function nbNuits(arrivee: string, depart: string): number {
  if (!arrivee || !depart) return 0;
  const ms = new Date(`${depart}T12:00:00`).getTime() - new Date(`${arrivee}T12:00:00`).getTime();
  return Math.max(0, Math.round(ms / 86_400_000));
}

/** Première lettre en capitale (villes, pays : même règle que useHotelCatalog). */
export function capitaliser(v: string | null | undefined): string {
  const t = (v ?? "").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}

/** Drapeaux affichés sur les cartes hôtels (app/hotels/page.tsx FLAGS). */
export const DRAPEAUX: Record<string, string> = {
  "Côte d'Ivoire": "🇨🇮", "Sénégal": "🇸🇳", "Mali": "🇲🇱",
  "Burkina Faso": "🇧🇫", "Togo": "🇹🇬", "Bénin": "🇧🇯",
  "Ghana": "🇬🇭", "Cameroun": "🇨🇲", "Nigeria": "🇳🇬",
  "Guinée": "🇬🇳", "Niger": "🇳🇪", "Gabon": "🇬🇦",
};

/**
 * Nom affiché d'un voyageur — règle du web (AGENTS.md, formatClientAuthorName) :
 * nom complet, Title Case, espace entre les mots, 2 mots maximum, jamais de @.
 */
export function nomVoyageur(...parties: (string | null | undefined)[]): string {
  const mots = parties
    .flatMap((p) => String(p ?? "").replace(/^@/, "").trim().split(/\s+/))
    .filter(Boolean);
  const uniques = mots.filter((m, i) => i === 0 || m.toLowerCase() !== mots[i - 1].toLowerCase());
  const deux = uniques.slice(0, 2).map((m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
  return deux.join(" ") || "Voyageur";
}

/** Date + N mois calendaires (comme addMonths de web/components/reservation/types.ts). */
export function ajouterMois(iso: string, mois: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setMonth(d.getMonth() + mois);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Heure « HH:MM » + N heures (heure de fin d'un passage). */
export function ajouterHeures(hhmm: string, heures: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = (((h + heures) % 24) + 24) % 24;
  return `${String(total).padStart(2, "0")}:${String(m || 0).padStart(2, "0")}`;
}
