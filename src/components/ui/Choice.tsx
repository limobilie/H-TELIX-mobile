import { Pressable, StyleSheet, Text, View } from "react-native";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { Icon, type IconName } from "./Icon";

/** Option sélectionnable (listes de motifs, formules, créneaux…). */
export function Choice({
  label,
  detail,
  right,
  icon,
  selected,
  onPress,
  disabled = false,
  brut = false,
}: {
  label: string;
  detail?: string;
  right?: string;
  icon?: IconName;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  /** Ne pas traduire le libellé (nom de langue, nom propre). */
  brut?: boolean;
}) {
  const { Tauto } = useT();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={[styles.box, selected && styles.on, disabled && { opacity: 0.4 }]}
    >
      {icon ? <Icon name={icon} size={20} color={selected ? colors.otelixRed : colors.white70} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{brut ? label : Tauto(label)}</Text>
        {detail ? <Text style={styles.detail}>{Tauto(detail)}</Text> : null}
      </View>
      {right ? <Text style={styles.right}>{right}</Text> : null}
      <Icon name={selected ? "radio-button-checked" : "radio-button-unchecked"} size={20} color={selected ? colors.otelixRed : colors.white50} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.white10,
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  on: { borderColor: colors.otelixRed, backgroundColor: "rgba(255,255,255,0.08)" },
  label: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  detail: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, marginTop: 2 },
  right: { color: colors.otelixRed, fontFamily: fonts.syneBold, fontSize: 14 },
});
