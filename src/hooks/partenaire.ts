import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { api, ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";

/**
 * Espace partenaire (web/app/partenaire) : tableau de bord, catalogue
 * (Storiz, Limobilié, OTELIX) et favoris. Mêmes routes et mêmes règles que
 * le site : le serveur cloisonne tout par le partner_id du compte connecté.
 */

/* ───────────────────────── Tableau de bord ───────────────────────── */

export type TypeCatalogue = "storiz" | "immobilier" | "otelix" | "aucun";

export type PartenaireVideo = {
  id: string;
  video_url: string;
  caption?: string;
  created_at: string;
  views_count?: number;
};

export type PartenaireDemande = {
  id: string;
  client_nom: string;
  client_telephone: string;
  client_email?: string;
  message?: string;
  statut: string;
  created_at: string;
  bien?: { titre: string; ville: string; prix: number } | null;
};

export type TableauPartenaire = {
  partner: { id: string; nom: string; description?: string; logo_url?: string | null; cover_url?: string | null; lien?: string | null; actif: boolean };
  typeCatalogue: TypeCatalogue;
  stats: { totalViews: number; subscribersCount: number; favoritesCount: number; catalogCount: number; leadsCount: number };
  videos: PartenaireVideo[];
  demandes: PartenaireDemande[];
  products: { id: string; titre: string; prix_final: number; images?: string[]; categorie?: string }[];
  biens: { id: string; titre: string; type_transaction: string; prix: number; ville: string; images?: string[] }[];
  boostedVideoUrls: string[];
};

const CLE_TABLEAU = ["partenaire", "tableau"] as const;

/** GET /api/partenaire/dashboard (mêmes requêtes que la page web). */
export function useTableauPartenaire() {
  return useQuery({
    queryKey: CLE_TABLEAU,
    queryFn: () => api<TableauPartenaire>("/api/partenaire/dashboard"),
  });
}

/** Légende et suppression d'une vidéo du partenaire (/api/partenaires/[id]). */
export function useActionsVideoPartenaire(partnerId: string | null | undefined) {
  const queryClient = useQueryClient();
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["partenaire"] });
  const legende = useMutation({
    mutationFn: ({ videoId, caption }: { videoId: string; caption: string }) =>
      api(`/api/partenaires/${partnerId}`, { method: "PATCH", body: { videoId, caption } }),
    onSuccess: rafraichir,
  });
  const supprimer = useMutation({
    mutationFn: (videoId: string) => api(`/api/partenaires/${partnerId}?videoId=${encodeURIComponent(videoId)}`, { method: "DELETE" }),
    onSuccess: rafraichir,
  });
  return { legende, supprimer };
}

/* ───────────────────────── Catalogue Storiz ───────────────────────── */

export type ProduitStoriz = {
  id: string;
  titre: string;
  marque: string | null;
  categorie: string | null;
  description: string | null;
  prix_initial: number;
  prix_final: number;
  tailles: string[] | null;
  couleurs: string[] | null;
  images: string[] | null;
  stock_disponible: number | null;
  is_actif: boolean;
};

export type CommandeStoriz = {
  id: string;
  client_nom: string | null;
  telephone_contact: string | null;
  adresse_livraison: string | null;
  quantite: number | null;
  taille_choisie: string | null;
  couleur_choisie: string | null;
  montant_total: number | null;
  statut: string;
  created_at: string;
  product?: { titre?: string; images?: string[] | null } | null;
};

export type CatalogueStoriz = {
  products: ProduitStoriz[];
  orders: CommandeStoriz[];
  stats: { totalVolumeAffaires: number; totalNetStoriz: number; totalCommissionsOtelix: number; totalCommandes: number; totalArticlesEnLigne: number };
};

export type FormProduit = {
  titre: string;
  marque: string;
  categorie: string;
  description: string;
  prixInitial: number;
  tailles: string[];
  couleurs: string[];
  images: string[];
  stockDisponible: number;
  isActif: boolean;
};

