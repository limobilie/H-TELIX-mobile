import { useT } from "@/providers/LangProvider";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useLives } from "@/lib/lives";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts } from "@/theme";
import { Icon } from "../ui/Icon";
import { Tr } from "@/components/ui/Tr";

/**
 * En-tête flottant du flux — port de web/components/layout/FeedHeader.tsx :
 * logo, recherche d'hôtel (ouvre l'onglet Hôtel), son.
 */
export function FeedHeader({ isMuted, onToggleMute }: { isMuted: boolean; onToggleMute: () => void }) {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const { data: lives } = useLives();
  const nbLives = lives?.length ?? 0;

  const rechercher = () => {
    const t = q.trim();
    router.push(t ? { pathname: "/hotels", params: { q: t } } : "/hotels");
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingTop: insets.top + 6 }]}>
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(0,0,0,0.85)", "rgba(0,0,0,0.4)", "transparent"]}
        style={[StyleSheet.absoluteFill, { height: insets.top + 96 }]}
      />
      <Image source={require("../../../assets/images/otelix-logo.png")} style={styles.logo} contentFit="contain" />
      <View style={styles.search}>
        <Pressable onPress={rechercher} hitSlop={6} accessibilityLabel={T("Rechercher")}>
          <Icon name="search" size={17} color={colors.white70} />
        </Pressable>
        <TextInput
          value={q}
          onChangeText={setQ}
          onSubmitEditing={rechercher}
          returnKeyType="search"
          placeholder={T("Recherchez un hôtel...")}
          placeholderTextColor={colors.white60}
          style={styles.input}
        />
        {q ? (
          <Pressable onPress={() => setQ("")} hitSlop={6} accessibilityLabel={T("Effacer")}>
            <Icon name="close" size={15} color={colors.white50} />
          </Pressable>
        ) : null}
      </View>
      {nbLives > 0 ? (
        <Pressable onPress={() => router.push("/lives")} style={styles.live} accessibilityLabel={T(nbLives > 1 ? "{n} lives en cours" : "{n} live en cours", { n: nbLives })}>
          <View style={styles.liveDot} />
          <Text style={styles.liveTxt}><Tr>{"LIVE"}</Tr></Text>
        </Pressable>
      ) : null}
      <Pressable
        onPress={onToggleMute}
        style={styles.round}
        accessibilityLabel={isMuted ? T("Activer le son") : T("Couper le son")}
      >
        <Icon name={isMuted ? "volume-off" : "volume-up"} size={18} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  live: { flexDirection: "row", alignItems: "center", gap: 4, height: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: colors.otelixRed },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.white },
  liveTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11 },
  wrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingBottom: 8,
  },
  logo: { width: 54, height: 30 },
  search: {
    flex: 1,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderWidth: 1,
    borderColor: colors.white20,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    gap: 6,
  },
  input: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 13, paddingVertical: 0 },
  round: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderWidth: 1,
    borderColor: colors.white15,
    alignItems: "center",
    justifyContent: "center",
  },
});
