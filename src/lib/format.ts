import { langueActive } from "@/lib/i18n";

/** 12 500 → « 12 500 » (séparateur français, comme toLocaleString("fr-FR") du web). */
export function nombre(n: number | null | undefined): string {
  const v = Math.round(Number(n) || 0);
  return v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function fcfa(n: number | null | undefined): string {
  return `${nombre(n)} FCFA`;
}

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MOIS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MOIS_LONGS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MOIS_LONGS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function lireDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "2026-12-24" → « 24 déc. 2026 » (en anglais : « 24 Dec 2026 »), selon la langue de l'appli. */
export function dateCourte(iso: string | null | undefined): string {
  const d = lireDate(iso);
  if (!d) return "";
  const mois = (langueActive() === "en" ? MOIS_EN : MOIS)[d.getMonth()];
  return `${d.getDate()} ${mois} ${d.getFullYear()}`;
}

/** « 24 déc. à 14:05 » (en anglais : « 24 Dec, 14:05 »). */
export function dateHeure(iso: string | null | undefined): string {
  const d = lireDate(iso);
  if (!d) return "";
  const p = (x: number) => String(x).padStart(2, "0");
  const heure = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return langueActive() === "en" ? `${d.getDate()} ${MOIS_EN[d.getMonth()]}, ${heure}` : `${d.getDate()} ${MOIS[d.getMonth()]} à ${heure}`;
}

/** « décembre 2026 » (en anglais : « December 2026 »). */
export function moisAnnee(iso: string | Date | null | undefined): string {
  const d = iso instanceof Date ? iso : lireDate(iso);
  if (!d) return "";
  return `${(langueActive() === "en" ? MOIS_LONGS_EN : MOIS_LONGS)[d.getMonth()]} ${d.getFullYear()}`;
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

const JOURS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
const JOURS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2026-12-24" → « Jeu » (en anglais : « Thu »). */
export function jourSemaine(iso: string | null | undefined): string {
  const d = lireDate(iso);
  if (!d) return "";
  return (langueActive() === "en" ? JOURS_EN : JOURS)[d.getDay()];
}
