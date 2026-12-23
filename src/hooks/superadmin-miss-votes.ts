import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";

/**
 * Votes Miss Wê dans le superadmin OTELIX. Les votes vivent dans la base du
 * site misswe.ci : l'appli passe par le relais OTELIX
 * /api/superadmin/miss-we/votes/* (réservé au superadmin), qui transmet le
 * jeton admin Miss Wê (12 h) à l'API de misswe.ci. Barème, gains des
 * partenaires et annulations restent appliqués par misswe.ci.
 */

const RELAIS = "/api/superadmin/miss-we/votes";
const CLE_JETON = "otelix.missweJetonAdmin";

export type StatutVote = "pending" | "success" | "failed";

export const STATUTS_VOTE: Record<StatutVote, { libelle: string; couleur: string }> = {
  pending: { libelle: "En attente", couleur: "#F59E0B" },
  success: { libelle: "Confirmé", couleur: "#10B981" },
  failed: { libelle: "Refusé", couleur: "#EF4444" },
};

export const OPERATEURS_VOTE: Record<string, string> = { orange: "Orange Money", mtn: "MTN MoMo", moov: "Moov Money", wave: "Wave" };

export type VoteMiss = {
  id: string;
  telephone: string;
  montant: number;
  nombreVotes: number;
  transactionId: string;
  statut: StatutVote;
  createdAt: string;
  operateur: string | null;
  referenceOperateur: string | null;
  candidate: { nom: string; prenom: string; photoUrl: string | null };
};

export type StatsMiss = {
  stats: {
    total: number;
    confirmed: number;
    pending: number;
    failed: number;
    revenus: number;
    todayVotes: number;
    last7Days: { date: string; count: number }[];
    montants: { montant: number; count: number }[];
  };
  classement: { id: string; nom: string; prenom: string; photoUrl: string | null; revenus: number; _count: { votes: number } }[];
};

type JetonStocke = { jeton: string; expireLe: string; email: string };

/** Erreur « jeton Miss Wê expiré » renvoyée par le relais (distincte d'une session OTELIX perdue). */
export const sessionMissPerdue = (e: unknown) =>
  e instanceof ApiError && e.status === 401 && Boolean((e.body as { missweSession?: boolean } | null)?.missweSession);

/** Jeton admin Miss Wê gardé sur le téléphone jusqu'à son expiration (12 h). */
export function useJetonMissWe() {
  const [etat, setEtat] = useState<{ pret: boolean; valeur: JetonStocke | null }>({ pret: false, valeur: null });

  useEffect(() => {
    AsyncStorage.getItem(CLE_JETON)
      .then((brut) => {
        const v = brut ? (JSON.parse(brut) as JetonStocke) : null;
        const valide = v && Date.parse(v.expireLe) > Date.now() + 60_000 ? v : null;
        if (!valide && brut) AsyncStorage.removeItem(CLE_JETON).catch(() => {});
        setEtat({ pret: true, valeur: valide });
      })
      .catch(() => setEtat({ pret: true, valeur: null }));
  }, []);

  const connecter = useCallback(async (email: string, password: string) => {
    const r = await api<{ jeton?: string; expireLe?: string; email?: string; error?: string }>(`${RELAIS}/connexion`, {
      method: "POST",
      body: { email: email.trim(), password },
    });
    if (!r.jeton || !r.expireLe) throw new Error(r.error || "Connexion impossible.");
    const v: JetonStocke = { jeton: r.jeton, expireLe: r.expireLe, email: r.email ?? email.trim() };
    await AsyncStorage.setItem(CLE_JETON, JSON.stringify(v));
    setEtat({ pret: true, valeur: v });
  }, []);

  const deconnecter = useCallback(async () => {
    await AsyncStorage.removeItem(CLE_JETON).catch(() => {});
    setEtat({ pret: true, valeur: null });
  }, []);

  return { pret: etat.pret, jeton: etat.valeur?.jeton ?? null, email: etat.valeur?.email ?? null, connecter, deconnecter };
}

const entete = (jeton: string | null) => ({ "X-MissWe-Jeton": jeton ?? "" });

export function useVotesMiss(jeton: string | null, filtre: { statut: StatutVote | ""; page: number; q: string }) {
  return useQuery({
    queryKey: ["superadmin", "miss-votes", "liste", filtre, Boolean(jeton)],
    enabled: Boolean(jeton),
    retry: false,
    queryFn: () => {
      const p = new URLSearchParams({ page: String(filtre.page) });
      if (filtre.statut) p.set("statut", filtre.statut);
      if (filtre.q.trim()) p.set("q", filtre.q.trim());
      return api<{ votes: VoteMiss[]; total: number; pages: number }>(`${RELAIS}/admin/votes?${p}`, { headers: entete(jeton) });
    },
  });
}

export function useStatsMiss(jeton: string | null) {
  return useQuery({
    queryKey: ["superadmin", "miss-votes", "stats", Boolean(jeton)],
    enabled: Boolean(jeton),
    retry: false,
    queryFn: () => api<StatsMiss>(`${RELAIS}/admin/statistiques`, { headers: entete(jeton) }),
  });
}

/** Confirmer / refuser / remettre en attente (misswe.ci met à jour les gains des partenaires). */
export function useChangerStatutVote(jeton: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { id: string; statut: StatutVote }) => {
      const r = await api<{ success: boolean; error?: string }>(`${RELAIS}/admin/votes/${encodeURIComponent(p.id)}/statut`, {
        method: "POST",
        body: { statut: p.statut },
        headers: entete(jeton),
      });
      if (!r.success) throw new Error(r.error || "Mise à jour impossible.");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["superadmin", "miss-votes"] }),
  });
}

/** Export CSV (même fichier que le bouton « Exporter » du site Miss Wê), partagé depuis le téléphone. */
export async function exporterVotesMiss(jeton: string | null): Promise<void> {
  const { csv } = await api<{ csv: string }>(`${RELAIS}/admin/votes-export`, { headers: entete(jeton) });
  const fichier = new File(Paths.cache, `votes-miss-we-${new Date().toISOString().slice(0, 10)}.csv`);
  if (fichier.exists) fichier.delete();
  fichier.create();
  fichier.write(`\uFEFF${csv}`);
  await Sharing.shareAsync(fichier.uri, { mimeType: "text/csv", dialogTitle: "Exporter les votes", UTI: "public.comma-separated-values-text" });
}