export function useCatalogueStoriz(actif: boolean) {
  return useQuery({
    queryKey: ["partenaire", "storiz"],
    queryFn: () => api<CatalogueStoriz>("/api/admin/storiz"),
    enabled: actif,
  });
}

export function useActionsStoriz() {
  const queryClient = useQueryClient();
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["partenaire"] });
  const patch = (corps: Record<string, unknown>) => api<{ success?: boolean; message?: string }>("/api/admin/storiz", { method: "PATCH", body: corps });
  return {
    enregistrer: useMutation({
      mutationFn: ({ id, f }: { id?: string; f: FormProduit }) =>
        id
          ? patch({
              action: "update_product",
              productId: id,
              productData: {
                titre: f.titre, marque: f.marque, categorie: f.categorie, description: f.description, prix_initial: f.prixInitial,
                tailles: f.tailles, couleurs: f.couleurs, images: f.images, stock_disponible: f.stockDisponible, is_actif: f.isActif,
              },
            })
          : api("/api/admin/storiz", { method: "POST", body: f }),
      onSuccess: rafraichir,
    }),
    supprimer: useMutation({ mutationFn: (productId: string) => patch({ action: "delete_product", productId }), onSuccess: rafraichir }),
    basculer: useMutation({ mutationFn: (productId: string) => patch({ action: "toggle_product_status", productId }), onSuccess: rafraichir }),
    statutCommande: useMutation({
      mutationFn: ({ orderId, newStatus }: { orderId: string; newStatus: string }) => patch({ action: "update_order_status", orderId, newStatus }),
      onSuccess: rafraichir,
    }),
  };
}

/* ───────────────────────── Catalogue Limobilié ───────────────────────── */

export type BienImmobilier = {
  id: string;
  titre: string;
  type_bien: string;
  type_transaction: string;
  prix: number;
  superficie: number | null;
  ville: string | null;
  quartier: string | null;
  adresse: string | null;
  chambres: number | null;
  documentation: string | null;
  description: string | null;
  images: string[] | null;
  is_actif: boolean;
};

export type CatalogueImmobilier = {
  biens: BienImmobilier[];
  demandes: PartenaireDemande[];
  stats: { totalBiens: number; totalBiensActifs: number; totalDemandes: number; demandesNouvelles: number };
};

export type FormBien = {
  titre: string;
  typeBien: string;
  typeTransaction: string;
  prix: number;
  superficie: string | null;
  ville: string;
  quartier: string;
  adresse: string;
  chambres: string | null;
  documentation: string;
  description: string;
  images: string[];
  isActif: boolean;
};

export function useCatalogueImmobilier(actif: boolean) {
  return useQuery({
    queryKey: ["partenaire", "immobilier"],
    queryFn: () => api<CatalogueImmobilier>("/api/admin/immobilier"),
    enabled: actif,
  });
}

export function useActionsImmobilier() {
  const queryClient = useQueryClient();
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["partenaire"] });
  const patch = (corps: Record<string, unknown>) => api<{ success?: boolean; message?: string }>("/api/admin/immobilier", { method: "PATCH", body: corps });
  return {
    enregistrer: useMutation({
      mutationFn: ({ id, f }: { id?: string; f: FormBien }) =>
        id
          ? patch({
              action: "update_bien",
              bienId: id,
              bienData: {
                titre: f.titre, type_bien: f.typeBien, type_transaction: f.typeTransaction, prix: f.prix, superficie: f.superficie,
                ville: f.ville, quartier: f.quartier, adresse: f.adresse, chambres: f.chambres, documentation: f.documentation,
                description: f.description, images: f.images, is_actif: f.isActif,
              },
            })
          : api("/api/admin/immobilier", { method: "POST", body: f }),
      onSuccess: rafraichir,
    }),
    supprimer: useMutation({ mutationFn: (bienId: string) => patch({ action: "delete_bien", bienId }), onSuccess: rafraichir }),
    basculer: useMutation({ mutationFn: (bienId: string) => patch({ action: "toggle_bien_status", bienId }), onSuccess: rafraichir }),
    statutDemande: useMutation({
      mutationFn: ({ demandeId, newStatus }: { demandeId: string; newStatus: string }) => patch({ action: "update_demande_status", demandeId, newStatus }),
      onSuccess: rafraichir,
    }),
  };
}

