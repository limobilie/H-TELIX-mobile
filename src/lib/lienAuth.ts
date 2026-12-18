import { supabase } from "@/lib/supabase";

/** Paramètres d'un lien d'e-mail Supabase (fragment #… ou requête ?…, remis à plat par +native-intent). */
export type ParamsLienAuth = {
  access_token?: string;
  refresh_token?: string;
  token_hash?: string;
  type?: string;
  error_description?: string;
};

/**
 * Ouvre la session à partir d'un lien reçu par e-mail, comme
 * web/app/auth/reset-password et web/app/auth/verification-email :
 * jetons dans le fragment, ou token_hash + type à vérifier. Renvoie vrai
 * si une session est ouverte (ou l'était déjà).
 */
export async function ouvrirSessionDepuisLien(p: ParamsLienAuth, types: string[]): Promise<boolean> {
  if (p.error_description) return false;
  if (p.access_token && p.refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token: p.access_token, refresh_token: p.refresh_token });
    return !error;
  }
  if (p.token_hash && p.type && types.includes(p.type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: p.token_hash, type: p.type as "recovery" | "invite" | "email" | "signup" });
    return !error;
  }
  const { data } = await supabase.auth.getUser();
  return Boolean(data.user);
}
