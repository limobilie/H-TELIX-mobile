import { useT } from "@/providers/LangProvider";
import { useCallback, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, View, type ListViewToken } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VideoCard } from "@/components/feed/VideoCard";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import type { HotelFeedItem } from "@/lib/types";
import { colors, fonts } from "@/theme";

/**
 * Lecteur plein écran des vidéos d'un hôtel, défilement vertical vidéo par
 * vidéo — port du lecteur « TikTok » de web/app/hotels/[id]/page.tsx :
 * bouton « Profil », nom de l'hôtel + position (n / total), bouton son.
 */
export function LecteurVideosHotel({ items, depart, nom, onClose }: { items: HotelFeedItem[]; depart: number | null; nom: string; onClose: () => void }) {
  return (
    <Modal visible={depart !== null && items.length > 0} animationType="fade" onRequestClose={onClose} supportedOrientations={["portrait"]}>
      {depart !== null && items.length > 0 ? <Contenu items={items} depart={depart} nom={nom} onClose={onClose} /> : null}
    </Modal>
  );
}

function Contenu({ items, depart, nom, onClose }: { items: HotelFeedItem[]; depart: number; nom: string; onClose: () => void }) {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const [hauteur, setHauteur] = useState(0);
  const [actif, setActif] = useState(depart);
  const [muet, setMuet] = useState(false);

  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const v = viewableItems.find((x) => x.isViewable);
    if (v?.index != null) setActif(v.index);
  }, []);

  return (
    <View style={styles.fond} onLayout={(e) => setHauteur(e.nativeEvent.layout.height)}>
      {hauteur > 0 ? (
        <FlatList
          data={items}
          keyExtractor={(it, i) => `${it.id}-${i}`}
          renderItem={({ item, index }) => (
            <VideoCard item={item} height={hauteur} isActive={index === actif} isNear={Math.abs(index - actif) <= 1} isMuted={muet} bottomInset={insets.bottom} />
          )}
          initialScrollIndex={depart}
          getItemLayout={(_, index) => ({ length: hauteur, offset: hauteur * index, index })}
          pagingEnabled
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 65 }}
          windowSize={3}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
        />
      ) : null}

      <LinearGradient colors={["rgba(0,0,0,0.8)", "rgba(0,0,0,0.3)", "transparent"]} pointerEvents="box-none" style={[styles.barre, { paddingTop: insets.top + 10 }]}>
        <Pressable onPress={onClose} style={styles.retour} accessibilityLabel={T("Retour au profil")}>
          <Icon name="arrow-back" size={18} />
          <Text style={styles.retourTexte}><Tr>{"Profil"}</Tr></Text>
        </Pressable>
        <View style={styles.titre}>
          <Text style={styles.nom} numberOfLines={1}>{nom}</Text>
          <Text style={styles.compteur}>{actif + 1} / {items.length}</Text>
        </View>
        <Pressable onPress={() => setMuet((m) => !m)} style={styles.son} accessibilityLabel={muet ? T("Activer le son") : T("Couper le son")}>
          <Icon name={muet ? "volume-off" : "volume-up"} size={20} />
        </Pressable>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: colors.black },
  barre: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: 16, paddingBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  retour: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.6)", borderWidth: 1, borderColor: colors.white20 },
  retourTexte: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 12, textTransform: "uppercase", letterSpacing: 1 },
  titre: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 12, textTransform: "uppercase", letterSpacing: 1, maxWidth: 140 },
  compteur: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11, backgroundColor: colors.white10, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  son: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.6)", borderWidth: 1, borderColor: colors.white20, alignItems: "center", justifyContent: "center" },
});
