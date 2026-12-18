import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import type { IconName } from "@/components/ui/Icon";
import { ApiError, api, apiEnvoyerImage } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useTempsReel } from "./pro";

/**
 * Carte du restaurant (menu_items) et soins du spa (services_spa) — mêmes
 * routes que web/app/admin/restauration et admin/spa : création et
 * modification par /api/admin/menu-items et /api/admin/spa-services (qui
 * remplissent la traduction FR/EN), disponibilité et suppression en direct.
 */

export type TypeCarte = "menu" | "spa";

export type ElementCarte = {
  id: string;
  nom: string;
  description: string | null;
  prix: number;
  categorie: string;
  icon: string | null;
  disponible: boolean;
  photo_url: string | null;
  duree_min?: number | null;
};

export const CONFIG_CARTE: Record<TypeCarte, {
  table: "menu_items" | "services_spa";
  route: string;
  dossier: string;
  categories: string[];
  categorieDefaut: string;
  icones: string[];
  iconeDefaut: string;
  cle: (hotelId: string | null | undefined) => unknown[];
}> = {
  menu: {
    table: "menu_items",
    route: "/api/admin/menu-items",
    dossier: "restaurant",
    categories: ["Entrées", "Plats", "Desserts", "Boissons", "Snacks", "Spéciaux"],
    categorieDefaut: "Plats",
    icones: ["restaurant", "lunch_dining", "local_pizza", "ramen_dining", "cake", "local_cafe", "local_bar", "bakery_dining", "rice_bowl", "set_meal", "fastfood", "liquor", "wine_bar", "emoji_food_beverage", "icecream", "cookie"],
    iconeDefaut: "restaurant",
    cle: (h) => ["pro", "restauration", h],
  },
  spa: {
    table: "services_spa",
    route: "/api/admin/spa-services",
    dossier: "spa",
    categories: ["Massages", "Soins visage", "Soins corps", "Forfaits"],
    categorieDefaut: "Massages",
    icones: ["spa", "self_care", "face_retouching_natural", "hot_tub", "redeem", "hand_gesture", "waving_hand", "healing", "energy_savings_leaf", "diversity_2"],
    iconeDefaut: "spa",
    cle: (h) => ["pro", "spa", h],
  },
};

/**
 * Le web stocke des noms Material Symbols ("lunch_dining") ; l'appli affiche
 * MaterialIcons ("lunch-dining"). Repli si l'icône n'existe pas ici.
 */
export function iconeCarte(nom: string | null | undefined, repli: IconName = "restaurant"): IconName {
  const n = (nom ?? "").replace(/_/g, "-");
  return n in MaterialIcons.glyphMap ? (n as IconName) : repli;
}

export function useSpa(hotelId: string | null | undefined) {
  const cle = CONFIG_CARTE.spa.cle(hotelId);
  useTempsReel(hotelId, ["services_spa"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const { data, error } = await supabase.from("services_spa").select("*").eq("hotel_id", hotelId!).order("categorie").order("nom");
      if (error) throw new Error("Impossible de charger les soins.");
      return (data ?? []) as ElementCarte[];
    },
  });
}

export type FormulaireCarte = {
  nom: string;
  description: string;
  prix: string;
  categorie: string;
  icon: string;
  disponible: boolean;
  photo_url: string | null;
  duree_min: string;
};

export function useActionsCarte(type: TypeCarte, hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  const conf = CONFIG_CARTE[type];
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: conf.cle(hotelId) });

  const enregistrer = useMutation({
    mutationFn: async ({ id, form }: { id?: string; form: FormulaireCarte }) => {
      const prix = Number(form.prix.replace(",", "."));
      if (!form.nom.trim()) throw new Error("Le nom est requis.");
      if (!Number.isFinite(prix) || prix < 0) throw new Error("Prix invalide.");
      const payload: Record<string, unknown> = {
        nom: form.nom.trim(),
        description: form.description.trim() || null,
        prix,
        categorie: form.categorie,
        icon: form.icon,
        disponible: form.disponible,
        photo_url: form.photo_url,
      };
      if (type === "spa") payload.duree_min = Number(form.duree_min) || null;
      await api(conf.route, { method: id ? "PATCH" : "POST", body: id ? { id, ...payload } : payload });
    },
    onSuccess: rafraichir,
  });

  const disponibilite = useMutation({
    mutationFn: async (e: Pick<ElementCarte, "id" | "disponible">) => {
      const { error } = await supabase.from(conf.table).update({ disponible: !e.disponible }).eq("id", e.id);
      if (error) throw new Error(`Échec de la mise à jour de la disponibilité : ${error.message}`);
    },
    onSettled: rafraichir,
  });

  const supprimer = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from(conf.table).delete().eq("id", id);
      if (error) throw new Error(`Échec de la suppression : ${error.message}`);
    },
    onSuccess: rafraichir,
  });

  /** Photo (3 Mo max comme le web), envoyée dans le dossier de l'hôtel. */
  const photo = useMutation({
    mutationFn: async () => {
      if (!hotelId) throw new Error("Établissement introuvable.");
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) throw new ApiError("Autorisez l'accès à vos photos.", 0);
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      if (r.canceled || !r.assets[0]) return null;
      const a = r.assets[0];
      if (a.fileSize && a.fileSize > 3 * 1024 * 1024) throw new ApiError("Max 3 Mo.", 0);
      const res = await apiEnvoyerImage<{ url?: string; error?: string }>("/api/hotel/upload", a, {
        storagePath: `hotels/${hotelId}/${conf.dossier}/${type === "spa" ? "soin" : "menu"}-${Date.now()}.jpg`,
        bucket: "hotel-images",
      });
      if (!res.url) throw new Error(res.error || "Erreur upload");
      return res.url;
    },
  });

  return { enregistrer, disponibilite, supprimer, photo };
}

/**
 * Commande saisie par le personnel pour une chambre (submitRoomService du
 * web) : rattachée à la réservation active de la chambre si elle existe.
 */
export function useCommanderStaff(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ chambreId, lignes, notes }: { chambreId: string; lignes: { nom: string; prix: number; quantite: number }[]; notes: string }) => {
      if (!hotelId) throw new Error("Établissement introuvable.");
      if (!chambreId || !lignes.length) throw new Error("Choisissez une chambre et au moins un plat.");
      const { data: resa } = await supabase
        .from("reservations")
        .select("id")
        .eq("chambre_id", chambreId)
        .in("statut", ["confirmee", "en_cours", "check_in"])
        .order("date_arrivee", { ascending: false })
        .limit(1)
        .maybeSingle();
      const { error } = await supabase.from("commandes_room_service").insert({
        hotel_id: hotelId,
        chambre_id: chambreId,
        reservation_id: (resa as { id: string } | null)?.id ?? null,
        items: lignes,
        montant_total: lignes.reduce((s, l) => s + l.prix * l.quantite, 0),
        statut: "en_attente",
        notes: notes.trim() || null,
      });
      if (error) throw new Error("Erreur lors de l'envoi de la commande.");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pro", "restauration", hotelId] }),
  });
}
