import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_URL } from "./config";

/**
 * Traduction FR → EN de l'appli — même principe que le web
 * (lib/i18n/useT.ts + dynamic-translate.ts) : le texte français sert de clé ;
 * un texte inconnu est traduit par POST /api/translate-ui (Google Translate
 * côté serveur, cache Supabase ui_translations partagé avec le site), par
 * lots, puis gardé sur l'appareil. En attendant, le français s'affiche.
 */

export type Lang = "fr" | "en";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "fr", label: "Français" },
  { id: "en", label: "English" },
];

const CLE_LANGUE = "otelix.langue";
const CLE_CACHE = "otelix.traductions.en";
const DELAI_LOT_MS = 80;
const TAILLE_LOT = 50; // limite de /api/translate-ui
const LONGUEUR_MAX = 500;

const cache = new Map<string, string>();
const enAttente = new Set<string>();
const echecs = new Set<string>();
const abonnes = new Set<() => void>();
let minuterie: ReturnType<typeof setTimeout> | null = null;
let ecritureMinuterie: ReturnType<typeof setTimeout> | null = null;
let charge: Promise<void> | null = null;

// Langue active, pour le code hors composants (fenêtres d'alerte, dates) ;
// tenue à jour par LangProvider.
let active: Lang = "fr";
export function definirLangueActive(lang: Lang): void {
  active = lang;
}
export function langueActive(): Lang {
  return active;
}

/** Langue enregistrée, sinon celle du téléphone (anglais), sinon français. */
export async function lireLangue(): Promise<Lang> {
  const v = await AsyncStorage.getItem(CLE_LANGUE).catch(() => null);
  if (v === "fr" || v === "en") return v;
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale ?? "";
    return locale.toLowerCase().startsWith("en") ? "en" : "fr";
  } catch {
    return "fr";
  }
}

export async function enregistrerLangue(lang: Lang): Promise<void> {
  await AsyncStorage.setItem(CLE_LANGUE, lang).catch(() => {});
}

/** Relit les traductions déjà obtenues sur cet appareil (une seule fois). */
export function chargerCache(): Promise<void> {
  if (!charge) {
    charge = AsyncStorage.getItem(CLE_CACHE)
      .then((brut) => {
        if (!brut) return;
        const objet = JSON.parse(brut) as Record<string, string>;
        for (const [fr, en] of Object.entries(objet)) cache.set(fr, en);
      })
      .catch(() => {});
  }
  return charge;
}

function persister() {
  if (ecritureMinuterie) return;
  ecritureMinuterie = setTimeout(() => {
    ecritureMinuterie = null;
    AsyncStorage.setItem(CLE_CACHE, JSON.stringify(Object.fromEntries(cache))).catch(() => {});
  }, 1000);
}

/** Prévenu quand de nouvelles traductions arrivent (nouveau rendu). */
export function surTraductions(cb: () => void): () => void {
  abonnes.add(cb);
  return () => abonnes.delete(cb);
}

async function envoyerLot() {
  minuterie = null;
  const lot = Array.from(enAttente).slice(0, TAILLE_LOT);
  lot.forEach((t) => enAttente.delete(t));
  if (enAttente.size) minuterie = setTimeout(envoyerLot, DELAI_LOT_MS);
  if (!lot.length) return;
  try {
    // Route publique : pas besoin du jeton de session.
    const res = await fetch(`${API_URL}/api/translate-ui`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ texts: lot }),
    });
    if (!res.ok) {
      lot.forEach((t) => echecs.add(t));
      return;
    }
    const json = (await res.json()) as { translations?: Record<string, string> };
    for (const [fr, en] of Object.entries(json.translations ?? {})) if (en) cache.set(fr, en);
    persister();
    abonnes.forEach((cb) => cb());
  } catch {
    // Réseau absent : le français reste affiché, nouvel essai à la prochaine ouverture.
    lot.forEach((t) => echecs.add(t));
  }
}

/** Traduction connue, sinon mise en file et undefined (afficher le français). */
function traductionDynamique(texte: string): string | undefined {
  const connue = cache.get(texte);
  if (connue !== undefined) return connue;
  if (!echecs.has(texte) && texte.length <= LONGUEUR_MAX) {
    enAttente.add(texte);
    if (!minuterie) minuterie = setTimeout(envoyerLot, DELAI_LOT_MS);
  }
  return undefined;
}

type Vars = Record<string, string | number>;

function remplacer(texte: string, vars?: Vars): string {
  if (!vars) return texte;
  return texte.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

/** Un texte vaut d'être traduit : des lettres, pas seulement un nombre ou un nom propre court. */
function traduisible(texte: string): boolean {
  return /[A-Za-zÀ-ÿ]{2,}/.test(texte);
}

/**
 * T("Bonjour {nom}", { nom }) : les variables sont remplacées APRÈS la
 * traduction, pour qu'une même phrase n'ait qu'une seule entrée de cache.
 */
export function traduire(lang: Lang, texte: string, vars?: Vars): string {
  if (lang === "fr" || !texte || !traduisible(texte)) return remplacer(texte, vars);
  return remplacer(traductionDynamique(texte) ?? texte, vars);
}

/**
 * Pour les composants communs (Button, ScreenHeader…) qui reçoivent un texte
 * déjà composé : on ne traduit pas automatiquement un texte contenant des
 * chiffres (« Gratter (2 disponibles) »), pour ne pas créer une entrée de
 * cache par valeur. Ces textes passent par T() avec des variables.
 */
export function traduireAuto(lang: Lang, texte: string | undefined | null): string {
  if (!texte) return texte ?? "";
  if (lang === "fr" || /\d/.test(texte)) return texte;
  return traduire(lang, texte);
}
