import { View } from "react-native";
import { EcranCompte } from "@/components/profil/EcranCompte";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { colors } from "@/theme";

/**
 * Menu du compte d'un hôtel : son onglet Profil affiche sa fiche (comme
 * « Mon profil » sur le site), ce menu s'ouvre par le bouton ☰.
 */
export default function MonCompteScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Mon compte" />
      <EcranCompte />
    </View>
  );
}
