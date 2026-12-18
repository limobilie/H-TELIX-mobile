import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.otelixRed} size="large" />
    </View>
  );
}

/** Message plein écran (vide, erreur, connexion requise) avec action optionnelle. */
export function Message({
  icon,
  title,
  text,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { Tauto } = useT();
  return (
    <View style={styles.center}>
      <Icon name={icon} size={48} color={colors.white20} />
      <Text style={styles.title}>{Tauto(title)}</Text>
      {text ? <Text style={styles.text}>{Tauto(text)}</Text> : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} style={{ marginTop: 16 }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 8, backgroundColor: colors.background },
  title: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18, textAlign: "center", marginTop: 8 },
  text: { color: colors.white60, fontFamily: fonts.inter, fontSize: 14, textAlign: "center", lineHeight: 20 },
});
