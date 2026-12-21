import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/AuthProvider";
import type { Commission, StatsCommissions } from "@/hooks/pro-etablissement";

/**
 * Espace superadmin natif : mêmes routes que les pages web/app/superadmin/*
 * (/api/superadmin/*), appelées avec le jeton de l'appli. Les droits et la
 * double authentification restent vérifiés par le serveur (requireSuperAdmin,
 * requireFinanceAccess dans web/lib/api/security.ts).
 */

export type HotelSA = {
  id: string;
  nom: string;
  email: string | null;
  pays: string;
  ville: string;
  statut: string;
  plan: string;
  nb_chambres: number;
  created_at: string;
  statut_abonnement?: string | null;
  date_expiration?: string | null;
};
export type ProfilSA = { id: string; nom: string; prenom: string; role: string; hotel_id: string | null; created_at: string };
export type AbonnementSA = {
  id: string;
  hotel_id: string;
  plan: string;
  statut: string;
  montant?: number | null;
  moyen_paiement?: string | null;
  created_at: string;
  expires_at?: string | null;
};
export type ChambreSA = { hotel_id: string; statut: string; created_at: string };
export type ReservationSA = {
  hotel_id: string;
  montant_total: number;
  created_at: string;
  statut: string;
  date_arrivee: string;
  date_depart: string;
  statut_paiement?: string;
  montant_hotel?: number | null;
  reverse_a_hotel?: boolean;
};

export type AnalytiquesSA = {
  hotels: HotelSA[];
  profiles: ProfilSA[];
  abonnements: AbonnementSA[];
  chambres: ChambreSA[];
  reservations: ReservationSA[];
  visites: { total: number; parPays: { pays: string; total: number }[]; parJour: { jour: string; total: number }[] };
  affiliation: { nbCommerciaux: number; hotelsParraines: number; commissionsCeMoisFcfa: number; commissionsParMois?: { mois: string; total: number }[] };
  videoViews: { total: number; items: { created_at: string }[] };
  clients: { total: number; parMois: { mois: string; total: number }[]; parTier: { tier: string; total: number }[]; parPays: { pays: string; total: number }[] };
  plansConfig: { id: string; prix_mensuel: number }[];
};

/** État de double authentification renvoyé par le serveur (403 { mfa }). */
export type EtatMfa = "challenge" | "enrolement";

export function mfaRequis(e: unknown): EtatMfa | null {
  if (!(e instanceof ApiError) || e.status !== 403) return null;
  const m = (e.body as { mfa?: unknown } | null)?.mfa;
  return m === "challenge" || m === "enrolement" ? m : null;
}

/** GET /api/superadmin/analytiques — données du tableau de bord (comme la page web). */
export function useAnalytiquesSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "analytiques", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && !(e instanceof ApiError && e.status === 403) && n < 2,
    queryFn: async () => {
      const d = await api<Partial<AnalytiquesSA> | null>("/api/superadmin/analytiques");
      return {
        hotels: Array.isArray(d?.hotels) ? d.hotels : [],
        profiles: Array.isArray(d?.profiles) ? d.profiles : [],
        abonnements: Array.isArray(d?.abonnements) ? d.abonnements : [],
        chambres: Array.isArray(d?.chambres) ? d.chambres : [],
        reservations: Array.isArray(d?.reservations) ? d.reservations : [],
        visites: d?.visites ?? { total: 0, parPays: [], parJour: [] },
        affiliation: d?.affiliation ?? { nbCommerciaux: 0, hotelsParraines: 0, commissionsCeMoisFcfa: 0 },
        videoViews: d?.videoViews ?? { total: 0, items: [] },
        clients: d?.clients ?? { total: 0, parMois: [], parTier: [], parPays: [] },
        plansConfig: Array.isArray(d?.plansConfig) ? d.plansConfig : [],
      } satisfies AnalytiquesSA;
    },
  });
}

/* ── Hôtels ──────────────────────────────────────────────────────── */

export type FicheHotelSA = {
  id: string;
  nom: string;
  ville: string;
  pays: string;
  adresse: string | null;
  telephone: string | null;
  email: string | null;
  nb_chambres: number;
  plan: string;
  statut: string;
  logo_url: string | null;
  cover_url: string | null;
  created_at: string;
  features: string[];
  type_etablissement: string | null;
  piece_identite_recto_url: string | null;
  piece_identite_verso_url: string | null;
  motif_rejet: string | null;
};
export type ProprietaireSA = { id: string; nom: string; prenom: string; email?: string; role: string; hotel_id: string };
export type ReservationFicheSA = {
  id: string;
  client_id: string;
  montant_total: number;
  statut: string;
  statut_paiement: string;
  date_arrivee: string;
  date_depart: string;
  created_at: string;
  chambres: { numero: string; type: string } | null;
  clients: { nom: string; prenom: string; telephone: string | null } | null;
};

