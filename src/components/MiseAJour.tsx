import * as Updates from "expo-updates";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/Icon";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Mise à jour intégrée (EAS Update, canal du build : eas.json).
 * Au démarrage et à chaque retour dans l'appli (au plus toutes les 30 min),
 * cherche une nouvelle version, la télécharge en arrière-plan, puis propose
 * de redémarrer. Sans réponse, elle s'applique d'elle-même au prochain lancement.
 * Inactif en développement et dans Expo Go (Updates.isEnabled est faux).
 */
const INTERVALLE = 30 * 60 * 1000;

export function MiseAJour() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const [prete, setPrete] = useState(false);
  const [masquee, setMasquee] = useState(false);
  const [redemarrage, setRedemarrage] = useState(false);
  const enCours = useRef(false);
  const dernier = useRef(0);

  const verifier = useCallback(async () => {
    if (__DEV__ || !Updates.isEnabled || enCours.current) return;
    if (Date.now() - dernier.current < INTERVALLE) return;
    enCours.current = true;
    dernier.current = Date.now();
    try {
      const { isAvailable } = await Updates.checkForUpdateAsync();
      if (!isAvailable) return;
      const { isNew } = await Updates.fetchUpdateAsync();
      if (isNew) {
        setPrete(true);
        setMasquee(false);
      }
    } catch {
      // Hors ligne ou serveur injoignable : on réessaiera au prochain retour dans l'appli.
      dernier.current = 0;
    } finally {
      enCours.current = false;
    }
  }, []);

  useEffect(() => {
    // Laisse l’appli finir de démarrer avant de contacter le serveur de mises à jour.
    const t = setTimeout(verifier, 3000);
    const abo = AppState.addEventListener("change", (etat) => {
      if (etat === "active") verifier();
    });
    return () => {
      clearTimeout(t);
      abo.remove();
    };
  }, [verifier]);

  if (!prete || masquee) return null;

  const redemarrer = async () => {
    setRedemarrage(true);
    try {
      await Updates.reloadAsync();
    } catch {
      setRedemarrage(false);
    }
  };

  return (
    <View pointerEvents="box-none" style={[styles.conteneur, { top: insets.top + 8 }]}>
      <View style={styles.bandeau}>
        <Icon name="system-update" size={22} color={colors.white} />
        <View style={styles.textes}>
          <Text style={styles.titre}>{T("Nouvelle version disponible")}</Text>
          <Text style={styles.sousTitre}>{T("Redémarrez pour profiter des dernières améliorations.")}</Text>
        </View>
        <Pressable onPress={redemarrer} disabled={redemarrage} style={styles.bouton} accessibilityRole="button">
          {redemarrage ? (
            <ActivityIndicator size="small" color={colors.otelixRed} />
          ) : (
            <Text style={styles.boutonTexte}>{T("Redémarrer")}</Text>
          )}
        </Pressable>
        <Pressable onPress={() => setMasquee(true)} hitSlop={10} accessibilityLabel={T("Plus tard")}>
          <Icon name="close" size={18} color={colors.white70} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: { position: "absolute", left: 12, right: 12, zIndex: 9000, elevation: 9000 },
  bandeau: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.otelixRed,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  textes: { flex: 1 },
  titre: { color: colors.white, fontFamily: fonts.interBold, fontSize: 14 },
  sousTitre: { color: colors.white85, fontFamily: fonts.inter, fontSize: 12, marginTop: 1 },
  bouton: { backgroundColor: colors.white, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, minWidth: 92, alignItems: "center" },
  boutonTexte: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 13 },
});
