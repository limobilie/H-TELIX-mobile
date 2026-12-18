import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { Icon, type IconName } from "./Icon";

/** Tiroir bas commun (même style que le tiroir de commentaires). */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  icon,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: IconName;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { T, Tauto } = useT();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={T("Fermer")} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.wrap}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            {icon ? (
              <View style={styles.badge}>
                <Icon name={icon} size={22} />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{Tauto(title)}</Text>
              {subtitle ? <Text style={styles.subtitle}>{Tauto(subtitle)}</Text> : null}
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={T("Fermer")} style={styles.close}>
              <Icon name="close" size={20} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.6)" },
  wrap: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    maxHeight: "88%",
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.white10,
  },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.white20, marginTop: 8 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 6 },
  badge: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center" },
  title: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 17 },
  subtitle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, marginTop: 2 },
  close: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  body: { padding: 18, gap: 14 },
});