/** Libellés des plans (web/lib/plan-labels.ts). */
const NOMS_PLANS: Record<string, string> = {
  gratuit: "OTELIX FREE",
  demo: "OTELIX FREE",
  chambres_plus: "OTELIX FREE+",
  privilege: "OTELIX PRIVILÈGE",
  prestige: "OTELIX PRESTIGE",
};
export function nomPlan(id: string): string {
  return NOMS_PLANS[id] ?? id;
}

/** GET /api/superadmin/hotels/:id — fiche, propriétaire et réservations. */
export function useFicheHotelSA(id: string | undefined) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "hotel", id, userId],
    enabled: Boolean(id && userId),
    retry: (n, e) => !(e instanceof ApiError && (e.status === 403 || e.status === 404)) && n < 2,
    queryFn: async () => {
      const d = await api<{ hotel?: FicheHotelSA; owner?: ProprietaireSA | null; reservations?: ReservationFicheSA[] } | null>(
        `/api/superadmin/hotels/${id}`,
      );
      if (!d?.hotel) throw new ApiError("Hôtel introuvable.", 404);
      return {
        hotel: { ...d.hotel, features: Array.isArray(d.hotel.features) ? d.hotel.features : [] },
        owner: d.owner ?? null,
        reservations: Array.isArray(d.reservations) ? d.reservations : [],
      };
    },
  });
}

/** PATCH /api/superadmin/hotels/:id (statut, plan, informations). */
export function majHotelSA(id: string, corps: Record<string, unknown>) {
  return api<{ hotel?: FicheHotelSA }>(`/api/superadmin/hotels/${id}`, { method: "PATCH", body: corps });
}

export function supprimerHotelSA(id: string) {
  return api<unknown>(`/api/superadmin/hotels/${id}`, { method: "DELETE" });
}

/** Plans proposés (plans_config, lecture publique — comme la fiche web). */
export function usePlansSA(actif: boolean) {
  return useQuery({
    queryKey: ["superadmin", "plans-config"],
    enabled: actif,
    queryFn: async () => {
      const { data, error } = await supabase.from("plans_config").select("id, nom, prix_mensuel, commission_taux").order("ordre");
      if (error) throw error;
      return (data ?? []) as { id: string; nom: string; prix_mensuel: number; commission_taux: number }[];
    },
  });
}

/** Réservations déjà remboursées (payouts en cours ou terminés). */
export function useRemboursementsSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "remboursements", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const d = await api<{ payouts?: { statut: string; reference_interne: string | null }[] } | null>(
        "/api/superadmin/payouts?type=remboursement_reservation",
      );
      const liste = Array.isArray(d?.payouts) ? d.payouts : [];
      return new Set(
        liste.filter((p) => p.statut === "en_cours" || p.statut === "complete").map((p) => p.reference_interne).filter((x): x is string => Boolean(x)),
      );
    },
  });
}

export function rembourserSA(corps: {
  type: "remboursement_reservation";
  destinataireId: string;
  destinataireNom: string;
  destinataireTelephone: string;
  operateur: string;
  montant: number;
  referenceInterne: string;
  description: string;
}) {
  return api<unknown>("/api/superadmin/payouts", { method: "POST", body: corps });
}

/* ── Inscriptions ────────────────────────────────────────────────── */

export type InscriptionSA = {
  id: string;
  nom: string;
  ville: string;
  pays: string;
  type_etablissement: string | null;
  created_at: string;
  ownerName: string | null;
  piece_identite_recto_url: string | null;
  piece_identite_verso_url: string | null;
};
export type DossierPaiementSA = {
  id: string;
  nom: string;
  email: string | null;
  ville: string;
  pays: string;
  created_at: string;
  planNom: string;
  planPrix: number | null;
};

/** GET /api/superadmin/inscriptions — dossiers en attente de validation. */
export function useInscriptionsSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "inscriptions", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{ hotels?: InscriptionSA[] } | null>("/api/superadmin/inscriptions");
      return Array.isArray(d?.hotels) ? d.hotels : [];
    },
  });
}

/** GET /api/superadmin/inscriptions-paiement — plan payant choisi mais jamais payé. */
export function useDossiersPaiementSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "inscriptions-paiement", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{ hotels?: DossierPaiementSA[] } | null>("/api/superadmin/inscriptions-paiement");
      return Array.isArray(d?.hotels) ? d.hotels : [];
    },
  });
}

/** POST /api/superadmin/inscriptions-paiement — annule le dossier et libère l'email. */
export function annulerInscriptionSA(hotelId: string) {
  return api<unknown>("/api/superadmin/inscriptions-paiement", { method: "POST", body: { hotelId } });
}

/* ── Utilisateurs ────────────────────────────────────────────────── */

export type ProfilUtilisateurSA = {
  id: string;
  nom: string;
  prenom: string;
  role: string;
  hotel_id: string | null;
  telephone: string | null;
  pays: string | null;
  ville: string | null;
  commune: string | null;
  code_commercial: string | null;
  operateur_paiement: string | null;
  email: string | null;
  derniere_connexion: string | null;
  suspendu: boolean;
  created_at: string;
  inscription_step?: number;
  hotel_status?: string | null;
  email_confirmed?: boolean;
  createur_statut?: string | null;
  miss_we?: { titre: string; actif: boolean } | null;
};
export type HotelSimpleSA = { id: string; nom: string };

