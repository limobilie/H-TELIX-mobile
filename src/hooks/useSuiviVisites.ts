import { usePathname } from "expo-router";
import { useEffect } from "react";
import { API_URL } from "@/lib/config";

/**
 * Compteur de visites du tableau de bord superadmin — port de
 * web/components/VisitTracker.tsx (POST /api/track-visit, une visite par
 * écran ouvert). Comme le web, seuls les écrans publics comptent (flux,
 * hôtels, chambres, réservation, lives, profils publics), pas l'espace
 * personnel. Le chemin est préfixé « app: » pour distinguer l'appli du site.
 */
const PUBLICS = [/^\/$/, /^\/hotels(\/|$)/, /^\/chambres\//, /^\/reservation$/, /^\/lives(\/|$)/, /^\/voyageurs\//, /^\/partenaires\//];

export function useSuiviVisites() {
  const chemin = usePathname();
  useEffect(() => {
    if (!PUBLICS.some((re) => re.test(chemin))) return;
    fetch(`${API_URL}/api/track-visit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chemin: `app:${chemin}`.slice(0, 200) }),
    }).catch(() => {});
  }, [chemin]);
}
