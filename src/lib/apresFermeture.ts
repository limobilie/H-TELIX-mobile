import { Platform } from "react-native";

/**
 * Lance une navigation une fois le tiroir (Modal) refermé.
 *
 * Ouvrir un écran pendant que la Modal joue son animation de fermeture peut
 * laisser l'écran ouvert figé (indicateur de chargement qui tourne sans fin,
 * touches bloquées), surtout sur iOS. On attend donc la fin de l'animation
 * (« slide » ≈ 300 ms) avant de naviguer.
 */
export function apresFermeture(action: () => void): void {
  setTimeout(action, Platform.OS === "ios" ? 450 : 300);
}
