import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { Icon, type IconName } from "./Icon";

/**
 * Couleurs des cartes de l'écran Notifications ((tabs)/notifications.tsx) :
 * fond `surface`, fine bordure rouge OTELIX translucide, icône rouge dans
 * une pastille rouge translucide.
 */
export const CADRE = {
  fond: colors.surface,
  bordure: "rgba(233, 240, 236, 0.4)",
  pastille: "rgba(229,0,10,0.12)",
  icone: colors.otelixRed,
} as const;

const HAUTEUR = 58;
const MEDAILLON = 64;

/**
 * Bouton « cadre » de l'écran Profil : pilule bordée, icône dans un
 * médaillon rond qui déborde à gauche.
 */
export function BoutonCadre({
  label,
  icon,
  onPress,
  style,
}: {
  label: string;
  icon: IconName;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { Tauto } = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={Tauto(label)}
      onPress={onPress}
      style={({ pressed }) => [styles.racine, pressed && { opacity: 0.85, transform: [{ scale: 0.985 }] }, style]}
    >
      <View style={styles.pilule}>
        <Text style={styles.label} numberOfLines={1}>{Tauto(label)}</Text>
        <Icon name="chevron-right" size={22} color={colors.white50} />
      </View>
      <View style={styles.medaillon}>
        <View style={styles.pastille}>
          <Icon name={icon} size={26} color={CADRE.icone} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  racine: { height: MEDAILLON, justifyContent: "center" },
  pilule: {
    position: "absolute",
    left: MEDAILLON / 2,
    right: 0,
    height: HAUTEUR,
    borderRadius: HAUTEUR / 2,
    backgroundColor: CADRE.fond,
    borderWidth: 1,
    borderColor: CADRE.bordure,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: MEDAILLON / 2 + 14,
    paddingRight: 16,
    gap: 8,
  },
  label: { flex: 1, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 15 },
  medaillon: {
    width: MEDAILLON,
    height: MEDAILLON,
    borderRadius: MEDAILLON / 2,
    backgroundColor: CADRE.fond,
    borderWidth: 1,
    borderColor: CADRE.bordure,
    padding: 5,
  },
  pastille: { flex: 1, borderRadius: MEDAILLON / 2, backgroundColor: CADRE.pastille, alignItems: "center", justifyContent: "center" },
});
