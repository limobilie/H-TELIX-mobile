import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { Icon } from "./Icon";

/** En-tête des écrans secondaires : retour + titre Syne. */
export function ScreenHeader({ title, right, transparent = false }: { title?: string; right?: ReactNode; transparent?: boolean }) {
  const insets = useSafeAreaInsets();
  const { T, Tauto } = useT();
  return (
    <View
      style={[
        styles.bar,
        { paddingTop: insets.top + 6 },
        transparent ? styles.transparent : styles.opaque,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={T("Retour")}
        hitSlop={10}
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        style={styles.round}
      >
        <Icon name="arrow-back" size={22} />
      </Pressable>
      <Text numberOfLines={1} style={styles.title}>
        {Tauto(title)}
      </Text>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 10,
    gap: 10,
  },
  opaque: { backgroundColor: colors.background, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white10 },
  transparent: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 10 },
  round: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderWidth: 1,
    borderColor: colors.white15,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { flex: 1, color: colors.white, fontFamily: fonts.syneBold, fontSize: 17 },
  right: { minWidth: 38, alignItems: "flex-end" },
});
