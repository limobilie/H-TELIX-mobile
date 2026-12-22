import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import type * as NotificationsModule from "expo-notifications";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "./api";

/**
 * Notifications sur le téléphone (Expo push), même table que le web push :
 * POST /api/client/push { expoToken } enregistre l'appareil, DELETE le retire.
 * Le serveur envoie ensuite live, j'aime, commentaires, abonnés, messages
 * OTELIX Créateur… (web/lib/push/server.ts).
 */

const CLE_JETON = "otelix.push.jeton";

/**
 * expo-notifications n'est chargé qu'à la demande, et jamais dans Expo Go :
 * les push y sont indisponibles (Android, depuis le SDK 53) et le simple
 * chargement du module y affiche des avertissements. Il faut un build de
 * développement (ou de production) pour les notifications push.
 */
const dansExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
let moduleNotifications: typeof NotificationsModule | null | undefined;

function notifications(): typeof NotificationsModule | null {
  if (moduleNotifications === undefined) {
    moduleNotifications =
      dansExpoGo || Platform.OS === "web"
        ? null
        : // eslint-disable-next-line @typescript-eslint/no-require-imports
          (require("expo-notifications") as typeof NotificationsModule);
    // Notification reçue appli ouverte : bannière + son, comme appli fermée.
    moduleNotifications?.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  }
  return moduleNotifications;
}

export type EtatPush = "actif" | "inactif" | "refuse" | "indisponible";

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
}

/** Push possible : vrai téléphone, hors Expo Go, et projet EAS configuré (app.json → extra.eas.projectId). */
export function pushDisponible(): boolean {
  return Platform.OS !== "web" && !dansExpoGo && Device.isDevice && Boolean(projectId());
}

export async function etatPush(): Promise<EtatPush> {
  const Notifications = notifications();
  if (!pushDisponible() || !Notifications) return "indisponible";
  const { status } = await Notifications.getPermissionsAsync();
  if (status === "denied") return "refuse";
  if (status !== "granted") return "inactif";
  return (await AsyncStorage.getItem(CLE_JETON)) ? "actif" : "inactif";
}

/**
 * Demande l'autorisation (si `demander`), puis enregistre l'appareil pour le
 * compte connecté. Sans `demander`, n'enregistre que si l'autorisation est
 * déjà accordée (appel silencieux à l'ouverture de l'appli).
 */
export async function activerPush(demander: boolean): Promise<EtatPush> {
  const Notifications = notifications();
  if (!pushDisponible() || !Notifications) return "indisponible";

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "OTELIX",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: "#E5000A",
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && demander) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return status === "denied" ? "refuse" : "inactif";

  const { data: jeton } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
  await api("/api/client/push", { method: "POST", body: { expoToken: jeton, platform: Platform.OS } });
  await AsyncStorage.setItem(CLE_JETON, jeton);
  return "actif";
}

/** Retire cet appareil (désactivation, ou déconnexion avant la fin de session). */
export async function desactiverPush(): Promise<void> {
  const jeton = await AsyncStorage.getItem(CLE_JETON);
  if (!jeton) return;
  await api("/api/client/push", { method: "DELETE", body: { endpoint: jeton } }).catch(() => {});
  await AsyncStorage.removeItem(CLE_JETON);
}

/** Chemin du site porté par une notification push (data.url). */
function cheminDeNotification(reponse: NotificationsModule.NotificationResponse | null | undefined): string | null {
  const url = reponse?.notification.request.content.data?.url;
  return typeof url === "string" ? url : null;
}

/**
 * Appelle `ouvrir` avec le chemin du site porté par la notification touchée :
 * celle qui a lancé l'appli, puis chacune des suivantes. Rien dans Expo Go.
 * Renvoie la fonction de désabonnement.
 */
export function surOuvertureNotification(ouvrir: (chemin: string) => void): () => void {
  const Notifications = notifications();
  if (!Notifications) return () => {};
  let actif = true;
  const traiter = (reponse: NotificationsModule.NotificationResponse | null) => {
    const chemin = cheminDeNotification(reponse);
    if (!actif || !chemin) return;
    Notifications.clearLastNotificationResponse();
    ouvrir(chemin);
  };
  Notifications.getLastNotificationResponseAsync().then(traiter).catch(() => {});
  const abonnement = Notifications.addNotificationResponseReceivedListener(traiter);
  return () => {
    actif = false;
    abonnement.remove();
  };
}

/**
 * Pastille rouge sur l'icône de l'appli (comme Facebook) : nombre de
 * notifications non lues. À 0, la pastille disparaît et les notifications
 * déjà affichées dans le centre de notifications du téléphone sont retirées.
 * Sans effet dans Expo Go ou si le lanceur Android ne gère pas les pastilles.
 */
export async function majBadgeApp(nombre: number): Promise<void> {
  const Notifications = notifications();
  if (!Notifications || Platform.OS === "web") return;
  try {
    await Notifications.setBadgeCountAsync(Math.max(0, nombre));
    if (nombre <= 0) await Notifications.dismissAllNotificationsAsync();
  } catch {
    /* pastille facultative */
  }
}
