import { useT } from "@/providers/LangProvider";
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { colors, fonts } from "@/theme";

/**
 * Cible du lien otelix://paiement?statut=… quand le système ouvre l'appli
 * directement (au lieu de rendre la main au navigateur de paiement de
 * l'écran Réservation). Le statut n'est qu'indicatif : la confirmation
 * fait foi par email et dans le carnet de voyage.
 */
export default function PaiementRetourScreen() {
  const { T } = useT();
  const { statut } = useLocalSearchParams<{ statut?: string }>();
  const paye = statut === "paye";
  return (
    <View style={styles.root}>
      <Icon name={paye ? "check-circle" : "error-outline"} size={72} color={paye ? colors.success : colors.otelixRed} />
      <Text style={styles.titre}>{paye ? T("Paiement reçu") : T("Paiement non abouti")}</Text>
      <Text style={styles.texte}>
        {paye
          ? T("Votre réservation est confirmée. Un email récapitulatif vous a été envoyé.")
          : T("Le paiement n'a pas été validé. Votre réservation reste enregistrée : réessayez depuis l'email de confirmation.")}
      </Text>
      <Button label="Mon carnet de voyage" onPress={() => router.replace("/carnet")} style={{ alignSelf: "stretch" }} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center", padding: 28, gap: 14 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24, textAlign: "center" },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 15, lineHeight: 22, textAlign: "center", marginBottom: 12 },
});
