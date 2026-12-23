/**
 * Taxonomie officielle des Catégories et Types d'Établissements OTELIX
 * Chaque catégorie possède son identité visuelle distincte (couleur thématique, icône, description).
 */

export interface EtablissementType {
  id: string;
  label: string;
  labelEn: string;
  icon: string;
  aliases?: string[];
}

export interface EtablissementCategorie {
  id: string;
  label: string;
  labelEn: string;
  allLabel: string;
  allLabelEn: string;
  icon: string;
  desc: string;
  descEn: string;
  /** Couleurs thématiques */
  color: string;        // Teinte principale
  colorHover: string;   // Hover foncé
  bgLight: string;      // Fond clair teinté
  bgBadge: string;      // Fond de badge sur fond sombre
  border: string;       // Bordure douce
  types: EtablissementType[];
}

export const CATEGORIES_ETABLISSEMENTS: EtablissementCategorie[] = [
  {
    id: "hotel",
    label: "Hôtel",
    labelEn: "Hotel",
    allLabel: "Tous les hôtels",
    allLabelEn: "All hotels",
    icon: "hotel",
    desc: "Hôtels de tourisme, hébergement complet et services hôteliers",
    descEn: "Tourist hotels, full accommodation and hotel services",
    color: "#E5000A",
    colorHover: "#b90008",
    bgLight: "#FEF2F2",
    bgBadge: "rgba(229,0,10,0.18)",
    border: "rgba(229,0,10,0.35)",
    types: [
      { id: "hotel_economique", label: "Hôtels économiques", labelEn: "Budget Hotels", icon: "savings", aliases: ["Économique", "Hôtel économique"] },
      { id: "hotel_business", label: "Hôtels d'affaires", labelEn: "Business Hotels", icon: "business_center", aliases: ["Business", "Affaires", "Hôtel Business"] },
      { id: "hotel_luxe", label: "Hôtels de luxe", labelEn: "Luxury Hotels", icon: "diamond", aliases: ["Luxe", "Hôtel Luxe", "Hôtel de luxe"] },
    ],
  },
  {
    id: "residence",
    label: "Résidence",
    labelEn: "Residence",
    allLabel: "Toutes les résidences",
    allLabelEn: "All residences",
    icon: "apartment",
    desc: "Résidences hôtelières et appart'hôtels avec services",
    descEn: "Serviced residences and aparthotels",
    color: "#2563EB",
    colorHover: "#1d4ed8",
    bgLight: "#EFF6FF",
    bgBadge: "rgba(37,99,235,0.18)",
    border: "rgba(37,99,235,0.35)",
    types: [
      { id: "residence_hoteliere", label: "Résidences hôtelières", labelEn: "Serviced Residences", icon: "domain", aliases: ["Résidence", "Résidence hôtelière"] },
      { id: "apparthotel", label: "Appart'hôtels", labelEn: "Aparthotels", icon: "home_work", aliases: ["Apparthotel", "Appart-hôtel"] },
    ],
  },
  {
    id: "location_meublee",
    label: "Location meublée",
    labelEn: "Furnished Rental",
    allLabel: "Toutes les locations meublées",
    allLabelEn: "All furnished rentals",
    icon: "chair",
    desc: "Studios, appartements et maisons prêts à vivre",
    descEn: "Ready-to-live studios, apartments and houses",
    color: "#D97706",
    colorHover: "#b45309",
    bgLight: "#FFFBEB",
    bgBadge: "rgba(217,119,6,0.18)",
    border: "rgba(217,119,6,0.35)",
    types: [
      { id: "studio", label: "Studios", labelEn: "Studios", icon: "single_bed", aliases: ["Studio"] },
      { id: "appartement", label: "Appartements", labelEn: "Apartments", icon: "door_front", aliases: ["Appartement"] },
      { id: "maison", label: "Maisons", labelEn: "Houses", icon: "cottage", aliases: ["Maison"] },
    ],
  },
  {
    id: "villas",
    label: "Villas",
    labelEn: "Villas",
    allLabel: "Toutes les villas",
    allLabelEn: "All villas",
    icon: "villa",
    desc: "Villas privées, propriétés d'exception et maisons de vacances",
    descEn: "Private villas, prestige properties and holiday homes",
    color: "#C9943A",
    colorHover: "#a16207",
    bgLight: "#FDF8ED",
    bgBadge: "rgba(201,148,58,0.22)",
    border: "rgba(201,148,58,0.40)",
    types: [
      { id: "villa_privee", label: "Villas privées", labelEn: "Private Villas", icon: "pool", aliases: ["Villa", "Villa privée", "Villas"] },
      { id: "maison_vacances", label: "Maisons de vacances", labelEn: "Holiday Homes", icon: "beach_access", aliases: ["Maison de vacances"] },
    ],
  },
  {
    id: "hebergement_touristique",
    label: "Hébergements touristiques",
    labelEn: "Tourist Lodgings",
    allLabel: "Tous les hébergements touristiques",
    allLabelEn: "All tourist accommodations",
    icon: "travel_explore",
    desc: "Auberges, gîtes conviviaux et chambres d'hôtes",
    descEn: "Friendly hostels, guesthouses and bed & breakfasts",
    color: "#E11D48",
    colorHover: "#be123c",
    bgLight: "#FFF1F2",
    bgBadge: "rgba(225,29,72,0.18)",
    border: "rgba(225,29,72,0.35)",
    types: [
      { id: "auberge", label: "Auberges", labelEn: "Hostels", icon: "night_shelter", aliases: ["Auberge", "Auberge de jeunesse"] },
      { id: "chambre_hotes_gite", label: "Chambres d'hôtes & Gîtes", labelEn: "B&B / Gîtes", icon: "bed", aliases: ["Chambre d'hôtes", "Gîte", "Gîtes"] },
    ],
  },
  {
    id: "sejour_loisirs",
    label: "Séjours de loisirs",
    labelEn: "Leisure Resorts",
    allLabel: "Tous les séjours de loisirs",
    allLabelEn: "All leisure resorts",
    icon: "festival",
    desc: "Resorts tout compris, complexes détente et villages de vacances",
    descEn: "All-inclusive resorts, wellness retreats and holiday parks",
    color: "#8B5CF6",
    colorHover: "#6d28d9",
    bgLight: "#F5F3FF",
    bgBadge: "rgba(139,92,246,0.18)",
    border: "rgba(139,92,246,0.35)",
    types: [
      { id: "resort", label: "Resorts", labelEn: "Resorts", icon: "spa", aliases: ["Resort", "Complexe hôtelier"] },
      { id: "village_vacances", label: "Villages de vacances", labelEn: "Holiday Villages", icon: "tour", aliases: ["Village de vacances"] },
    ],
  },
  {
    id: "hebergement_nature",
    label: "Hébergements nature",
    labelEn: "Nature Lodges",
    allLabel: "Tous les hébergements nature",
    allLabelEn: "All nature lodges",
    icon: "forest",
    desc: "Écolodges, campings et bungalows au cœur de la nature",
    descEn: "Ecolodges, campsites and bungalows surrounded by nature",
    color: "#059669",
    colorHover: "#047857",
    bgLight: "#ECFDF5",
    bgBadge: "rgba(5,150,105,0.18)",
    border: "rgba(5,150,105,0.35)",
    types: [
      { id: "ecolodge", label: "Écolodges", labelEn: "Ecolodges", icon: "nature_people", aliases: ["Ecolodge", "Écolodge"] },
      { id: "camping", label: "Campings", labelEn: "Campsites", icon: "camping", aliases: ["Camping"] },
      { id: "bungalow", label: "Bungalows", labelEn: "Bungalows", icon: "cabin", aliases: ["Bungalow"] },
    ],
  },
  {
    id: "hebergement_atypique",
    label: "Hébergements atypiques",
    labelEn: "Unique Stays",
    allLabel: "Tous les hébergements atypiques",
    allLabelEn: "All unique stays",
    icon: "sailing",
    desc: "Bateaux, péniches et logements insolites sur l'eau ou sur terre",
    descEn: "Boats, houseboats and unusual stays on water or land",
    color: "#0891B2",
    colorHover: "#0e7490",
    bgLight: "#ECFEFF",
    bgBadge: "rgba(8,145,178,0.18)",
    border: "rgba(8,145,178,0.35)",
    types: [
      { id: "bateau", label: "Bateaux", labelEn: "Boats", icon: "directions_boat", aliases: ["Bateau"] },
      { id: "peniche", label: "Péniches", labelEn: "Houseboats", icon: "sailing", aliases: ["Péniche"] },
      { id: "autre_atypique", label: "Autres hébergements atypiques", labelEn: "Other Unique Stays", icon: "auto_awesome", aliases: ["Autres logements atypiques", "Logement insolite"] },
    ],
  },
];

