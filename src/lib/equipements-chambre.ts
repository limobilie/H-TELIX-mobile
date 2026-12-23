/**
 * Équipements d'une chambre — copie de ROOM_FEATURE_META
 * (web/lib/hotels-data.ts). Icônes au format Material Symbols du site,
 * converties à l'affichage par iconeMaterial().
 */
export const EQUIPEMENTS_CHAMBRE: Record<string, { icon: string; label: string }> = {
  wifi: { icon: "wifi", label: "Wi-Fi gratuit" },
  tv: { icon: "tv", label: "TV satellite" },
  ac: { icon: "ac_unit", label: "Climatisation" },
  fan: { icon: "mode_fan", label: "Ventilateur" },
  bathtub: { icon: "bathtub", label: "Baignoire" },
  shower: { icon: "shower", label: "Douche à l'italienne" },
  jacuzzi: { icon: "hot_tub", label: "Jacuzzi / bain à remous" },
  hairdryer: { icon: "air", label: "Sèche-cheveux" },
  lounge: { icon: "weekend", label: "Salon séparé" },
  balcony: { icon: "balcony", label: "Balcon / terrasse" },
  workspace: { icon: "desk", label: "Espace bureau" },
  sea_view: { icon: "waves", label: "Vue mer / lagune" },
  garden_view: { icon: "park", label: "Vue jardin" },
  city_view: { icon: "location_city", label: "Vue sur la ville" },
  minibar: { icon: "liquor", label: "Minibar" },
  kitchenette: { icon: "kitchen", label: "Kitchenette" },
  coffee: { icon: "coffee_maker", label: "Machine à café / thé" },
  breakfast: { icon: "free_breakfast", label: "Petit-déj. inclus" },
  pool_access: { icon: "pool", label: "Accès piscine privé" },
  safe: { icon: "lock", label: "Coffre-fort" },
  kids: { icon: "child_care", label: "Espace enfants" },
  iron: { icon: "iron", label: "Fer à repasser" },
};
