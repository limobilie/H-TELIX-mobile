import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/AuthProvider";

/**
 * Espace commercial natif (web/app/commercial/dashboard et parametres) et
 * support OTELIX (tickets), avec les mêmes routes /api que le site.
 */

export type ProfilCommercial = {
  nom: string;
  prenom: string;
  code_commercial: string;
  pays: string;
  telephone: string;
  email: string | null;
  operateur_paiement: string | null;
};
export type Parrainage = { hotel_id: string; created_at: string; hotels: { nom: string; pays: string; ville: string; statut: string } | null };
export type Commission = { hotel_id: string; mois: string; montant_fcfa: number; created_at: string; type: "direct" | "reseau"; source_commercial_id: string | null };
export type Filleul = { id: string; nom: string; prenom: string; code_commercial: string; created_at: string; nb_hotels: number };

export const OPERATEURS = [
  { value: "wave", label: "Wave", couleur: "#1DC8E6" },
  { value: "orange", label: "Orange Money", couleur: "#FF7900" },
  { value: "moov", label: "Moov Money", couleur: "#005BAA" },
];

export function useTableauCommercial() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["commercial", "dashboard", userId],
    enabled: Boolean(userId),
    queryFn: () =>
      api<{ profile: ProfilCommercial | null; parrainages: Parrainage[]; commissions: Commission[]; filleuls: Filleul[] }>("/api/commercial/dashboard"),
  });
}

/** Actions des paramètres : chacune passe par la route du site (contrôle du PIN côté serveur). */
export function useActionsCommercial() {
  const queryClient = useQueryClient();
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["commercial"] });
  const options = { onSettled: rafraichir };
  return {
    operateur: useMutation({ mutationFn: (operateur: string) => api("/api/commercial/operateur-paiement", { method: "POST", body: { operateur } }), ...options }),
    telephone: useMutation({
      mutationFn: (p: { nouveauTelephone: string; pin: string }) => api("/api/commercial/modifier-telephone", { method: "POST", body: p }),
      ...options,
    }),
    email: useMutation({ mutationFn: (p: { email: string; pin?: string }) => api("/api/commercial/ajouter-email", { method: "POST", body: p }), ...options }),
    pin: useMutation({ mutationFn: (p: { ancienPin: string; nouveauPin: string }) => api("/api/commercial/modifier-pin", { method: "POST", body: p }), ...options }),
  };
}

/* ───────────── Verrou PIN (UnlockScreen du web) ───────────── */

// Déverrouillé après la connexion par PIN ; reverrouillé dès que l'appli
// passe en arrière-plan, pour qu'un tiers ne consulte pas les commissions
// d'un téléphone laissé sans surveillance.
let deverrouille = false;
const abonnes = new Set<(v: boolean) => void>();
function definir(v: boolean) {
  deverrouille = v;
  abonnes.forEach((f) => f(v));
}
AppState.addEventListener("change", (etat) => {
  if (etat === "background") definir(false);
});

export const deverrouillerCommercial = () => definir(true);

export function useVerrouCommercial(): boolean {
  const [ouvert, setOuvert] = useState(deverrouille);
  useEffect(() => {
    abonnes.add(setOuvert);
    return () => { abonnes.delete(setOuvert); };
  }, []);
  return !ouvert;
}

/* ───────────── Montants (lib/currency.ts du web) ───────────── */

// Pays de la zone FCFA : le montant s'affiche tel quel.
const ZONE_FCFA = new Set(["Côte d'Ivoire", "Sénégal", "Mali", "Burkina Faso", "Togo", "Bénin", "Niger", "Cameroun", "Gabon"]);
// Taux d'affichage indicatifs, identiques au site (le montant dû reste en FCFA).
const DEVISES: Record<string, { code: string; taux: number }> = {
  Ghana: { code: "GHS", taux: 0.0087 },
  Nigeria: { code: "NGN", taux: 0.9 },
  Guinée: { code: "GNF", taux: 14.3 },
};

