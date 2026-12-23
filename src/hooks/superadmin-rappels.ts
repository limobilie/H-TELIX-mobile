import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

/**
 * Message de rappel (superadmin) : comptes inactifs par rôle, message
 * automatique par rôle, envoi groupé WhatsApp Business. Même API que le web
 * (/api/superadmin/rappels/*) : la liste des destinataires est toujours
 * recalculée côté serveur.
 */

const API = "/api/superadmin/rappels";

export type UtilisateurInactif = {
  id: string;
  nom: string;
  prenom: string;
  role: string;
  telephone: string | null;
  numero: string | null;
  inscrit_le: string;
  derniere_activite: string | null;
  dernier_rappel: string | null;
};

export type ModeleRappel = {
  role: string;
  message: string;
  template_nom: string | null;
  template_langue: string;
  enregistre: boolean;
};

export type DonneesRappels = {
  utilisateurs: UtilisateurInactif[];
  roles: { role: string; libelle: string; total: number; joignables: number }[];
  modeles: ModeleRappel[];
  whatsapp: { configure: boolean };
  migrationManquante: boolean;
  lien: string;
  indicatif: string;
};

export type FiltresRappel = { du: string; au: string; jours: number };

export const VARIABLES_RAPPEL = [
  { cle: "prenom", description: "Prénom" },
  { cle: "nom", description: "Nom complet" },
  { cle: "jours", description: "Jours depuis l'inscription" },
  { cle: "lien", description: "Lien vers OTELIX" },
];

export const DELAI_RAPPEL_MS = 24 * 3_600_000;
export const relanceRecente = (u: UtilisateurInactif) =>
  !!u.dernier_rappel && Date.now() - new Date(u.dernier_rappel).getTime() < DELAI_RAPPEL_MS;
export const nomComplet = (u: UtilisateurInactif) => [u.prenom, u.nom].filter(Boolean).join(" ").trim() || "—";

export function variablesDuMessage(message: string): string[] {
  const vues: string[] = [];
  for (const m of message.matchAll(/\{(\w+)\}/g)) if (!vues.includes(m[1])) vues.push(m[1]);
  return vues;
}

export function remplirMessage(message: string, valeurs: Record<string, string>): string {
  return message.replace(/\{(\w+)\}/g, (tout, cle: string) => (cle in valeurs ? valeurs[cle] : tout));
}

/** Valeurs des variables pour un destinataire (même calcul que le serveur). */
export function valeursPour(u: UtilisateurInactif | undefined, lien: string): Record<string, string> {
  if (!u) return { lien };
  const jours = Math.max(0, Math.floor((Date.now() - new Date(u.inscrit_le).getTime()) / 86_400_000));
  return { prenom: u.prenom || nomComplet(u), nom: nomComplet(u), jours: String(jours), lien };
}

const requete = (f: FiltresRappel) => new URLSearchParams({ du: f.du, au: f.au, jours: String(f.jours) }).toString();

export function useRappels(f: FiltresRappel) {
  return useQuery({
    queryKey: ["superadmin", "rappels", f],
    queryFn: () => api<DonneesRappels>(`${API}?${requete(f)}`),
  });
}

export function useEnregistrerModele() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (m: { role: string; message: string; template_nom: string; template_langue: string }) =>
      api<{ success: boolean }>(`${API}/modeles`, { method: "PUT", body: m }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["superadmin", "rappels"] }),
  });
}

type ReponseEnvoi = { envoyes: number; echecs: number; erreurs: string[]; traites: string[]; restants: number };

/** Envoi groupé par lots (l'API traite 40 messages par appel). */
export async function envoyerRappelsGroupes(
  role: string,
  f: FiltresRappel,
  ids: string[],
  onProgres: (etat: { envoyes: number; echecs: number; erreurs: string[] }) => void,
) {
  const etat = { envoyes: 0, echecs: 0, erreurs: [] as string[] };
  const traites: string[] = [];
  for (let tour = 0; tour < 200; tour++) {
    const d = await api<ReponseEnvoi>(`${API}/envoyer`, {
      method: "POST",
      body: { role, du: f.du, au: f.au, jours: f.jours, mode: "api", ids, exclure: traites },
    });
    etat.envoyes += d.envoyes;
    etat.echecs += d.echecs;
    for (const e of d.erreurs) if (!etat.erreurs.includes(e)) etat.erreurs.push(e);
    traites.push(...d.traites);
    onProgres({ ...etat });
    if (!d.restants || !d.traites.length) break;
  }
  return etat;
}

/** Mode manuel (conversation wa.me ouverte par l'admin) : enregistre le rappel. */
export function noterRappelManuel(role: string, f: FiltresRappel, id: string) {
  return api(`${API}/envoyer`, { method: "POST", body: { role, du: f.du, au: f.au, jours: f.jours, mode: "manuel", ids: [id] } });
}
