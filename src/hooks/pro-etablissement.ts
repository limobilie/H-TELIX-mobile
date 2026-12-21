import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";

/**
 * Modules hôteliers « Paramètres », « Commissions », « QR Codes » et
 * « Mon Établissement » : mêmes routes et mêmes règles que les pages
 * web/app/admin/parametres, commissions, qr-codes et mon-etablissement.
 */

/* ───────────────────────── Paramètres : moyen de reversement ───────────────────────── */

export type ModeVersement = "mobile_money" | "virement_civ" | "virement_international";

export type BaremeVersement = {
  mobile_money: { pct: number; frais_fixes: number };
  virement: { pct: number; frais_fixes: number; frais_transaction: number; frais_reversement: number };
};

export type CoordonneesVersement = {
  operateur_paiement: string | null;
  telephone_versement: string | null;
  telephone_contact: string | null;
  rib_nom_prenom: string | null;
  rib_banque_nom: string | null;
  rib_banque_adresse: string | null;
  rib_numero_compte: string | null;
  rib_code_agence: string | null;
  rib_rib: string | null;
  rib_iban: string | null;
  rib_swift_bic: string | null;
  rib_pays_beneficiaire: string | null;
  rib_adresse_beneficiaire: string | null;
};

export type ParametresVersement = {
  mode_versement: ModeVersement;
  peut_modifier: boolean;
  bareme: BaremeVersement;
  /** Uniquement pour la direction (canAccessHotelFinance côté serveur). */
  coordonnees?: Partial<CoordonneesVersement>;
};

/** GET /api/admin/parametres-versement (web/app/admin/parametres). */
export function useParametresVersement() {
  return useQuery({
    queryKey: ["pro", "parametres-versement"],
    queryFn: () => api<ParametresVersement>("/api/admin/parametres-versement"),
  });
}

/** PATCH /api/admin/parametres-versement : le serveur valide tous les champs. */
export function useEnregistrerVersement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (corps: { mode_versement: ModeVersement; accepte_frais_virement: boolean } & Partial<CoordonneesVersement>) =>
      api<{ ok: true }>("/api/admin/parametres-versement", { method: "PATCH", body: corps }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pro", "parametres-versement"] }),
  });
}

/* ───────────────────────── QR Codes ───────────────────────── */

export type EmployeQr = { id: string; nom: string; prenom: string; role: string; departement: string; qr_token: string; statut: string };

/**
 * Nom, formule et personnel de l'hôtel (web/app/admin/qr-codes) : client
 * Supabase soumis au RLS, comme la page du site. Le pointage par badge
 * n'est proposé qu'en formule Prestige.
 */
export function useQrCodes(hotelId: string | null | undefined) {
  return useQuery({
    queryKey: ["pro", "qr-codes", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [hotel, personnel] = await Promise.all([
        supabase.from("hotels").select("nom, plan").eq("id", hotelId!).maybeSingle(),
        supabase.from("personnel").select("id,nom,prenom,role,departement,qr_token,statut").eq("hotel_id", hotelId!).order("nom"),
      ]);
      if (hotel.error) throw hotel.error;
      const h = hotel.data as { nom: string | null; plan: string | null } | null;
      return {
        hotelNom: h?.nom ?? "",
        prestige: h?.plan === "prestige",
        employes: (personnel.data ?? []) as EmployeQr[],
      };
    },
  });
}

/* ───────────────────────── Commissions ───────────────────────── */

export type ServiceCommission = "taxi" | "reservation" | "conciergerie";

export type Commission = {
  id: string;
  sourceId: string;
  service: ServiceCommission;
  serviceLabel: string;
  clientNom: string;
  clientTel: string;
  fournisseurNom: string;
  details: string;
  montantBrut: number;
  partFournisseur: number;
  commissionOtelix: number;
  commissionOtelixPart?: number;
  fraisTransactionPart?: number;
  statutReversement?: string;
  fournisseurTel?: string;
  fournisseurOperateur?: string;
  fournisseurModeVersement?: string;
  fournisseurRib?: string;
  fournisseurBanque?: string;
  tauxCommission: string;
  statut: string;
  date: string;
};

export type StatsCommissions = {
  totalCommissionsAllTime: number;
  totalCommissionsOtelixTaux?: number;
  totalFraisTransaction?: number;
  totalVolumeAffaires: number;
  totalPartFournisseurs: number;
  commissionsCeMois: number;
  commissionsTaxi: number;
  commissionsReservations: number;
  commissionsConciergerie: number;
  totalTransactions: number;
};

/**
 * GET /api/admin/commissions : pour un compte hôtelier, le serveur ne
 * renvoie que les commissions de SON hôtel (requireAdminAuth). Le marquage
 * « reversement effectué » (PATCH) reste réservé à la finance OTELIX.
 */
export function useCommissions() {
  return useQuery({
    queryKey: ["pro", "commissions"],
    queryFn: async () => {
      const r = await api<{ success: boolean; stats: StatsCommissions; commissions: Commission[] }>("/api/admin/commissions");
      return { stats: r.stats, commissions: r.commissions ?? [] };
    },
  });
}

/* ───────────────────────── Mon Établissement ───────────────────────── */

