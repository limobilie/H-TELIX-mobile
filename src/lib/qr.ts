import { API_URL } from "@/lib/config";

/**
 * Ce que l'appli fait d'un QR code scanné.
 *  - "ecran"   : ouvrir un écran de l'appli ;
 *  - "web"     : ouvrir la page OTELIX dans le navigateur intégré (portail
 *                chambre, check-in sur place… : pages web avec jeton signé) ;
 *  - "inconnu" : contenu qui n'est pas un lien OTELIX — affiché, jamais
 *                ouvert automatiquement (un QR collé par un tiers pourrait
 *                mener vers une fausse page de connexion ou de paiement).
 */
export type ActionQr =
  | { type: "ecran"; href: string; libelle: string }
  | { type: "web"; url: string; libelle: string }
  | { type: "inconnu"; contenu: string };

/** Domaines OTELIX acceptés : celui de l'API, avec ou sans « www. », et otelix.ci. */
function domainesOtelix(): Set<string> {
  const hotes = new Set(["otelix.ci", "www.otelix.ci"]);
  try {
    const h = new URL(API_URL).hostname.toLowerCase();
    hotes.add(h);
    hotes.add(h.startsWith("www.") ? h.slice(4) : `www.${h}`);
  } catch {
    // API_URL invalide : seuls les domaines par défaut.
  }
  return hotes;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function analyserQr(brut: string): ActionQr {
  const contenu = brut.trim();
  let url: URL;
  try {
    url = new URL(contenu);
  } catch {
    return { type: "inconnu", contenu };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { type: "inconnu", contenu };
  if (!domainesOtelix().has(url.hostname.toLowerCase())) return { type: "inconnu", contenu };

  const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const [a, b, c, d] = segments;
  const p = url.searchParams;

  // Écrans de l'appli
  if (a === "hotels" && b && c === "chambres" && d && UUID.test(d)) {
    return { type: "ecran", href: `/chambres/${d}`, libelle: "Chambre" };
  }
  if (a === "hotels" && b) return { type: "ecran", href: `/hotels/${b}`, libelle: "Établissement" };
  if (a === "hotels" && !b) return { type: "ecran", href: "/hotels", libelle: "Établissements" };
  if (a === "voyageurs" && b) return { type: "ecran", href: `/voyageurs/${b}`, libelle: "Profil voyageur" };
  if (a === "live" && b && UUID.test(b)) return { type: "ecran", href: `/lives/${b}`, libelle: "Live" };

  // Dossier d'arrivée (lien de pré-enregistrement signé)
  if (a === "checkin-client" && b && UUID.test(b) && p.get("token")) {
    return {
      type: "ecran",
      href: `/dossier-arrivee?reservation=${encodeURIComponent(b)}&token=${encodeURIComponent(p.get("token")!)}`,
      libelle: "Dossier d'arrivée",
    };
  }
  if (a === "checkin-digital" && p.get("res") && UUID.test(p.get("res")!) && p.get("token")) {
    return {
      type: "ecran",
      href: `/dossier-arrivee?reservation=${encodeURIComponent(p.get("res")!)}&token=${encodeURIComponent(p.get("token")!)}`,
      libelle: "Dossier d'arrivée",
    };
  }

  // Le reste du site OTELIX (portail chambre, check-in sur place, départ,
  // vidéo partagée, parrainage…) : page web officielle.
  const libelles: Record<string, string> = {
    "room-service": "Services de la chambre",
    chambre: "Services de la chambre",
    "checkin-digital": "Arrivée à l'hôtel",
    checkin: "Arrivée à l'hôtel",
    "checkout-scan": "Départ de l'hôtel",
    v: "Vidéo",
    r: "Invitation OTELIX",
  };
  return { type: "web", url: url.toString(), libelle: libelles[a ?? ""] ?? "Page OTELIX" };
}
