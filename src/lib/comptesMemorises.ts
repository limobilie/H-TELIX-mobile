import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_URL, SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";
import { supabase } from "./supabase";

/**
 * « Changer de compte » — port de web/lib/auth/comptes-memorises.ts.
 * Une même personne peut avoir plusieurs comptes (voyageur, hôtel,
 * partenaire, comptable…), chacun avec sa propre adresse e-mail. Les
 * sessions des comptes déjà connectés sur cet appareil sont gardées ici pour
 * passer de l'un à l'autre sans retaper le mot de passe.
 *
 * Sécurité (mêmes règles que le site) :
 * - seules les sessions Supabase (jetons) sont gardées, sur cet appareil
 *   uniquement, au même endroit que la session active ; jamais de mot de passe ;
 * - les jetons du compte actif sont relus juste avant chaque changement
 *   (ils tournent à chaque rafraîchissement : un jeton périmé n'est jamais réutilisé) ;
 * - « Se déconnecter » révoque la session du compte actif et le retire de la liste.
 */

const CLE = "otelix_comptes_memorises";
const MAX_COMPTES = 5;

export type StatutVoyageur = "miss_we" | "createur" | null;

type CompteMemorise = {
  userId: string;
  email: string;
  nom: string;
  role: string;
  statutVoyageur?: StatutVoyageur;
  accessToken: string;
  refreshToken: string;
  memoriseLe: string;
};

/** Compte affiché dans la liste (sans les jetons). */
export type CompteAffiche = Omit<CompteMemorise, "accessToken" | "refreshToken">;

async function lireBrut(): Promise<CompteMemorise[]> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(CLE)) || "[]");
    return Array.isArray(v) ? v.filter((c) => c && c.userId && c.refreshToken) : [];
  } catch {
    return [];
  }
}

async function ecrire(comptes: CompteMemorise[]) {
  try {
    await AsyncStorage.setItem(CLE, JSON.stringify(comptes.slice(0, MAX_COMPTES)));
  } catch {
    /* stockage indisponible : pas de mémorisation */
  }
}

export async function listerComptes(): Promise<CompteAffiche[]> {
  return (await lireBrut()).map(({ accessToken, refreshToken, ...c }) => c);
}

export async function retirerCompte(userId: string) {
  await ecrire((await lireBrut()).filter((c) => c.userId !== userId));
}

/** Libellé du type de compte, d'après le rôle (et le statut d'un voyageur). */
export function libelleRole(role: string, statutVoyageur?: StatutVoyageur): string {
  if (role === "") return "Session expirée";
  if (role === "client" || !role) {
    if (statutVoyageur === "miss_we") return "Miss Wê";
    if (statutVoyageur === "createur") return "Créateur";
  }
  switch (role) {
    case "superadmin":
    case "super_admin": return "Super Admin";
    case "hotel_admin": return "Hôtel";
    case "hotel_staff": return "Personnel d'hôtel";
    case "partenaire": return "Partenaire";
    case "comptable": return "Comptable";
    case "responsable_commercial": return "Responsable commercial";
    case "commercial": return "Commercial";
    default: return "Voyageur";
  }
}

type InfosRole = { userId?: string; role?: string; statutVoyageur?: StatutVoyageur; prenom?: string | null; nom?: string | null };

/** Rôle d'un compte lu avec SON jeton ; null si la réponse ne le concerne pas. */
async function roleAvecJeton(userId: string, accessToken: string): Promise<InfosRole | null> {
  try {
    const r = await fetch(`${API_URL}/api/auth/role`, { headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` } });
    const j: InfosRole | null = r.ok ? await r.json() : null;
    return j?.role && j.userId === userId ? j : null;
  } catch {
    return null;
  }
}

/**
 * Mémorise la session du compte actif (jetons à jour) et renvoie son id.
 * À appeler avant tout changement de compte et à l'ouverture de la liste.
 */
export async function memoriserCompteActif(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const s = data?.session;
  if (!s?.user) return null;
  const infos = await roleAvecJeton(s.user.id, s.access_token);
  const meta = (s.user.user_metadata || {}) as { full_name?: string; prenom?: string; nom?: string };
  const nom = [infos?.prenom, infos?.nom].filter(Boolean).join(" ");
  const compte: CompteMemorise = {
    userId: s.user.id,
    email: s.user.email || "",
    nom: nom || meta.full_name || [meta.prenom, meta.nom].filter(Boolean).join(" ") || s.user.email || "",
    role: infos?.role || "client",
    statutVoyageur: infos?.statutVoyageur ?? null,
    accessToken: s.access_token,
    refreshToken: s.refresh_token,
    memoriseLe: new Date().toISOString(),
  };
  await ecrire([compte, ...(await lireBrut()).filter((c) => c.userId !== compte.userId)]);
  return compte.userId;
}

/** Nouveaux jetons pour un compte mémorisé, sans toucher à la session ouverte. null si la session a été fermée. */
async function renouvelerJetons(c: CompteMemorise): Promise<{ accessToken: string; refreshToken: string } | null> {
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: c.refreshToken }),
    });
    const j = r.ok ? await r.json() : null;
    if (!j?.access_token || !j?.refresh_token || j.user?.id !== c.userId) return null;
    return { accessToken: j.access_token, refreshToken: j.refresh_token };
  } catch {
    return null;
  }
}

/**
 * Relit le rôle réel et le nom de chaque compte mémorisé. Chaque compte est
 * interrogé avec son propre jeton, renouvelé s'il a expiré. Session fermée :
 * nom et rôle effacés (la liste affiche l'e-mail et « Session expirée »).
 * Les jetons du compte ouvert (actifId) ne sont jamais renouvelés ici.
 */
export async function actualiserRolesComptes(actifId?: string | null): Promise<void> {
  const comptes = await lireBrut();
  const maj = await Promise.all(
    comptes.map(async (c): Promise<Partial<CompteMemorise> & { userId: string }> => {
      let infos = await roleAvecJeton(c.userId, c.accessToken);
      let jetons: { accessToken: string; refreshToken: string } | null = null;
      if (!infos && c.userId === actifId) return { userId: c.userId };
      if (!infos) {
        jetons = await renouvelerJetons(c);
        if (jetons) infos = await roleAvecJeton(c.userId, jetons.accessToken);
      }
      if (!infos) return { userId: c.userId, role: "", statutVoyageur: null, nom: "" };
      const nom = [infos.prenom, infos.nom].filter(Boolean).join(" ");
      return { userId: c.userId, role: infos.role, statutVoyageur: infos.statutVoyageur ?? null, ...(nom ? { nom } : {}), ...(jetons ?? {}) };
    }),
  );
  const actuels = await lireBrut();
  await ecrire(actuels.map((c) => {
    const m = maj.find((x) => x.userId === c.userId);
    return m ? { ...c, ...m } : c;
  }));
}

/**
 * Ouvre la session d'un compte mémorisé. Renvoie false si elle a expiré ou a
 * été révoquée (le compte est alors retiré : il faudra s'y reconnecter).
 */
export async function ouvrirCompteMemorise(userId: string): Promise<boolean> {
  await memoriserCompteActif();
  const cible = (await lireBrut()).find((c) => c.userId === userId);
  if (!cible) return false;
  const { data, error } = await supabase.auth.setSession({ access_token: cible.accessToken, refresh_token: cible.refreshToken });
  if (error || !data?.session || data.session.user.id !== userId) {
    await retirerCompte(userId);
    return false;
  }
  await memoriserCompteActif(); // jetons rafraîchis du compte ouvert
  return true;
}
