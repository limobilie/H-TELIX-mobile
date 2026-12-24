import { useT } from "@/providers/LangProvider";
import { useVideoPlayer, VideoView } from "expo-video";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts } from "@/theme";
import { Icon } from "../ui/Icon";

/** Lecture plein écran d'une vidéo isolée (grille d'un profil, d'une fiche…). */
export function VideoPlayerModal({ uri, caption, onClose }: { uri: string | null; caption?: string | null; onClose: () => void }) {
  return (
    <Modal visible={Boolean(uri)} animationType="fade" onRequestClose={onClose} supportedOrientations={["portrait"]}>
      {uri ? <Lecteur uri={uri} caption={caption} onClose={onClose} /> : null}
    </Modal>
  );
}

function Lecteur({ uri, caption, onClose }: { uri: string; caption?: string | null; onClose: () => void }) {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  return (
    <View style={styles.fond}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls />
      <Pressable onPress={onClose} accessibilityLabel={T("Fermer")} hitSlop={10} style={[styles.fermer, { top: insets.top + 10 }]}>
        <Icon name="close" size={24} />
      </Pressable>
      {caption ? (
        <Text numberOfLines={3} style={[styles.caption, { bottom: insets.bottom + 70 }]}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: colors.black },
  fermer: {
    position: "absolute",
    left: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  caption: { position: "absolute", left: 16, right: 16, color: colors.white, fontFamily: fonts.interMedium, fontSize: 14 },
});
