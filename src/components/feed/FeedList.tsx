import { useIsFocused } from "expo-router";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { FlatList, RefreshControl, StyleSheet, View, useWindowDimensions, type ListViewToken } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { HotelFeedItem } from "@/lib/types";
import { colors, TAB_BAR_HEIGHT } from "@/theme";
import { FeedHeader } from "./FeedHeader";
import { VideoCard } from "./VideoCard";

/**
 * Flux vertical plein écran, une vidéo par page — équivalent mobile de
 * web/components/feed/FeedContainer.tsx (défilement par page, vidéo
 * active lue, voisines préchargées, son commun à tout le flux).
 */
export function FeedList({
  items,
  refreshing,
  onRefresh,
  empty,
}: {
  items: HotelFeedItem[];
  refreshing: boolean;
  onRefresh: () => void;
  empty?: ReactNode;
}) {
  const { height: hauteurEcran } = useWindowDimensions();
  // Hauteur réelle de la zone du flux : le défilement page par page avance de
  // cette hauteur. Celle de l'écran peut être différente (barre de navigation
  // Android, mode bord à bord…) : on voyait alors le haut de la vidéo suivante.
  const [hauteurZone, setHauteurZone] = useState(0);
  const height = hauteurZone || hauteurEcran;
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const bottomInset = TAB_BAR_HEIGHT + insets.bottom;

  // Défilement continu comme le web : le flux recommence après la dernière vidéo.
  const [cycles, setCycles] = useState(1);
  const data = useMemo(
    () => (items.length > 1 ? Array.from({ length: cycles }, () => items).flat() : items),
    [items, cycles],
  );

  // Doit rester la même fonction pendant toute la vie de la liste (FlatList).
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const premier = viewableItems.find((v) => v.isViewable);
    if (premier?.index != null) setActiveIndex(premier.index);
  }, []);

  const renderItem = useCallback(
    ({ item, index }: { item: HotelFeedItem; index: number }) => (
      <VideoCard
        item={item}
        height={height}
        isActive={focused && index === activeIndex}
        isNear={Math.abs(index - activeIndex) <= 1}
        isMuted={isMuted}
        bottomInset={bottomInset}
      />
    ),
    [height, focused, activeIndex, isMuted, bottomInset],
  );

  const getItemLayout = useMemo(
    () => (_: unknown, index: number) => ({ length: height, offset: height * index, index }),
    [height],
  );

  return (
    <View style={styles.root} onLayout={(e) => { const h = e.nativeEvent.layout.height; if (h > 0 && Math.abs(h - hauteurZone) > 0.5) setHauteurZone(h); }}>
      {hauteurZone === 0 ? null : items.length === 0 && empty ? (
        empty
      ) : (
        <FlatList
          data={data}
          onEndReached={() => items.length > 1 && setCycles((c) => c + 1)}
          onEndReachedThreshold={2}
          keyExtractor={(it, i) => `${it.id}-${i}`}
          renderItem={renderItem}
          pagingEnabled
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 80 }}
          getItemLayout={getItemLayout}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          removeClippedSubviews
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.white} />}
        />
      )}
      <FeedHeader isMuted={isMuted} onToggleMute={() => setIsMuted((m) => !m)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.black },
});
