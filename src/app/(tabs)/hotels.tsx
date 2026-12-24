import { useT } from "@/providers/LangProvider";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HotelCard } from "@/components/hotels/HotelCard";
import { CarrouselPub } from "@/components/hotels/CarrouselPub";
import { PalmaresPopup } from "@/components/hotels/PalmaresPopup";
import { Icon } from "@/components/ui/Icon";
import { Loading, Message } from "@/components/ui/States";
import { useHotelCatalog } from "@/hooks/queries";
import { colors, fonts, TAB_BAR_HEIGHT } from "@/theme";
import { Tr } from "@/components/ui/Tr";

const TOUTES = "Toutes les villes";
const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/**
 * Onglet Hôtel — équivalent de web/app/hotels/page.tsx : catalogue des
 * établissements actifs (Prestige en tête), recherche, filtres ville et
 * étoiles minimum.
 */
export default function HotelsScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string }>();
  const { data: hotels = [], isLoading, isError, refetch, isRefetching } = useHotelCatalog();
  const [search, setSearch] = useState(params.q ?? "");
  const [ville, setVille] = useState(TOUTES);
  const [minStars, setMinStars] = useState(0);

  // Recherche lancée depuis l'en-tête du flux (nouvelle valeur de ?q=).
  const [qPrecedent, setQPrecedent] = useState(params.q);
  if (params.q !== qPrecedent) {
    setQPrecedent(params.q);
    if (params.q !== undefined) setSearch(params.q);
  }

  const villes = useMemo(() => {
    const vues = new Set<string>();
    const liste: string[] = [];
    hotels.forEach((h) => {
      const v = h.ville?.trim();
      if (v && !vues.has(v.toLowerCase())) {
        vues.add(v.toLowerCase());
        liste.push(v);
      }
    });
    return [TOUTES, ...liste.sort((a, b) => a.localeCompare(b))];
  }, [hotels]);

  const filtres = useMemo(() => {
    const q = norm(search);
    return hotels.filter(
      (h) =>
        (!q || [h.nom, h.ville, h.quartier, h.pays].some((v) => norm(v).includes(q))) &&
        (ville === TOUTES || norm(h.ville) === norm(ville)) &&
        (h.etoiles ?? 0) >= minStars,
    );
  }, [hotels, search, ville, minStars]);

  if (isLoading) return <Loading />;
  if (isError) {
    return <Message icon="wifi-off" title="Établissements indisponibles" actionLabel="Réessayer" onAction={() => refetch()} />;
  }

  return (
    <View style={styles.root}>
      <FlatList
        data={filtres}
        keyExtractor={(h) => h.id}
        renderItem={({ item, index }) => <HotelCard hotel={item} index={index} />}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 16,
          paddingBottom: TAB_BAR_HEIGHT + insets.bottom + 24,
          gap: 16,
        }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); }} tintColor={colors.white} />}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 4 }}>
            <Text style={styles.kicker}><Tr>{"OTELIX"}</Tr></Text>
            <Text style={styles.title}><Tr>{"Trouvez votre établissement"}</Tr></Text>

            <View style={styles.search}>
              <Icon name="search" size={20} color={colors.white60} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder={T("Hôtel, ville, quartier…")}
                placeholderTextColor={colors.white50}
                style={styles.input}
                returnKeyType="search"
              />
              {search ? (
                <Pressable onPress={() => setSearch("")} hitSlop={8} accessibilityLabel={T("Effacer")}>
                  <Icon name="close" size={18} color={colors.white50} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {villes.map((v) => (
                <Chip key={v} label={v} actif={ville === v} onPress={() => setVille(v)} />
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {[0, 3, 4, 5].map((n) => (
                <Chip key={n} label={n === 0 ? "Toutes catégories" : `${n} ★ et +`} actif={minStars === n} onPress={() => setMinStars(n)} />
              ))}
            </ScrollView>

            <CarrouselPub />

            <Text style={styles.count}>
              {filtres.length} <Tr>établissement</Tr>{filtres.length > 1 ? "s" : ""}
            </Text>
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.empty}><Tr>{"Aucun établissement ne correspond à votre recherche."}</Tr></Text>
        }
      />
      <PalmaresPopup />
    </View>
  );
}

function Chip({ label, actif, onPress }: { label: string; actif: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: actif }}
      onPress={onPress}
      style={[styles.chip, actif && styles.chipActif]}
    >
      <Text style={[styles.chipText, actif && styles.chipTextActif]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  kicker: { color: colors.otelixRed, fontFamily: fonts.syneExtraBold, fontSize: 12, letterSpacing: 3 },
  title: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26, lineHeight: 31 },
  search: {
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.white10,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 8,
  },
  input: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 15, paddingVertical: 0 },
  chips: { gap: 8 },
  chip: {
    paddingHorizontal: 14,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.white15,
    justifyContent: "center",
  },
  chipActif: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  chipText: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  chipTextActif: { color: colors.white, fontFamily: fonts.interSemiBold },
  count: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13 },
  empty: { color: colors.white50, fontFamily: fonts.inter, textAlign: "center", marginTop: 40 },
});
