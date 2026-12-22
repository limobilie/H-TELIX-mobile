/**
 * Configuration lue dans .env.local (voir .env.example).
 * Les variables EXPO_PUBLIC_* sont intégrées au bundle : n'y mettre que des
 * valeurs publiques (la clé anon Supabase l'est, comme sur le web).
 */
function requis(nom: string, valeur: string | undefined): string {
  if (!valeur) throw new Error(`Variable d'environnement manquante : ${nom} (voir .env.example)`);
  return valeur;
}

/** Site web OTELIX : toutes les routes /api/* y sont appelées. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || "https://otelix.ci").replace(/\/$/, "");

export const SUPABASE_URL = requis("EXPO_PUBLIC_SUPABASE_URL", process.env.EXPO_PUBLIC_SUPABASE_URL);
export const SUPABASE_ANON_KEY = requis("EXPO_PUBLIC_SUPABASE_ANON_KEY", process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

/** Boutique Storiz (onglet Storiz du web, cahier OTELIX 001 §A.5). */
export const STORIZ_URL = "https://www.storiz.ci";

/** Retour du paiement Jèko vers l'appli (voir web/app/api/jeko/retour-app). */
export const PAIEMENT_RETOUR_URL = "otelix://paiement";

/**
 * Adresse complète d'une image : le web enregistre parfois un chemin du site
 * (« /images/… »), que le navigateur complète seul mais pas l'appli.
 */
export function urlMedia(u: string | null | undefined): string | null {
  if (!u) return null;
  if (u.startsWith("//")) return `https:${u}`;
  return u.startsWith("/") ? `${API_URL}${u}` : u;
}