export function montantLocal(fcfa: number, pays: string | null | undefined): string {
  if (!pays || ZONE_FCFA.has(pays) || !DEVISES[pays]) return `${fcfa.toLocaleString("fr-FR")} FCFA`;
  const d = DEVISES[pays];
  return `${Math.round(fcfa * d.taux).toLocaleString("fr-FR")} ${d.code}`;
}

/** Premier jour du mois courant (moisCourant du web). */
export function moisCourant(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

/* ───────────── Support OTELIX ───────────── */

export type StatutTicketSupport = "ouvert" | "en_cours" | "resolu" | "ferme";
export type TicketSupport = { id: string; sujet: string; statut: StatutTicketSupport; dernierMessage: string | null; nonLu: boolean };
export type MessageSupport = { id: string; auteur_role: "superadmin" | "auteur" | "responsable_commercial"; message: string; created_at: string };

export const STATUTS_SUPPORT: Record<StatutTicketSupport, { libelle: string; couleur: string }> = {
  ouvert: { libelle: "Ouvert", couleur: "#3B6FD9" },
  en_cours: { libelle: "En cours", couleur: "#fcd34d" },
  resolu: { libelle: "Résolu", couleur: "#10B981" },
  ferme: { libelle: "Fermé", couleur: "rgba(255,255,255,0.50)" },
};

export const CATEGORIES_SUPPORT = [
  { value: "facturation", label: "Facturation" },
  { value: "technique", label: "Technique" },
  { value: "litige", label: "Litige" },
  { value: "autre", label: "Autre" },
];

export function useTicketsSupport() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["support", "tickets", userId],
    enabled: Boolean(userId),
    queryFn: async () => (await api<{ tickets: TicketSupport[] }>("/api/support/tickets")).tickets ?? [],
  });
}

export function useTicketSupport(id: string | undefined) {
  return useQuery({
    queryKey: ["support", "ticket", id],
    enabled: Boolean(id),
    // Ouvrir le ticket le marque lu côté serveur (comme sur le site).
    queryFn: () =>
      api<{ ticket: { id: string; sujet: string; categorie: string; statut: StatutTicketSupport; created_at: string }; messages: MessageSupport[] }>(
        `/api/support/tickets/${encodeURIComponent(id!)}`,
      ),
    refetchInterval: 20_000,
  });
}

export function useActionsSupport() {
  const queryClient = useQueryClient();
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["support"] });
  return {
    creer: useMutation({
      mutationFn: (p: { sujet: string; categorie: string; message: string }) =>
        api<{ ticket: { id: string } }>("/api/support/tickets", { method: "POST", body: p }),
      onSettled: rafraichir,
    }),
    repondre: useMutation({
      mutationFn: ({ id, message }: { id: string; message: string }) =>
        api(`/api/support/tickets/${encodeURIComponent(id)}/messages`, { method: "POST", body: { message } }),
      onSettled: rafraichir,
    }),
  };
}

/* ───────────── Support — vue équipe (superadmin, responsable commercial) ───────────── */

export type TicketSupportStaff = TicketSupport & {
  auteur_type: "hotel" | "commercial";
  categorie: string;
  auteurNom: string | null;
  updated_at: string;
};

/** GET /api/support/tickets vu par l'équipe : tous les tickets, avec leur auteur. */
export function useTicketsSupportStaff() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["support", "tickets-equipe", userId],
    enabled: Boolean(userId),
    queryFn: async () => (await api<{ tickets?: TicketSupportStaff[] }>("/api/support/tickets")).tickets ?? [],
  });
}

/** PATCH /api/support/tickets/[id] { statut } — réservé à l'équipe. */
export function changerStatutTicket(id: string, statut: StatutTicketSupport) {
  return api<unknown>(`/api/support/tickets/${encodeURIComponent(id)}`, { method: "PATCH", body: { statut } });
}