export type FicheHotel = {
  nom: string;
  type_etablissement: string;
  etoiles: number;
  pays: string;
  ville: string;
  quartier: string;
  adresse: string;
  latitude: number | null;
  longitude: number | null;
  telephone: string;
  email: string;
  description: string;
  description_longue: string;
  features: string[];
  /** gallery[0] = photo principale, puis les photos additionnelles. */
  gallery: string[];
  logo_url: string | null;
  cover_url: string | null;
};

/**
 * Fiche de l'hôtel + nombre de chambres (web/app/admin/mon-etablissement) :
 * mêmes colonnes que le site, lues avec le client Supabase (RLS). Jamais de
 * RIB ni de pièce d'identité (restreindre-colonnes-sensibles-hotels.sql).
 */
export function useFicheHotel(hotelId: string | null | undefined) {
  return useQuery({
    queryKey: ["pro", "fiche", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [hotel, chambres] = await Promise.all([
        supabase
          .from("hotels")
          .select(
            "nom, pays, ville, quartier, adresse, latitude, longitude, telephone, email, " +
            "type_etablissement, etoiles, logo_url, cover_url, gallery, features, description, description_longue",
          )
          .eq("id", hotelId!)
          .maybeSingle(),
        supabase.from("chambres").select("id", { count: "exact", head: true }).eq("hotel_id", hotelId!),
      ]);
      if (hotel.error) throw hotel.error;
      const h = (hotel.data ?? {}) as Record<string, unknown>;
      const texte = (v: unknown) => (typeof v === "string" ? v : "");
      const fiche: FicheHotel = {
        nom: texte(h.nom),
        type_etablissement: texte(h.type_etablissement) || "Hôtel",
        etoiles: typeof h.etoiles === "number" ? h.etoiles : 3,
        pays: texte(h.pays),
        ville: texte(h.ville),
        quartier: texte(h.quartier),
        adresse: texte(h.adresse),
        latitude: h.latitude != null ? Number(h.latitude) : null,
        longitude: h.longitude != null ? Number(h.longitude) : null,
        telephone: texte(h.telephone),
        email: texte(h.email),
        description: texte(h.description),
        description_longue: texte(h.description_longue),
        features: Array.isArray(h.features) ? (h.features as string[]) : [],
        gallery: Array.isArray(h.gallery) ? (h.gallery as (string | null)[]).filter((u): u is string => Boolean(u)) : [],
        logo_url: (h.logo_url as string | null) ?? null,
        cover_url: (h.cover_url as string | null) ?? null,
      };
      return { fiche, nbChambres: chambres.count ?? 0 };
    },
  });
}

/**
 * PATCH /api/admin/hotel-profile : réécrit TOUTE la fiche (réservé à la
 * direction) — on envoie donc toujours la fiche complète. Le serveur
 * traduit lui-même les descriptions en anglais.
 */
export function useEnregistrerFiche(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fiche: FicheHotel) =>
      api("/api/admin/hotel-profile", {
        method: "PATCH",
        body: {
          ...fiche,
          type_etablissement: fiche.type_etablissement || null,
          quartier: fiche.quartier || null,
          adresse: fiche.adresse || null,
          telephone: fiche.telephone || null,
          email: fiche.email || null,
          description: fiche.description || null,
          description_longue: fiche.description_longue || null,
        },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pro", "fiche", hotelId] }),
  });
}

/** Position d'une adresse (/api/geocode, Nominatim proxié par le site). */
export async function geocoderAdresse(requete: string): Promise<{ lat: number; lng: number } | null> {
  const r = await api<{ result?: { lat: number; lng: number } | null }>(`/api/geocode?q=${encodeURIComponent(requete)}`);
  return r.result ?? null;
}

export type AvisHotel = {
  id: string;
  client_nom: string | null;
  created_at: string;
  rating_global: number | null;
  rating_proprete: number | null;
  rating_confort: number | null;
  rating_service: number | null;
  rating_qualite_prix: number | null;
  commentaire: string | null;
  points_forts: string[] | string | null;
  reponse_hotel: string | null;
  reponse_date: string | null;
};

export type EngagementHotel = {
  favoritesCount: number;
  viewsCount: number;
  commentsCount: number;
  comments: { id: string; author: string; content: string; likes: number; createdAt: string }[];
};

/** Avis vérifiés (/api/admin/reviews) et notoriété (/api/admin/engagement). */
export function useAvisHotel() {
  return useQuery({
    queryKey: ["pro", "avis"],
    queryFn: async () => {
      const [avis, engagement] = await Promise.all([
        api<{ reviews: AvisHotel[]; stats: { totalReviews: number; averageRating: number } }>("/api/admin/reviews"),
        api<EngagementHotel>("/api/admin/engagement").catch(() => null),
      ]);
      return {
        avis: avis.reviews ?? [],
        stats: avis.stats ?? { totalReviews: 0, averageRating: 0 },
        engagement: engagement ?? { favoritesCount: 0, viewsCount: 0, commentsCount: 0, comments: [] },
      };
    },
  });
}

/** Réponse officielle de l'établissement à un avis (POST /api/admin/reviews). */
export function useRepondreAvis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (p: { review_id: string; reponse_hotel: string }) => api("/api/admin/reviews", { method: "POST", body: p }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pro", "avis"] }),
  });
}