/** Rôle affiché : Miss Wê prioritaire sur Créateur pour un compte voyageur (comme le web). */
export function roleAfficheSA(p: { role: string; createur_statut?: string | null; miss_we?: unknown }): string {
  if (p.role !== "client") return p.role;
  if (p.miss_we) return "miss_we";
  if (p.createur_statut) return "createur";
  return "client";
}

/** GET /api/superadmin/utilisateurs — profils et hôtels. */
export function useUtilisateursSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "utilisateurs", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{ profiles?: ProfilUtilisateurSA[]; hotels?: HotelSimpleSA[] } | null>("/api/superadmin/utilisateurs");
      return {
        profiles: Array.isArray(d?.profiles) ? d.profiles : [],
        hotels: Array.isArray(d?.hotels) ? d.hotels : [],
      };
    },
  });
}

export type FicheUtilisateurSA = {
  profile: {
    id: string;
    nom: string;
    prenom: string;
    role: string;
    hotel_id: string | null;
    telephone: string | null;
    pays: string | null;
    ville: string | null;
    commune: string | null;
    code_commercial: string | null;
    operateur_paiement: string | null;
    created_at: string;
    email: string | null;
    derniereConnexion: string | null;
    suspendu: boolean;
    hotelNom: string | null;
    createurStatut?: string | null;
    missWe?: { titre: string; actif: boolean } | null;
  };
  notes: { id: string; note: string; actor_name: string; created_at: string }[];
  commercial: {
    parrainages: { hotel_id: string; created_at: string; hotels: { nom: string; statut: string } | null }[];
    commissions: { hotel_id: string; mois: string; montant_fcfa: number; type: string }[];
    paiements: { mois: string; montant_fcfa: number; paye_le: string }[];
  } | null;
};

/** GET /api/superadmin/utilisateurs/:id — profil, notes internes, activité commerciale. */
export function useFicheUtilisateurSA(id: string | undefined) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "utilisateur", id, userId],
    enabled: Boolean(id && userId),
    retry: (n, e) => !(e instanceof ApiError && (e.status === 403 || e.status === 404)) && n < 2,
    queryFn: async () => {
      const d = await api<Partial<FicheUtilisateurSA> | null>(`/api/superadmin/utilisateurs/${id}`);
      if (!d?.profile) throw new ApiError("Utilisateur introuvable.", 404);
      return { profile: d.profile, notes: d.notes ?? [], commercial: d.commercial ?? null } as FicheUtilisateurSA;
    },
  });
}

export function majUtilisateurSA(id: string, corps: Record<string, unknown>) {
  return api<unknown>(`/api/superadmin/utilisateurs/${id}`, { method: "PATCH", body: corps });
}
export function supprimerUtilisateurSA(id: string) {
  return api<unknown>(`/api/superadmin/utilisateurs/${id}`, { method: "DELETE" });
}
export function ajouterNoteSA(id: string, note: string) {
  return api<{ note: FicheUtilisateurSA["notes"][number] }>(`/api/superadmin/utilisateurs/${id}/notes`, { method: "POST", body: { note } });
}
export function inviterUtilisateurSA(corps: { nom: string; email: string; role: string; hotelId: string | null }) {
  return api<unknown>("/api/superadmin/utilisateurs/invite", { method: "POST", body: corps });
}
export function creerCommercialSA(corps: Record<string, unknown>) {
  return api<{ code?: string }>("/api/superadmin/commerciaux", { method: "POST", body: corps });
}

/* ── Paiements ───────────────────────────────────────────────────── */

export type HotelPaiementSA = {
  id: string;
  nom: string;
  pays: string;
  ville: string;
  email: string | null;
  plan: string;
  statut: string;
  created_at: string;
  telephone: string | null;
  telephone_versement?: string | null;
  operateur_paiement: string | null;
  statut_abonnement?: string | null;
  date_expiration?: string | null;
};
export type ReservationPaiementSA = {
  id: string;
  hotel_id: string;
  montant_total: number;
  statut: string;
  canal: string;
  moyen_paiement: string | null;
  created_at: string;
  date_arrivee: string;
  date_depart: string;
  montant_hotel: number | null;
  statut_paiement: string;
  reverse_a_hotel: boolean;
  geniuspay_reference: string | null;
  clients: { nom: string; prenom: string; email: string | null; telephone: string | null } | null;
};
export type PayoutSA = {
  id: string;
  type: "commission_commercial" | "reversement_hotel" | "remboursement_reservation";
  destinataire_nom: string;
  destinataire_telephone: string;
  operateur: string | null;
  montant: number;
  statut: "en_attente" | "en_cours" | "complete" | "echoue";
  erreur: string | null;
  reference_interne: string | null;
  created_at: string;
  updated_at?: string | null;
};
export type CommercialLiteSA = { id: string; nom: string; prenom: string; telephone: string | null; operateur_paiement: string | null };

