/**
 * Design OTELIX — mêmes valeurs que le web (app/globals.css @theme,
 * lib/design-tokens.ts et les classes des composants feed/hôtels).
 */
export const colors = {
  black: "#000000",
  /** Fond des espaces voyageur (app/client/layout.tsx). */
  background: "#0B0C10",
  /** Barres et tiroirs (MobileNav). */
  surface: "#10121A",
  /** Boutons secondaires de la fiche hôtel. */
  card: "#1a1b24",
  cardPressed: "#222430",
  skeleton: "#1a1a1e",

  otelixRed: "#E5000A",
  otelixRedDark: "#9B0007",
  /** Bouton « + » Média (FeedBottomNav). */
  mediaRed: "#e50914",
  /** Cœur actif (VideoActions). */
  likeRed: "#ff2b3e",
  /** Pastille « + » d'abonnement (VideoActions). */
  subscribeRed: "#fe2c55",
  hospitalityGold: "#C9943A",
  verified: "#22c55e",
  success: "#10B981",
  error: "#ba1a1a",
  amber: "#fcd34d",

  white: "#FFFFFF",
  white95: "rgba(255,255,255,0.95)",
  white85: "rgba(255,255,255,0.85)",
  white70: "rgba(255,255,255,0.70)",
  white60: "rgba(255,255,255,0.60)",
  white50: "rgba(255,255,255,0.50)",
  white20: "rgba(255,255,255,0.20)",
  white15: "rgba(255,255,255,0.15)",
  white10: "rgba(255,255,255,0.10)",
  white08: "rgba(255,255,255,0.08)",
  overlay: "rgba(6,6,10,0.92)",
} as const;

/** Polices du web : Syne (titres, onglets) et Inter (texte courant). */
export const fonts = {
  syneBold: "Syne_700Bold",
  syneExtraBold: "Syne_800ExtraBold",
  inter: "Inter_400Regular",
  interMedium: "Inter_500Medium",
  interSemiBold: "Inter_600SemiBold",
  interBold: "Inter_700Bold",
} as const;

/** Ombre portée du texte sur les vidéos (drop-shadow du web). */
export const textShadow = {
  textShadowColor: "rgba(0,0,0,0.9)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 3,
} as const;

export const TAB_BAR_HEIGHT = 64;