/** Normalise une chaîne pour comparaison insensible aux accents / casse / tirets */
function normalizeStr(str: string): string {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/** Retrouve la catégorie par son identifiant ou libellé */
export function getCategoryById(id: string): EtablissementCategorie | undefined {
  if (!id) return undefined;
  const n = normalizeStr(id);
  return CATEGORIES_ETABLISSEMENTS.find(
    (c) =>
      normalizeStr(c.id) === n ||
      normalizeStr(c.label) === n ||
      normalizeStr(c.labelEn) === n ||
      normalizeStr(c.allLabel) === n ||
      normalizeStr(c.allLabelEn) === n
  );
}

/** Retrouve la catégorie et le type à partir d'un type (id ou libellé) */
export function findTypeAndCategory(typeOrId: string | null | undefined): {
  categorie: EtablissementCategorie;
  type: EtablissementType;
} | null {
  if (!typeOrId) return null;
  const n = normalizeStr(typeOrId);

  for (const cat of CATEGORIES_ETABLISSEMENTS) {
    for (const t of cat.types) {
      if (
        normalizeStr(t.id) === n ||
        normalizeStr(t.label) === n ||
        normalizeStr(t.labelEn) === n ||
        (t.aliases && t.aliases.some((a) => normalizeStr(a) === n))
      ) {
        return { categorie: cat, type: t };
      }
    }
  }

  // Fallback partiel (ex: "hotel" -> categorie "hotel", type par défaut "Hôtel")
  for (const cat of CATEGORIES_ETABLISSEMENTS) {
    if (
      normalizeStr(cat.id) === n ||
      normalizeStr(cat.label) === n ||
      normalizeStr(cat.allLabel) === n
    ) {
      return {
        categorie: cat,
        type: { id: cat.id, label: cat.label, labelEn: cat.labelEn, icon: cat.icon },
      };
    }
  }

  return null;
}

export interface TypeBadgeInfo {
  label: string;
  categoryLabel: string;
  icon: string;
  color: string;
  bgLight: string;
  bgBadge: string;
  border: string;
}

/**
 * Retourne les styles et libellés complets pour afficher le badge thématique à côté du nom de l'établissement
 */
export function getTypeBadgeInfo(
  typeOrId: string | null | undefined,
  categorieIdOrName?: string | null | undefined,
  lang: "fr" | "en" = "fr"
): TypeBadgeInfo {
  const match = findTypeAndCategory(typeOrId);

  if (match) {
    return {
      label: lang === "en" ? match.type.labelEn : match.type.label,
      categoryLabel: lang === "en" ? match.categorie.labelEn : match.categorie.label,
      icon: match.type.icon,
      color: match.categorie.color,
      bgLight: match.categorie.bgLight,
      bgBadge: match.categorie.bgBadge,
      border: match.categorie.border,
    };
  }

  // Si on a au moins la catégorie
  if (categorieIdOrName) {
    const cat = getCategoryById(categorieIdOrName);
    if (cat) {
      return {
        label: typeOrId || (lang === "en" ? cat.labelEn : cat.label),
        categoryLabel: lang === "en" ? cat.labelEn : cat.label,
        icon: cat.icon,
        color: cat.color,
        bgLight: cat.bgLight,
        bgBadge: cat.bgBadge,
        border: cat.border,
      };
    }
  }

  // Fallback élégant par défaut (Hôtel classique)
  const defaultCat = CATEGORIES_ETABLISSEMENTS[0];
  return {
    label: typeOrId || (lang === "en" ? "Hotel" : "Hôtel"),
    categoryLabel: lang === "en" ? defaultCat.labelEn : defaultCat.label,
    icon: defaultCat.icon,
    color: defaultCat.color,
    bgLight: defaultCat.bgLight,
    bgBadge: defaultCat.bgBadge,
    border: defaultCat.border,
  };
}