/** GET /api/superadmin/paiements — hôtels, réservations et prix des plans. */
export function usePaiementsSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "paiements", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{ hotels?: HotelPaiementSA[]; reservations?: ReservationPaiementSA[]; plansConfig?: { id: string; prix_mensuel: number }[] } | null>(
        "/api/superadmin/paiements",
      );
      return {
        hotels: Array.isArray(d?.hotels) ? d.hotels : [],
        reservations: Array.isArray(d?.reservations) ? d.reservations : [],
        plansConfig: Array.isArray(d?.plansConfig) ? d.plansConfig : [],
      };
    },
  });
}

/** Paiements sortants : payouts, portefeuille Jèko, commissions des commerciaux. */
export function useSortantsSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "sortants", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const [p, w, c] = await Promise.all([
        api<{ payouts?: PayoutSA[] } | null>("/api/superadmin/payouts").catch(() => null),
        api<{ configured?: boolean; wallets?: { id: string; balance: number; available_balance: number; currency?: string }[] } | null>(
          "/api/superadmin/payouts/wallet",
        ).catch(() => null),
        api<{
          commerciaux?: CommercialLiteSA[];
          commissions?: { commercial_id: string; mois: string; montant_fcfa: number }[];
          paiements?: { commercial_id: string; mois: string }[];
        } | null>("/api/superadmin/commerciaux").catch(() => null),
      ]);
      return {
        payouts: Array.isArray(p?.payouts) ? p.payouts : [],
        walletConfigure: Boolean(w?.configured),
        wallets: Array.isArray(w?.wallets) ? w.wallets : [],
        commerciaux: Array.isArray(c?.commerciaux) ? c.commerciaux : [],
        commissions: Array.isArray(c?.commissions) ? c.commissions : [],
        paiementsCommissions: Array.isArray(c?.paiements) ? c.paiements : [],
      };
    },
  });
}

export function creerPayoutSA(corps: Record<string, unknown>) {
  return api<unknown>("/api/superadmin/payouts", { method: "POST", body: corps });
}
export function marquerPayeSA(reservationId: string) {
  return api<unknown>("/api/superadmin/paiements/marquer-paye", { method: "POST", body: { reservationId } });
}

/* ── Finances (console PRD-04) ───────────────────────────────────── */

export type FinancesSA = {
  stats: { commissionsOtelix5Pct?: number; volumeTotalCollecte?: number; nbTransactionsTotal?: number; nbSplitsGeneres?: number };
  transactions: {
    id: string;
    transaction_ref: string;
    hotel: { nom: string } | null;
    montant_initial_total: number;
    commission_otelix_5pct: number;
    montant_final_paye: number;
    geniuspay_reference: string | null;
    statut_reversement: string;
  }[];
  auditLogs: { id: string; created_at: string; action: string; actor_type: string; ancien_etat: string | null; nouvel_etat: string | null; motif: string | null }[];
};

/** GET /api/finances/superadmin. */
export function useFinancesSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "finances", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<(Partial<FinancesSA> & { success?: boolean }) | null>("/api/finances/superadmin");
      return {
        stats: d?.stats ?? {},
        transactions: Array.isArray(d?.transactions) ? d.transactions : [],
        auditLogs: Array.isArray(d?.auditLogs) ? d.auditLogs : [],
      } as FinancesSA;
    },
  });
}

/* ── Abonnements ─────────────────────────────────────────────────── */

/** GET /api/superadmin/abonnements — historique et hôtels. */
export function useAbonnementsSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "abonnements", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{ abonnements?: AbonnementSA[]; hotels?: { id: string; nom: string; plan: string; statut: string }[] } | null>(
        "/api/superadmin/abonnements",
      );
      return { abonnements: Array.isArray(d?.abonnements) ? d.abonnements : [], hotels: Array.isArray(d?.hotels) ? d.hotels : [] };
    },
  });
}

export function renouvelerAbonnementSA(hotelId: string, modePaiement: string) {
  return api<unknown>("/api/superadmin/abonnements", { method: "POST", body: { hotelId, modePaiement } });
}

/* ── Commerciaux & parrainages ───────────────────────────────────── */

export type CommercialSA = {
  id: string;
  nom: string;
  prenom: string;
  code_commercial: string;
  pays: string | null;
  ville: string | null;
  commune: string | null;
  telephone: string | null;
  email?: string | null;
  operateur_paiement: string | null;
  parrain_commercial_id: string | null;
  created_at: string;
};
export type ParrainageSA = { commercial_id: string; hotel_id: string; created_at: string; hotels: { nom: string; statut: string } | null };
export type CommissionCommercialSA = {
  commercial_id: string;
  hotel_id: string;
  mois: string;
  montant_fcfa: number;
  type: "direct" | "reseau";
  source_commercial_id: string | null;
};
export type DemandePinSA = { id: string; commercial_id: string | null; telephone: string; message: string | null; created_at: string };
export type PaiementCommissionSA = { commercial_id: string; mois: string; montant_fcfa: number; paye_le: string };