/**
 * Photo d'un bien : même dossier que ImmobilierManager du site
 * (hotel-images/immobilier/…), envoyée avec la session du partenaire.
 * Renvoie l'URL publique, ou null si l'utilisateur annule.
 */
export async function choisirPhotoBien(source: "galerie" | "camera"): Promise<string | null> {
  const perm = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new ApiError(source === "camera" ? "Autorisez l'accès à l'appareil photo." : "Autorisez l'accès à vos photos.", 0);
  const r = source === "camera"
    ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.85 })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  if (a.fileSize && a.fileSize > 10 * 1024 * 1024) throw new ApiError("Image trop volumineuse (10 Mo maximum).", 0);
  const type = a.mimeType || "image/jpeg";
  const ext = type.split("/")[1] || "jpg";
  const chemin = `immobilier/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const octets = await (await fetch(a.uri)).arrayBuffer();
  const { error } = await supabase.storage.from("hotel-images").upload(chemin, octets, { contentType: type, upsert: true });
  if (error) throw new Error(error.message || "Erreur upload");
  return supabase.storage.from("hotel-images").getPublicUrl(chemin).data.publicUrl;
}

/* ───────────────────────── Catalogue OTELIX ───────────────────────── */

export type VideoOtelix = {
  id: string;
  video_url: string;
  caption: string | null;
  duration_seconds: number | null;
  status: string;
  created_at: string;
  likes: number;
  views: number;
};

export type CatalogueOtelix = {
  partner: { id: string; nom: string } | null;
  videos: VideoOtelix[];
  stats: { totalVideos: number; videosActives: number; totalViews: number; totalLikes: number; totalComments: number; totalFavorites: number };
};

export function useCatalogueOtelix(actif: boolean) {
  return useQuery({
    queryKey: ["partenaire", "otelix"],
    queryFn: () => api<CatalogueOtelix>("/api/superadmin/otelix"),
    enabled: actif,
  });
}

export function useActionsOtelix() {
  const queryClient = useQueryClient();
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["partenaire"] });
  const patch = (action: string, videoId: string) => api("/api/superadmin/otelix", { method: "PATCH", body: { action, videoId } });
  return {
    basculer: useMutation({ mutationFn: (videoId: string) => patch("toggle_video_status", videoId), onSuccess: rafraichir }),
    supprimer: useMutation({ mutationFn: (videoId: string) => patch("delete_video", videoId), onSuccess: rafraichir }),
  };
}

/* ───────────────────────── Favoris ───────────────────────── */

export type FavoriPartenaire = {
  id: string;
  hotel_id: string | null;
  partner_id: string | null;
  hotels: { id: string; nom: string; ville: string | null; pays: string | null; cover_url: string | null; etoiles: number | null; chambres: { tarif_nuit: number | null }[] | null } | null;
  partenaires: { id: string; nom: string; logo_url: string | null; lien: string | null; is_platform: boolean | null } | null;
};

export type FavorisPartenaire = {
  mesFavoris: FavoriPartenaire[];
  recus: { id: string; createdAt: string; membre: boolean }[];
  recusCount: number;
};

/** GET /api/compte/favoris (page web /partenaire/favoris). */
export function useFavorisPartenaire() {
  return useQuery({
    queryKey: ["partenaire", "favoris"],
    queryFn: () => api<FavorisPartenaire>("/api/compte/favoris"),
  });
}

/** Retire un favori : POST /api/feed/favorites { action: "unsave" }. */
export function useRetirerFavori() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (f: FavoriPartenaire) =>
      api("/api/feed/favorites", {
        method: "POST",
        body: f.partner_id ? { partnerId: f.partner_id, action: "unsave" } : { hotelId: f.hotel_id, action: "unsave" },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["partenaire", "favoris"] }),
  });
}
