import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/AuthProvider";

/**
 * Espace responsable commercial — consultation seule des hôtels
 * (/api/responsable-commercial/hotels…, garde requireCommercialOversight :
 * superadmin ou responsable commercial).
 */

export type HotelListeRC = {
  id: string;
  nom: string;
  ville: string | null;
  pays: string | null;
  logo_url: string | null;
  statut: string | null;
  plan: string | null;
  nb_chambres: number | null;
};

export type HotelRC = {
  id: string;
  nom: string;
  ville: string | null;
  pays: string | null;
  adresse: string | null;
  quartier: string | null;
  telephone: string | null;
  email: string | null;
  nb_chambres: number | null;
  plan: string | null;
  statut: string | null;
  logo_url: string | null;
  cover_url: string | null;
  description: string | null;
  description_longue: string | null;
  type_etablissement: string | null;
  etoiles: number | null;
  features: string[] | null;
  gallery: string[] | null;
  latitude: number | null;
  longitude: number | null;
  operateur_paiement: string | null;
};

export type StatsHotelRC = { nbChambres: number; nbReservations: number; caCeMois: number };

export type ChambreRC = {
  id: string;
  numero: string;
  type: string;
  etage: number;
  statut: "libre" | "occupee" | "reservee" | "nettoyage" | "maintenance";
  tarif_nuit: number;
  tarif_mensuel: number | null;
  tarif_heure: number | null;
  capacite: number;
  surface: number | null;
  lits: string | null;
  features: string[] | null;
  description: string | null;
  photo_url: string | null;
  tagline: string | null;
};

export type ReservationRC = {
  id: string;
  date_arrivee: string;
  date_depart: string;
  montant_total: number;
  statut: string;
  statut_paiement: string | null;
  canal: string | null;
  notes?: string | null;
  mode_facturation?: string | null;
  moyen_paiement?: string | null;
  geniuspay_reference?: string | null;
  updated_at?: string | null;
  created_at: string;
  chambres: { numero: string; type: string } | null;
  clients: { nom: string; prenom: string; telephone: string | null; email?: string | null; tier?: string } | null;
};

export function useHotelsRC() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["responsable-commercial", "hotels", userId],
    enabled: Boolean(userId),
    queryFn: async () => (await api<{ hotels?: HotelListeRC[] }>("/api/responsable-commercial/hotels")).hotels ?? [],
  });
}

export function useHotelRC(id: string | undefined) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["responsable-commercial", "hotel", id, userId],
    enabled: Boolean(userId && id),
    queryFn: () => api<{ hotel: HotelRC; stats: StatsHotelRC }>(`/api/responsable-commercial/hotels/${id}`),
  });
}

export function useChambresRC(id: string | undefined) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["responsable-commercial", "chambres", id, userId],
    enabled: Boolean(userId && id),
    queryFn: async () => (await api<{ chambres?: ChambreRC[] }>(`/api/responsable-commercial/hotels/${id}/chambres`)).chambres ?? [],
  });
}

export function useReservationsRC(id: string | undefined) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["responsable-commercial", "reservations", id, userId],
    enabled: Boolean(userId && id),
    queryFn: async () =>
      (await api<{ reservations?: ReservationRC[] }>(`/api/responsable-commercial/hotels/${id}/reservations`)).reservations ?? [],
  });
}

/* ── Hôtel sélectionné (SelectedHotelProvider + localStorage du web) ── */

export type HotelSelectionRC = { id: string; nom: string; ville: string | null; pays: string | null; logo_url: string | null };

const CLE = "otelix_rc_selected_hotel";
let selection: HotelSelectionRC | null = null;
let charge = false;
const abonnes = new Set<() => void>();
const notifier = () => abonnes.forEach((f) => f());

function chargerSelection() {
  if (charge) return;
  charge = true;
  AsyncStorage.getItem(CLE)
    .then((v) => {
      if (!v) return;
      const h = JSON.parse(v) as HotelSelectionRC;
      if (h?.id && h?.nom) {
        selection = h;
        notifier();
      }
    })
    .catch(() => {});
}

export function choisirHotelRC(h: HotelSelectionRC | null) {
  selection = h;
  notifier();
  (h ? AsyncStorage.setItem(CLE, JSON.stringify(h)) : AsyncStorage.removeItem(CLE)).catch(() => {});
}

export function useHotelSelectionneRC(): HotelSelectionRC | null {
  useEffect(chargerSelection, []);
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => selection,
  );
}

/* ── Libellés (lib/hotels-data.ts et pages hotel/* du web) ── */

export const STATUT_HOTEL_RC: Record<string, string> = {
  actif: "Actif",
  suspendu: "Suspendu",
  essai: "Essai",
  en_attente_validation: "En attente de validation",
  rejete: "Rejeté",
};

export const OPERATEUR_RC: Record<string, string> = { wave: "Wave", orange: "Orange Money", moov: "Moov Money", mtn: "MTN MoMo" };

export const EQUIPEMENTS_HOTEL: Record<string, string> = {
  spa: "Spa & Bien-être",
  pool: "Piscine",
  restaurant: "Restaurant",
  gym: "Fitness center",
  conference: "Salles de conférence",
  parking: "Parking privé",
  bar: "Bar & Lounge",
  airport: "Navette aéroport",
  kids: "Club enfants",
  laundry: "Blanchisserie",
};

export const EQUIPEMENTS_CHAMBRE: Record<string, string> = {
  wifi: "Wi-Fi gratuit",
  tv: "TV satellite",
  ac: "Climatisation",
  fan: "Ventilateur",
  bathtub: "Baignoire",
  shower: "Douche à l'italienne",
  jacuzzi: "Jacuzzi / bain à remous",
  hairdryer: "Sèche-cheveux",
  lounge: "Salon séparé",
  balcony: "Balcon / terrasse",
  workspace: "Espace bureau",
  sea_view: "Vue mer / lagune",
  garden_view: "Vue jardin",
  city_view: "Vue sur la ville",
  minibar: "Minibar",
  kitchenette: "Kitchenette",
  coffee: "Machine à café / thé",
  breakfast: "Petit-déj. inclus",
  pool_access: "Accès piscine privé",
  safe: "Coffre-fort",
  kids: "Espace enfants",
  iron: "Fer à repasser",
};

/** Libellé d'un équipement, y compris ceux saisis par l'hôtel (« custom:… »). */
export function libelleEquipement(cle: string, carte: Record<string, string>): string {
  return cle.startsWith("custom:") ? cle.slice(7) : carte[cle] ?? cle;
}