/** GET /api/superadmin/commerciaux — commerciaux, parrainages, commissions, demandes de PIN, paiements. */
export function useCommerciauxSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "commerciaux", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{
        commerciaux?: CommercialSA[];
        parrainages?: ParrainageSA[];
        commissions?: CommissionCommercialSA[];
        demandesPin?: DemandePinSA[];
        paiements?: PaiementCommissionSA[];
      } | null>("/api/superadmin/commerciaux");
      return {
        commerciaux: Array.isArray(d?.commerciaux) ? d.commerciaux : [],
        parrainages: Array.isArray(d?.parrainages) ? d.parrainages : [],
        commissions: Array.isArray(d?.commissions) ? d.commissions : [],
        demandesPin: Array.isArray(d?.demandesPin) ? d.demandesPin : [],
        paiements: Array.isArray(d?.paiements) ? d.paiements : [],
      };
    },
  });
}

export function reinitialiserPinSA(commercialId: string, nouveauPin: string, demandeId?: string) {
  return api<unknown>("/api/superadmin/commerciaux/reinitialiser-pin", { method: "POST", body: { commercialId, demandeId, nouveauPin } });
}
export function annulerDemandePinSA(demandeId: string) {
  return api<unknown>("/api/superadmin/commerciaux/annuler-demande-pin", { method: "POST", body: { demandeId } });
}
export function marquerCommissionPayeeSA(commercialId: string, mois: string, montant: number) {
  return api<unknown>("/api/superadmin/commerciaux/marquer-paiement", { method: "POST", body: { commercialId, mois, montant } });
}
export function annulerCommissionPayeeSA(commercialId: string, mois: string) {
  return api<unknown>("/api/superadmin/commerciaux/marquer-paiement", { method: "DELETE", body: { commercialId, mois } });
}

/** Statistiques par commercial — même calcul que web/app/superadmin/commerciaux. */
export function statsCommerciauxSA(
  d: { commerciaux: CommercialSA[]; parrainages: ParrainageSA[]; commissions: CommissionCommercialSA[]; paiements: PaiementCommissionSA[] },
  mois: string,
) {
  return d.commerciaux.map((c) => {
    const parrainages = d.parrainages.filter((p) => p.commercial_id === c.id);
    const commissions = d.commissions.filter((k) => k.commercial_id === c.id);
    return {
      ...c,
      parrainages,
      commissions,
      totalHotels: parrainages.length,
      hotelsActifs: parrainages.filter((p) => p.hotels?.statut === "actif").length,
      gainsCeMois: commissions.filter((k) => k.mois === mois).reduce((s, k) => s + k.montant_fcfa, 0),
      gainsTotal: commissions.reduce((s, k) => s + k.montant_fcfa, 0),
      gainsReseau: commissions.filter((k) => k.type === "reseau").reduce((s, k) => s + k.montant_fcfa, 0),
      filleuls: d.commerciaux.filter((f) => f.parrain_commercial_id === c.id),
      parrain: d.commerciaux.find((p) => p.id === c.parrain_commercial_id) ?? null,
      paiementCeMois: d.paiements.find((p) => p.commercial_id === c.id && p.mois === mois) ?? null,
    };
  });
}
export type StatCommercialSA = ReturnType<typeof statsCommerciauxSA>[number];

/* ── Modération des contenus (PRD-08) ────────────────────────────── */

export type SignalementContenuSA = {
  id: string;
  content_type: string;
  content_id: string;
  motif: string;
  details: string | null;
  comment_text?: string | null;
  video_url?: string | null;
  statut: string;
  created_at: string;
  decision_notes?: string | null;
  hotel?: { nom: string | null; ville: string | null } | null;
};

/** GET /api/superadmin/moderation — 50 derniers signalements et compteurs. */
export function useModerationSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "moderation", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{
        reports?: SignalementContenuSA[];
        stats?: { enAttente: number; masques: number; supprimes: number; total: number };
        loadError?: boolean;
      } | null>("/api/superadmin/moderation");
      return {
        reports: Array.isArray(d?.reports) ? d.reports : [],
        stats: d?.stats ?? { enAttente: 0, masques: 0, supprimes: 0, total: 0 },
        erreurChargement: Boolean(d?.loadError),
      };
    },
  });
}

export function deciderModerationSA(reportId: string, action: "rejeter" | "masquer" | "supprimer", notes: string) {
  return api<{ statut?: string }>("/api/superadmin/moderation", { method: "PATCH", body: { report_id: reportId, action, decision_notes: notes } });
}

/* ── Signalements des utilisateurs (« À propos » des profils) ────── */

export type SignalementUtilisateurSA = {
  id: string;
  categorie: "erreur" | "aide" | "renseignement";
  question: string;
  message: string | null;
  statut: "nouveau" | "repondu" | "clos";
  nonLu: boolean;
  pageUrl: string | null;
  createdAt: string;
  auteur: {
    id: string | null;
    connecte: boolean;
    nom: string | null;
    email: string | null;
    telephone: string | null;
    role: string | null;
    avatarUrl: string | null;
    ville: string | null;
    inscritLe: string | null;
    createur: string | null;
    missWe: string | null;
    compteSupprime: boolean;
  };
  profilConcerne: { id: string; nom: string | null } | null;
  reponses: { id: string; message: string; canal: "notification" | "email" | "aucun"; createdAt: string }[];
};

