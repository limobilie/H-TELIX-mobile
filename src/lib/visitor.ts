import AsyncStorage from "@react-native-async-storage/async-storage";

const CLE = "otelix_visitor_id";
let enCache: string | null = null;

/**
 * Identifiant visiteur anonyme, même format et même rôle que sur le web
 * (localStorage "otelix_visitor_id") : likes, favoris et abonnements d'un
 * visiteur non connecté.
 */
export async function getVisitorId(): Promise<string> {
  if (enCache) return enCache;
  let id = await AsyncStorage.getItem(CLE);
  if (!id) {
    id = "v_" + Math.random().toString(36).substring(2, 12);
    await AsyncStorage.setItem(CLE, id);
  }
  enCache = id;
  return id;
}
