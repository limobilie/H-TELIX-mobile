import { Alert, type AlertButton, type AlertOptions } from "react-native";
import { langueActive, traduireAuto } from "@/lib/i18n";

/**
 * Alert.alert traduit : titre, message et libellés des boutons passent par la
 * traduction automatique de l'appli (texte français = clé, comme <Tr>). Les
 * textes contenant des chiffres restent tels quels (voir traduireAuto).
 */
export function alerte(titre: string, message?: string, boutons?: AlertButton[], options?: AlertOptions): void {
  const l = langueActive();
  Alert.alert(
    traduireAuto(l, titre),
    message ? traduireAuto(l, message) : message,
    boutons?.map((b) => ({ ...b, text: b.text ? traduireAuto(l, b.text) : b.text })),
    options,
  );
}