/** GET /api/superadmin/signalements — 300 derniers, avec auteur et réponses. */
export function useSignalementsSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "signalements", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{ signalements?: SignalementUtilisateurSA[]; error?: string } | null>("/api/superadmin/signalements");
      // `error` sans statut d'erreur = table absente (migration à exécuter) : message affiché, liste vide.
      return { signalements: Array.isArray(d?.signalements) ? d.signalements : [], avertissement: d?.error ?? null };
    },
  });
}

export function actionSignalementSA(id: string, action: "lu" | "clore" | "rouvrir") {
  return api<unknown>(`/api/superadmin/signalements/${id}`, { method: "PATCH", body: { action } });
}
export function repondreSignalementSA(id: string, message: string) {
  return api<{ canal?: string; reponse?: SignalementUtilisateurSA["reponses"][number] }>(`/api/superadmin/signalements/${id}/reponses`, {
    method: "POST",
    body: { message },
  });
}

/* ── Engagement du feed (favoris, vues, commentaires) ────────────── */

export type EngagementSA = {
  leaderboardFavorites: { hotelId: string; nom: string; ville: string; pays: string; logoUrl: string | null; favoritesCount: number; viewsCount: number }[];
  totalComments: number;
  totalFavorites: number;
  totalViews: number;
  comments: { id: string; hotelId: string; hotelNom: string; hotelVille: string; author: string; content: string; likes: number; createdAt: string }[];
};

/** GET /api/superadmin/engagement. */
export function useEngagementSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "engagement", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<Partial<EngagementSA> | null>("/api/superadmin/engagement");
      return {
        leaderboardFavorites: Array.isArray(d?.leaderboardFavorites) ? d.leaderboardFavorites : [],
        totalComments: d?.totalComments ?? 0,
        totalFavorites: d?.totalFavorites ?? 0,
        totalViews: d?.totalViews ?? 0,
        comments: Array.isArray(d?.comments) ? d.comments : [],
      } as EngagementSA;
    },
  });
}

/** DELETE /api/admin/engagement?id=… — modération d'un commentaire voyageur. */
export function supprimerCommentaireSA(id: string) {
  return api<unknown>(`/api/admin/engagement?id=${encodeURIComponent(id)}`, { method: "DELETE" });
}

/* ── Plans & Tarifs (plans_config + /api/superadmin/plans) ────────── */
export type PlanConfigSA = {
  id: string;
  nom: string;
  prix_mensuel: number;
  prix_trimestriel?: number | null;
  prix_annuel?: number | null;
  description: string | null;
  features: string[];
  ordre: number;
  updated_at: string;
  commission_taux: number;
  nb_chambres_max: number | null;
};

/** Tous les plans, avec tarifs et fonctionnalités (lecture publique, comme le web). */
export function usePlansConfigSA() {
  return useQuery({
    queryKey: ["superadmin", "plans-config-complet"],
    queryFn: async () => {
      const { data, error } = await supabase.from("plans_config").select("*").order("ordre");
      if (error) throw error;
      return ((data ?? []) as PlanConfigSA[]).map((p) => ({ ...p, features: Array.isArray(p.features) ? p.features : [] }));
    },
  });
}

export type BrouillonPlanSA = {
  id: string;
  nom: string;
  prix_mensuel: number;
  prix_trimestriel: number | null;
  prix_annuel: number | null;
  description: string;
  features: string[];
  commission_taux: number;
  nb_chambres_max: number | null;
};

export function enregistrerPlanSA(corps: BrouillonPlanSA, creation: boolean) {
  return api<PlanConfigSA>("/api/superadmin/plans", { method: creation ? "POST" : "PATCH", body: corps });
}

export function supprimerPlanSA(id: string) {
  return api<unknown>("/api/superadmin/plans", { method: "DELETE", body: { id } });
}

/* ── Palmarès & Récompenses (/api/superadmin/recompenses) ─────────── */
export type RecompensesSA = {
  mois: { periode: string; top: [string, number][] };
  annee: { periode: string; top: [string, number][] };
  hotels: { id: string; nom: string; ville: string; pays: string; logo_url: string | null; plan: string; reduction_prochaine: number }[];
  recompenses: { id: string; hotel_id: string; type: string; periode: string; nb_reservations: number; reduction: number; appliquee: boolean }[];
  popupActif: boolean;
};

export function useRecompensesSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "recompenses", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<Partial<RecompensesSA> | null>("/api/superadmin/recompenses");
      return {
        mois: { periode: d?.mois?.periode ?? "", top: Array.isArray(d?.mois?.top) ? d.mois.top : [] },
        annee: { periode: d?.annee?.periode ?? "", top: Array.isArray(d?.annee?.top) ? d.annee.top : [] },
        hotels: Array.isArray(d?.hotels) ? d.hotels : [],
        recompenses: Array.isArray(d?.recompenses) ? d.recompenses : [],
        popupActif: d?.popupActif !== false,
      } satisfies RecompensesSA;
    },
  });
}

