/**
 * Correspondance entre les liens du site OTELIX (partage, parrainage…) et les
 * écrans de l'appli. Utilisée par le scanner de QR codes (src/lib/qr.ts) et
 * par l'ouverture de liens otelix://… (src/app/+native-intent.tsx).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function estUuid(v: string | null | undefined): v is string {
  return typeof v === "string" && UUID.test(v);
}

/** Code de parrainage (ou nom d'utilisateur du parrain) : même format que le serveur. */
export function codeParrainageValide(v: string | null | undefined): string | null {
  const code = String(v ?? "").trim().toUpperCase();
  return /^[A-Z0-9._-]{2,40}$/.test(code) ? code : null;
}

/**
 * Écran de l'appli pour un lien de partage du site, sinon null :
 *  - /v/<id>     publication partagée → flux ouvert sur cette vidéo ;
 *  - /r/<code>   invitation           → inscription, code de parrainage prérempli ;
 *  - /live/<id>  live                 → écran du live.
 */
export function ecranPourLienPartage(segments: string[]): { href: string; libelle: string } | null {
  const [a, b] = segments;
  if (a === "v" && estUuid(b)) return { href: `/?video=${b}`, libelle: "Vidéo" };
  if (a === "r") {
    const code = codeParrainageValide(b);
    return { href: code ? `/inscription?ref=${encodeURIComponent(code)}` : "/inscription", libelle: "Invitation OTELIX" };
  }
  if (a === "live" && estUuid(b)) return { href: `/lives/${b}`, libelle: "Live" };
  return null;
}

/**
 * Lien saisi par un partenaire (bouton « Commander ») rendu sûr : seules les
 * adresses http(s) sont ouvertes ; un chemin du site (« /storiz »…) est
 * complété avec le domaine OTELIX. Tout autre schéma (javascript:, intent:,
 * tel:…) est refusé.
 */
export function lienPartenaireSur(lien: string | null | undefined, base: string): string | null {
  const brut = String(lien ?? "").trim();
  if (!brut) return null;
  try {
    const url = brut.startsWith("/") && !brut.startsWith("//") ? new URL(brut, base) : new URL(brut);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Écran de l'appli correspondant à un chemin du site (lien d'une
 * notification : metadata.lien, ou data.url d'une notification push), sinon
 * null. Les chemins sans écran natif restent ouverts sur le site.
 */
/** Pages de l'espace responsable commercial ayant un écran natif (hotel/apercu → hotel-apercu). */
const PAGES_RC = new Set([
  "dashboard", "commerciaux", "partenaires", "otelix", "storiz", "immobilier", "support",
  "hotel-apercu", "hotel-etablissement", "hotel-reservations", "hotel-chambres",
]);

export function ecranPourCheminSite(chemin: string | null | undefined): string | null {
  const brut = String(chemin ?? "").trim();
  if (!brut.startsWith("/") || brut.startsWith("//")) return null;
  const [cheminSeul] = brut.split(/[?#]/);
  const segments = cheminSeul.split("/").filter(Boolean);
  const partage = ecranPourLienPartage(segments);
  if (partage) return partage.href;
  const [a, b] = segments;
  // Espace responsable commercial : ticket, fiche d'un commercial, pages du menu.
  if (a === "responsable-commercial") {
    const ticket = /[?&]ticket=([0-9a-f-]{36})/i.exec(brut);
    if (b === "support" && ticket) return `/pro/responsable-commercial/ticket/${ticket[1]}`;
    if (b === "commerciaux" && estUuid(segments[2])) return `/pro/responsable-commercial/commercial/${segments[2]}`;
    const page = segments.slice(1).join("-");
    if (PAGES_RC.has(page)) return `/pro/responsable-commercial/${page}`;
  }
  if (a === "hotels" && estUuid(b) && segments.length === 2) return `/hotels/${b}`;
  if (a === "voyageurs" && b) return `/voyageurs/${encodeURIComponent(b)}`;
  if (a === "partenaires" && b) return `/partenaires/${encodeURIComponent(b)}`;
  const fixes: Record<string, string> = {
    "/notifications": "/notifications",
    "/reel": "/reel",
    "/hotels": "/hotels",
    "/createur/tableau-de-bord": "/createur",
    "/client/carnet-voyage": "/carnet",
    "/client/cadeaux": "/cadeaux",
    "/contrat-client": "/legal/contrat-client",
    "/confidentialite": "/legal/confidentialite",
    "/mentions-legales": "/legal/mentions-legales",
    "/a-propos": "/presentation/a-propos",
    "/pour-les-hoteliers": "/presentation/pour-les-hoteliers",
    "/pour-les-hoteliers/prestige": "/presentation/prestige",
    "/leonie": "/leonie",
    "/cadeaux": "/cadeaux",
    "/client/depenses": "/depenses",
    "/client/check-in": "/sejour",
    "/client/compte": "/compte",
    "/client/fidelite": "/compte",
    "/client/room-service": "/room-service",
    "/client/taxi": "/taxi",
    "/client/storiz": "/boutique",
    "/client/ia": "/majordome",
    "/admin/abonnement": "/pro/abonnement",
    "/admin/choisir-plan": "/pro/choisir-plan",
    "/admin/upgrade": "/pro/upgrade",
    "/admin/exchange": "/pro/exchange",
    "/admin/ia-conseil": "/pro/ia-conseil",
    "/admin/securite": "/pro/securite",
    "/ia/yield": "/pro/ia-yield",
    "/ia/revenue": "/pro/ia-revenue",
    "/ia/stocks": "/pro/ia-stocks",
    "/ia/simulateur": "/pro/ia-simulateur",
    "/ia/rapport": "/pro/ia-rapport",
    "/borne/check-in": "/pro/borne",
    "/admin/favoris": "/pro/favoris",
  };
  return fixes[cheminSeul.replace(/\/$/, "")] ?? null;
}
