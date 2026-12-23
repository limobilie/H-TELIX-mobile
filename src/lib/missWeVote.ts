import { useQuery } from "@tanstack/react-query";

/**
 * Vote en ligne Miss Wê intégré à l'appli OTELIX (miroir de web/lib/miss-we/vote.ts).
 * L'appli appelle directement l'API publique de misswe.ci (pas de CORS dans
 * une appli) : chaque téléphone garde sa propre adresse pour les limites
 * anti-robots du site. misswe.ci enregistre le vote « en attente » ; il ne
 * compte qu'après la vérification du comité (superadmin › Votes Miss Wê).
 */

export const SITE_MISSWE = "https://www.misswe.ci";
const API_MISSWE = `${SITE_MISSWE}/api/mobile`;

export type CandidateMiss = {
  id: string;
  nom: string;
  prenom: string;
  villeRepresentee: string;
  photoUrl: string | null;
  voix: number;
};
export type Formule = { montant: number; voix: number; libelle: string };
export type ReglagesVote = { numeros?: Partial<Record<string, string>>; beneficiaire?: string; consigne?: string };

const LIBELLES: Record<number, string> = { 500: "Soutien", 2000: "Pack 5 votes", 4500: "Pack 10 votes", 13000: "Pack 30 votes" };

export const OPERATEURS_VOTE = [
  { id: "orange", libelle: "Orange Money", couleur: "#FF7900" },
  { id: "mtn", libelle: "MTN MoMo", couleur: "#FFCC00" },
  { id: "moov", libelle: "Moov Money", couleur: "#3D9BE9" },
  { id: "wave", libelle: "Wave", couleur: "#1DC8FF" },
] as const;

export const normaliserNumero = (v: string) => String(v ?? "").replace(/[\s.-]/g, "").replace(/^(\+225|00225)/, "");
const numeroValide = (v: string) => /^\d{10}$/.test(normaliserNumero(v));
export const numeroLisible = (v: string) => normaliserNumero(v).replace(/(\d{2})(?=\d)/g, "$1 ");
export const normaliserReference = (v: string) => String(v ?? "").replace(/\s+/g, "").toUpperCase();
export const referenceValide = (v: string) => /^[A-Z0-9][A-Z0-9._-]{5,39}$/.test(normaliserReference(v));

/** Opérateurs ouverts : ceux pour lesquels le comité a saisi un numéro (aucun = vote fermé). */
export function operateursOuverts(numeros: ReglagesVote["numeros"]) {
  return OPERATEURS_VOTE.filter((o) => numeroValide(numeros?.[o.id] ?? "")).map((o) => ({ ...o, numero: normaliserNumero(numeros![o.id]!) }));
}

export const urlPhotoMiss = (url?: string | null) =>
  !url ? null : /^https?:\/\//.test(url) ? url : `${SITE_MISSWE}${url.startsWith("/") ? "" : "/"}${url}`;

async function appeler<T>(chemin: string, corps?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_MISSWE}/${chemin}`, {
      method: corps === undefined ? "GET" : "POST",
      headers: { Accept: "application/json", ...(corps === undefined ? {} : { "Content-Type": "application/json" }) },
      body: corps === undefined ? undefined : JSON.stringify(corps),
    });
  } catch {
    throw new Error("Connexion impossible. Vérifiez votre réseau.");
  }
  const d = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || d === null) throw new Error(d?.error || `Erreur ${res.status}`);
  return d;
}

/** Candidates actives, barème et numéros du comité. */
export function useVoteMissWe() {
  return useQuery({
    queryKey: ["miss-we", "vote"],
    staleTime: 60_000,
    queryFn: async () => {
      const [candidates, config, reglages] = await Promise.all([
        appeler<CandidateMiss[]>("candidates"),
        appeler<{ tarifs?: { montant: number; voix: number }[] }>("config"),
        appeler<ReglagesVote>("contenu/vote"),
      ]);
      const formules: Formule[] = (config.tarifs ?? []).map((t) => ({ ...t, libelle: LIBELLES[t.montant] ?? `Pack ${t.voix} votes` }));
      return { candidates: Array.isArray(candidates) ? candidates : [], formules, reglages: reglages ?? {} };
    },
  });
}

/** Enregistre le vote « en attente » (misswe.ci refait toutes les vérifications). */
export async function envoyerVoteMiss(p: { candidateId: string; telephone: string; montant: number; operateur: string; reference: string }) {
  const r = await appeler<{ success: boolean; error?: string }>("vote", p);
  if (!r.success) throw new Error(r.error || "Impossible d'enregistrer le vote.");
}