export function popupPalmaresSA(popupActif: boolean) {
  return api<unknown>("/api/superadmin/recompenses", { method: "PATCH", body: { popupActif } });
}

export function decernerRecompenseSA(hotel_id: string, type: "mois" | "annee", periode: string, nb_reservations: number) {
  return api<unknown>("/api/superadmin/recompenses", { method: "POST", body: { hotel_id, type, periode, nb_reservations } });
}

/* ── Registre des commissions, vue plateforme (/api/admin/commissions) ── */
export function useCommissionsPlateformeSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "commissions-plateforme", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const r = await api<{ success: boolean; stats: StatsCommissions; commissions: Commission[] }>("/api/admin/commissions");
      return { stats: r.stats, commissions: r.commissions ?? [] };
    },
  });
}

export function marquerReversementEffectueSA(id: string) {
  return api<{ success?: boolean }>("/api/admin/commissions", { method: "PATCH", body: { id, statutReversement: "effectue" } });
}

/* ── Journal d'activité (/api/superadmin/logs) ───────────────────── */
type LigneLogBrute = Record<string, unknown> & { id: string; created_at: string; updated_at?: string | null };
export type DonneesLogsSA = {
  hotels: (LigneLogBrute & { nom: string; pays: string; plan: string; statut: string })[];
  reservations: (LigneLogBrute & { hotel_id: string; statut: string; montant_total: number; canal: string })[];
  profiles: (LigneLogBrute & { prenom: string; nom: string; role: string; hotel_id: string | null })[];
  tickets: (LigneLogBrute & { hotel_id: string; statut: string; priorite: string; type: string; zone: string | null })[];
  commandes: (LigneLogBrute & { hotel_id: string; statut: string; montant_total: number })[];
  abonnements: (LigneLogBrute & { hotel_id: string; plan: string; statut: string; montant: number | null; expires_at: string | null })[];
  systemLogs: { id: string; created_at: string; actor_name: string; action: string; detail: string; level: "info" | "success" | "warning" | "error"; meta?: Record<string, unknown> | null }[];
};

export function useLogsSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "logs", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<Partial<DonneesLogsSA> | null>("/api/superadmin/logs");
      const l = <K extends keyof DonneesLogsSA>(k: K) => (Array.isArray(d?.[k]) ? d[k] : []) as DonneesLogsSA[K];
      return {
        hotels: l("hotels"),
        reservations: l("reservations"),
        profiles: l("profiles"),
        tickets: l("tickets"),
        commandes: l("commandes"),
        abonnements: l("abonnements"),
        systemLogs: l("systemLogs"),
      } satisfies DonneesLogsSA;
    },
  });
}

/* ── Contenu du site / CMS (/api/superadmin/contenu) ──────────────── */
export type ChampCmsSA = { key: string; label: string; type: "text" | "textarea" | "image" | "number" | "url" | "list"; value: string; hint?: string; maxLength?: number };
export type SectionCmsSA = { id: string; page: string; pageSlug: string; section: string; icon: string; fields: ChampCmsSA[] };

export function useContenuSiteSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "contenu", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{ sections?: SectionCmsSA[] } | null>("/api/superadmin/contenu");
      return Array.isArray(d?.sections) ? d.sections : [];
    },
  });
}

export function enregistrerSectionCmsSA(sectionId: string, fields: Record<string, string>) {
  return api<{ success: boolean }>("/api/superadmin/contenu", { method: "PATCH", body: { sectionId, fields } });
}

/* ── Publicités (/api/superadmin/publicites) ──────────────────────── */
export type PubliciteSA = {
  id: string;
  titre: string;
  description: string | null;
  image_url: string | null;
  video_url: string | null;
  date_debut: string | null;
  date_fin: string | null;
  lien: string | null;
  actif: boolean;
  ordre: number;
  created_at: string;
};

export function usePublicitesSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "publicites", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<PubliciteSA[] | null>("/api/superadmin/publicites");
      return Array.isArray(d) ? d : [];
    },
  });
}

export function enregistrerPubliciteSA(corps: Record<string, unknown>, id?: string) {
  return api<unknown>("/api/superadmin/publicites", { method: id ? "PATCH" : "POST", body: id ? { id, ...corps } : corps });
}

export function supprimerPubliciteSA(id: string) {
  return api<unknown>("/api/superadmin/publicites", { method: "DELETE", body: { id } });
}

/* ── Comptes de connexion partenaires (/api/superadmin/partenaires-comptes) ── */
export type ComptePartenaireSA = {
  userId: string;
  partnerId: string;
  partnerNom: string;
  logoUrl: string | null;
  email: string | null;
  pendingChange: { status: string; created_at: string; expires_at: string } | null;
};

export function useComptesPartenairesSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "partenaires-comptes", userId],
    enabled: Boolean(userId),
    refetchOnMount: "always",
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{ accounts?: ComptePartenaireSA[] } | null>("/api/superadmin/partenaires-comptes");
      return Array.isArray(d?.accounts) ? d.accounts : [];
    },
  });
}

