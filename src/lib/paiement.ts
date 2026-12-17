import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { PAIEMENT_RETOUR_URL } from "./config";

export type IssuePaiement = "paye" | "annule" | "en_attente";

/**
 * Ouvre la page de paiement Jèko et attend le retour vers l'appli
 * (otelix://paiement?statut=…, via /api/jeko/retour-app). Le statut n'est
 * qu'informatif : c'est le webhook Jèko qui confirme réellement le paiement.
 */
export async function ouvrirPaiement(checkoutUrl: string): Promise<IssuePaiement> {
  const r = await WebBrowser.openAuthSessionAsync(checkoutUrl, PAIEMENT_RETOUR_URL);
  if (r.type === "success") {
    return Linking.parse(r.url).queryParams?.statut === "paye" ? "paye" : "annule";
  }
  // Navigateur fermé avant la fin : le paiement sera confirmé par Jèko s'il a abouti.
  return "en_attente";
}

export const MESSAGES_PAIEMENT: Record<IssuePaiement, string> = {
  paye: "Paiement reçu. Merci !",
  annule: "Paiement annulé ou refusé.",
  en_attente: "Paiement en cours de confirmation. Vous serez notifié dès qu’il est validé.",
};
