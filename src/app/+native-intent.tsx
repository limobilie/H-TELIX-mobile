import { ecranPourLienPartage } from "@/lib/liens";
import { analyserQr } from "@/lib/qr";

/**
 * Liens entrants (otelix://…) : les chemins du site qui n'ont pas d'écran du
 * même nom dans l'appli sont redirigés (otelix://v/<id> → flux sur la vidéo,
 * otelix://r/<code> → inscription avec parrainage, otelix://live/<id> → live).
 * Les autres chemins (hotels/<id>, voyageurs/<id>…) sont laissés tels quels.
 * Liens universels https://otelix.ci/… (e-mails de départ, dossier d'arrivée,
 * mot de passe, portail chambre…) : même analyse que le scanner ; seuls les
 * écrans de l'appli sont ouverts, le reste est laissé à expo-router.
 * Cette fonction ne doit jamais lever d'erreur.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (/^https?:\/\//i.test(path)) {
      const action = analyserQr(path);
      if (action.type === "ecran") return action.href;
      if (action.type === "web") return `/lien-web?url=${encodeURIComponent(action.url)}`;
    }
    // otelix://v/<id> arrive avec « v » comme nom d'hôte, /v/<id> comme chemin.
    const url = new URL(path, "otelix://app");
    const segments = [url.hostname === "app" ? "" : url.hostname, ...url.pathname.split("/")]
      .filter(Boolean)
      .map((s) => decodeURIComponent(s));
    return ecranPourLienPartage(segments)?.href ?? path;
  } catch {
    return path;
  }
}