export function demanderMotDePassePartenaireSA(partnerUserId: string, newPassword: string) {
  return api<{ message?: string }>("/api/superadmin/partenaires-comptes", { method: "POST", body: { partnerUserId, newPassword } });
}

/* ── Comptes Miss Wê (/api/superadmin/miss-we) ────────────────────── */
export type MissWeSA = {
  profile_id: string;
  titre: string;
  actif: boolean;
  created_at: string;
  profil: { id: string; prenom: string | null; nom: string | null; username: string | null; email: string | null; telephone: string | null; avatar_url: string | null } | null;
  likes: number | null;
  rang: number | null;
};

export function useMissWeSA() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "miss-we", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<{ totalActives?: number; miss?: MissWeSA[] } | null>("/api/superadmin/miss-we");
      return { totalActives: d?.totalActives ?? 0, miss: Array.isArray(d?.miss) ? d.miss : [] };
    },
  });
}

export function creerMissWeSA(corps: { prenom: string; nom: string; email: string; telephone: string; titre: string }) {
  return api<{ email: string; motDePasse?: string | null; compteExistant?: boolean }>("/api/superadmin/miss-we", { method: "POST", body: corps });
}

export function majMissWeSA(profileId: string, maj: { titre?: string; actif?: boolean; reinitialiserMotDePasse?: boolean }) {
  return api<{ email?: string; motDePasse?: string }>("/api/superadmin/miss-we", { method: "PATCH", body: { profileId, ...maj } });
}

/* ── Avis & notations post-séjour (/api/superadmin/reviews) ───────── */
export type AvisSA = {
  id: string;
  hotel_id: string;
  client_nom: string | null;
  commentaire: string | null;
  created_at: string;
  rating_global: number | null;
  rating_proprete: number | null;
  rating_confort: number | null;
  rating_service: number | null;
  rating_qualite_prix: number | null;
  points_forts: string[] | null;
  reponse_hotel: string | null;
  reponse_date: string | null;
  hotels: { id: string; nom: string; ville: string | null } | null;
  profiles: { username: string | null; avatar_url: string | null } | null;
  reservations: { date_arrivee: string; date_depart: string; chambres: { type: string; numero: string } | null } | null;
};
export type StatsAvisSA = {
  totalReviews: number;
  repliedCount: number;
  pendingCount: number;
  responseRate: number;
  averageRating: number;
  distribution: Record<string, number>;
};

export function useAvisSA(filtres: { hotelId: string; statut: string; note: string }) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "avis", userId, filtres],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const p = new URLSearchParams();
      if (filtres.hotelId !== "all") p.set("hotel_id", filtres.hotelId);
      if (filtres.statut !== "all") p.set("statut", filtres.statut);
      if (filtres.note !== "all") p.set("rating", filtres.note);
      const d = await api<{ reviews?: AvisSA[]; hotels?: { id: string; nom: string; ville: string | null; pays: string | null }[]; stats?: StatsAvisSA } | null>(
        `/api/superadmin/reviews?${p.toString()}`,
      );
      return {
        avis: Array.isArray(d?.reviews) ? d.reviews : [],
        hotels: Array.isArray(d?.hotels) ? d.hotels : [],
        stats: d?.stats ?? null,
      };
    },
  });
}

export function repondreAvisSA(review_id: string, reponse_hotel: string) {
  return api<{ success?: boolean }>("/api/superadmin/reviews", { method: "PATCH", body: { review_id, reponse_hotel } });
}

export function supprimerAvisSA(id: string) {
  return api<{ success?: boolean }>(`/api/superadmin/reviews?id=${encodeURIComponent(id)}`, { method: "DELETE" });
}

/* ── Aides à l'inscription (/api/superadmin/registration-issues) ──── */
export type ProblemeInscriptionSA = {
  id: string;
  user_id: string | null;
  user_type: "client" | "commercial" | "hotel";
  email: string | null;
  telephone: string | null;
  step: string;
  issue_type: string;
  message: string;
  technical_details: Record<string, unknown> | null;
  status: "nouveau" | "en_cours" | "resolu" | "ignore";
  priority: "basse" | "normale" | "haute" | "urgente";
  admin_note: string | null;
  created_at: string;
  superadmin_seen_at: string | null;
};

export function useProblemesInscriptionSA(statut: string, type: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "aides", userId, statut, type],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const p = new URLSearchParams();
      if (statut !== "Tous") p.set("status", statut);
      if (type !== "Tous") p.set("user_type", type);
      const d = await api<{ issues?: ProblemeInscriptionSA[] } | null>(`/api/superadmin/registration-issues?${p.toString()}`);
      return Array.isArray(d?.issues) ? d.issues : [];
    },
  });
}

export function majProblemeInscriptionSA(id: string, changes: Record<string, string | boolean>) {
  return api<{ issue: ProblemeInscriptionSA }>("/api/superadmin/registration-issues", { method: "PATCH", body: { id, ...changes } });
}
