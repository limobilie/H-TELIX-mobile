/**
 * Interrupteurs de fonctionnalités de l'appli (miroir de web/lib/features.ts).
 *
 * Réservation de taxi : MASQUÉE pour le moment — le code est conservé tel
 * quel (écran /taxi, tuile du portail chambre, raccourcis). Pour la
 * réactiver : EXPO_PUBLIC_TAXI_ACTIF=true dans .env.local, puis relancer
 * Metro / refaire le build (variable intégrée au bundle).
 */
export const TAXI_ACTIF = process.env.EXPO_PUBLIC_TAXI_ACTIF === "true";
