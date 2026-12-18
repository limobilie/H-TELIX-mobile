import { Image } from "expo-image";
import { router } from "expo-router";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { useEligibiliteLive, useLives } from "@/lib/lives";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

/** Lives en cours — équivalent de web/components/live/LiveStrip.tsx. */
export default function LivesScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const lives = useLives();
  const eligibilite = useEligibiliteLive();

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Lives" />
        <Message icon="sensors" title="Lives OTELIX" text="Connectez-vous pour regarder les lives." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }
  if (lives.isLoading) return <Loading />;

  return (
    <View style={styles.page}>
      <ScreenHeader title="Lives" />
      <FlatList
        data={lives.data ?? []}
        keyExtractor={(l) => l.id}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={lives.isRefetching} onRefresh={() => { lives.refetch(); }} tintColor={colors.white} />}
        ListHeaderComponent={
          eligibilite.data?.peutDiffuser ? (
            <Button
              label={eligibilite.data.liveEnCours ? "Reprendre mon live" : "Lancer un live"}
              icon="sensors"
              onPress={() => router.push("/lives/diffuser")}
              style={{ marginBottom: 8 }}
            />
          ) : undefined
        }
        ListEmptyComponent={<Text style={styles.vide}><Tr>{"Aucun live en cours pour le moment."}</Tr></Text>}
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push(`/lives/${item.id}`)} style={styles.carte}>
            <View style={styles.avatar}>
              {item.auteur.avatarUrl ? (
                <Image source={{ uri: item.auteur.avatarUrl }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
              ) : (
                <Text style={styles.initiale}>{item.auteur.nom.charAt(0)}</Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.nom}>{item.auteur.nom}</Text>
              {item.titre ? <Text style={styles.titre} numberOfLines={1}>{item.titre}</Text> : null}
            </View>
            <View style={styles.badge}>
              <Icon name="sensors" size={14} />
              <Text style={styles.badgeTxt}><Tr>{"LIVE"}</Tr></Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  vide: { color: colors.white50, fontFamily: fonts.inter, textAlign: "center", marginTop: 32 },
  carte: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  avatar: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: colors.otelixRed, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  initiale: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  titre: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.otelixRed, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  badgeTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11 },
});
