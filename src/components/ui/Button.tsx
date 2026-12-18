import { ActivityIndicator, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { Icon, type IconName } from "./Icon";

type Variant = "primary" | "secondary" | "ghost";

/**
 * Boutons OTELIX :
 *  - primary   : rouge OTELIX (CTA « Réserver », « Voir l'hôtel ») ;
 *  - secondary : sombre bordé (boutons « À PROPOS », « RÉSERVEZ » de la fiche hôtel).
 */
export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  loading = false,
  disabled = false,
  uppercase = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  uppercase?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { Tauto } = useT();
  const inactif = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactif, busy: loading }}
      onPress={onPress}
      disabled={inactif}
      style={({ pressed }) => [
        styles.base,
        variant === "primary" && styles.primary,
        variant === "secondary" && styles.secondary,
        variant === "ghost" && styles.ghost,
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        inactif && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.white} />
      ) : (
        <>
          <Text style={[styles.label, variant === "secondary" && styles.labelSecondary, uppercase && styles.upper]}>
            {Tauto(label)}
          </Text>
          {icon ? <Icon name={icon} size={18} /> : null}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primary: { backgroundColor: colors.otelixRed },
  secondary: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.white20,
    borderRadius: 3,
    minHeight: 40,
    paddingHorizontal: 14,
  },
  ghost: { backgroundColor: "transparent" },
  label: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  labelSecondary: { fontFamily: fonts.syneBold, fontSize: 12 },
  upper: { textTransform: "uppercase", letterSpacing: 0.5 },
});
