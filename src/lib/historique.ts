import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Établissements consultés récemment — équivalent de la clé localStorage
 * "otelix_recently_viewed" du web (onglet Historique de /client/favoris).
 * Reste sur l'appareil : rien n'est envoyé au serveur.
 */
export interface HotelConsulte {
  hotelId: string;
  nom: string;
  ville?: string;
  pays?: string;
  coverUrl?: string | null;
  etoiles?: number | null;
  minTarif?: number | null;
  viewedAt: string;
}

const CLE = "otelix_recently_viewed";
const MAX = 30;

export async function lireHistorique(): Promise<HotelConsulte[]> {
  try {
    const brut = await AsyncStorage.getItem(CLE);
    const liste = brut ? (JSON.parse(brut) as HotelConsulte[]) : [];
    return Array.isArray(liste) ? liste.filter((h) => h && typeof h.hotelId === "string") : [];
  } catch {
    return [];
  }
}

/** Ajoute (ou remonte en tête) un établissement consulté. */
export async function noterConsultation(hotel: Omit<HotelConsulte, "viewedAt">): Promise<void> {
  try {
    const liste = (await lireHistorique()).filter((h) => h.hotelId !== hotel.hotelId);
    liste.unshift({ ...hotel, viewedAt: new Date().toISOString() });
    await AsyncStorage.setItem(CLE, JSON.stringify(liste.slice(0, MAX)));
  } catch {
    // Historique facultatif : un échec d'écriture ne bloque rien.
  }
}

export async function effacerHistorique(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CLE);
  } catch {
    // ignoré
  }
}
