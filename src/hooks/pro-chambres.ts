import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type * as ImagePicker from "expo-image-picker";
import { api, apiEnvoyerImage } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import type { StatutChambre } from "./pro";

/**
 * Création, modification et suppression d'une chambre — mêmes routes que
 * web/app/admin/chambres : /api/admin/chambres (POST ajout, PATCH
 * modification, DELETE suppression ; limite de chambres du plan et journal
 * d'activité gérés par le serveur) et /api/hotel/upload pour les photos.
 */
export type FormChambre = {
  numero: string;
  type: string;
  etage: number;
  capacite: number;
  surface: number | null;
  tarif_nuit: number;
  tarif_mensuel: number | null;
  tarif_heure: number | null;
  statut: StatutChambre;
  lits: string;
  features: string[];
  description: string;
  photo_url: string | null;
  gallery: string[];
  tagline: string;
  highlights: string[];
};

export const FORM_VIDE: FormChambre = {
  numero: "", type: "", etage: 1, capacite: 2, surface: null,
  tarif_nuit: 0, tarif_mensuel: null, tarif_heure: null, statut: "libre",
  lits: "", features: [], description: "", photo_url: null, gallery: [],
  tagline: "", highlights: [],
};

type LigneChambre = {
  numero: string; type: string; etage: number | null; capacite: number | null; surface: number | null;
  tarif_nuit: number | null; tarif_mensuel: number | null; tarif_heure: number | null; statut: StatutChambre;
  lits: string | null; features: string[] | null; description: string | null;
  photo_url: string | null; gallery: string[] | null; tagline?: string | null; highlights?: string[] | null;
};

/** Fiche complète d'une chambre (colonnes lues comme la page du site : select *). */
export function useFicheChambre(id: string | undefined) {
  return useQuery({
    queryKey: ["pro", "chambre", id],
    enabled: Boolean(id),
    queryFn: async (): Promise<FormChambre> => {
      const { data, error } = await supabase.from("chambres").select("*").eq("id", id!).maybeSingle();
      if (error || !data) throw new Error("Chambre introuvable.");
      const c = data as LigneChambre;
      return {
        numero: c.numero,
        type: (c.type ?? "").replace(/_/g, " "),
        etage: c.etage ?? 1,
        capacite: c.capacite ?? 2,
        surface: c.surface ?? null,
        tarif_nuit: c.tarif_nuit ?? 0,
        tarif_mensuel: c.tarif_mensuel ?? null,
        tarif_heure: c.tarif_heure ?? null,
        statut: c.statut,
        lits: c.lits ?? "",
        features: c.features ?? [],
        description: c.description ?? "",
        photo_url: c.photo_url ?? null,
        gallery: c.gallery ?? [],
        tagline: c.tagline ?? "",
        highlights: c.highlights ?? [],
      };
    },
  });
}

/** Corps envoyé à l'API — même normalisation que handleSave() du site. */
function corps(f: FormChambre) {
  return {
    numero: f.numero.trim(),
    type: f.type.trim().toLowerCase().replace(/\s+/g, "_") || "standard",
    etage: f.etage,
    capacite: f.capacite,
    surface: f.surface || null,
    tarif_nuit: f.tarif_nuit,
    tarif_mensuel: f.tarif_mensuel,
    tarif_heure: f.tarif_heure,
    statut: f.statut,
    lits: f.lits.trim() || null,
    features: f.features,
    description: f.description || null,
    photo_url: f.photo_url || null,
    gallery: f.gallery.filter(Boolean),
    tagline: f.tagline.trim() || null,
    highlights: f.highlights.filter(Boolean),
  };
}

function useInvalider(hotelId: string | null) {
  const qc = useQueryClient();
  return (id?: string) => {
    void qc.invalidateQueries({ queryKey: ["pro", "chambres", hotelId] });
    void qc.invalidateQueries({ queryKey: ["pro", "hotel", hotelId] });
    if (id) void qc.invalidateQueries({ queryKey: ["pro", "chambre", id] });
  };
}

export function useEnregistrerChambre(hotelId: string | null) {
  const invalider = useInvalider(hotelId);
  return useMutation({
    mutationFn: ({ id, form }: { id?: string; form: FormChambre }) =>
      id
        ? api("/api/admin/chambres", { method: "PATCH", body: { id, ...corps(form) } })
        : api("/api/admin/chambres", { method: "POST", body: corps(form) }),
    onSuccess: (_d, v) => invalider(v.id),
  });
}

/** Le serveur refuse la suppression d'une chambre liée à des réservations. */
export function useSupprimerChambre(hotelId: string | null) {
  const invalider = useInvalider(hotelId);
  return useMutation({
    mutationFn: (id: string) => api("/api/admin/chambres", { method: "DELETE", body: { id } }),
    onSuccess: (_d, id) => invalider(id),
  });
}

/** Envoi d'une photo de chambre (même chemin de stockage que l'ImageUpload du site). */
export async function envoyerPhotoChambre(hotelId: string, numero: string, suffixe: string, image: ImagePicker.ImagePickerAsset): Promise<string> {
  const propre = (numero.trim() || "new").replace(/[^a-zA-Z0-9_-]/g, "-");
  const storagePath = `hotels/${hotelId}/chambres/chambre-${propre}-${suffixe}-${Date.now()}.jpg`;
  const r = await apiEnvoyerImage<{ url?: string; error?: string }>("/api/hotel/upload", image, { hotelId, type: "chambre", storagePath });
  if (!r.url) throw new Error(r.error || "Envoi de la photo impossible.");
  return r.url;
}
