import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Animated, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { alerte } from "@/lib/alerte";
import { choisirVideo } from "@/lib/choixVideo";
import { useEligibiliteLive } from "@/lib/lives";
import { useT } from "@/providers/LangProvider";
import { colors, fonts, TAB_BAR_HEIGHT } from "@/theme";
import { Icon, type IconName } from "../ui/Icon";

/**
 * Menu du bouton Média (+) — portage de web/components/studio/PublishActionSheet.tsx :
 * fond assombri (un appui le ferme) et bulles centrées au-dessus de la barre :
 * Galerie · Vidéo HD (caméra) · Live (seulement si le compte peut diffuser).
 * La vidéo choisie est transmise à l'écran /publier.
 */
export function MenuMedia({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const { data: eligibilite } = useEligibiliteLive();
  const peutFaireLive = Boolean(eligibilite?.peutDiffuser);
  const [echelle] = useState(() => new Animated.Value(0));
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    if (!visible) return;
    echelle.setValue(0.6);
    Animated.spring(echelle, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }).start();
  }, [visible, echelle]);

  const choisir = async (source: "galerie" | "camera") => {
    if (occupe) return;
    setOccupe(true);
    try {
      const r = await choisirVideo(source);
      if (!r) return;
      if ("erreur" in r) {
        alerte(T("Vidéo refusée"), r.erreur);
        return;
      }
      onClose();
      const v = r.video;
      router.push({
        pathname: "/publier",
        params: { uri: v.uri, duree: String(v.duree), taille: v.taille ? String(v.taille) : "", nom: v.nom, type: v.type },
      });
    } finally {
      setOccupe(false);
    }
  };

  const live = () => {
    onClose();
    router.push("/lives/diffuser");
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.fond} onPress={onClose} accessibilityRole="button" accessibilityLabel={T("Fermer")} />
      <Animated.View
        pointerEvents="box-none"
        style={[styles.rangee, { bottom: TAB_BAR_HEIGHT + insets.bottom + 16, transform: [{ scale: echelle }], opacity: echelle }]}
      >
        <Bulle icone="photo-library" libelle={T("Galerie")} taille={48} onPress={() => choisir("galerie")} />
        <Bulle icone="videocam" libelle={T("Vidéo HD")} etiquette="HD" taille={56} principale onPress={() => choisir("camera")} />
        {peutFaireLive ? <Bulle icone="sensors" libelle={T("Faire un live")} etiquette="Live" taille={48} onPress={live} /> : null}
      </Animated.View>
    </Modal>
  );
}

function Bulle({
  icone,
  libelle,
  etiquette,
  taille,
  principale,
  onPress,
}: {
  icone: IconName;
  libelle: string;
  etiquette?: string;
  taille: number;
  principale?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={libelle} style={styles.bulleZone}>
      {({ pressed }) => (
        <>
          <View
            style={[
              styles.bulle,
              { width: taille, height: taille, borderRadius: taille / 2 },
              principale && styles.bullePrincipale,
              pressed && { transform: [{ scale: 0.92 }] },
            ]}
          >
            <Icon name={icone} size={principale ? 28 : 24} color={colors.otelixRed} />
            {etiquette ? (
              <View style={[styles.etiquette, etiquette === "Live" && { right: -6 }]}>
                <Text style={styles.etiquetteTexte}>{etiquette}</Text>
              </View>
            ) : null}
          </View>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fond: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.6)" },
  rangee: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "center", alignItems: "flex-end", gap: 14 },
  bulleZone: { alignItems: "center" },
  bulle: {
    backgroundColor: "rgba(16,18,26,0.95)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  bullePrincipale: {
    backgroundColor: "rgba(18,19,31,0.95)",
    borderWidth: 2,
    borderColor: "rgba(229,0,10,0.6)",
    shadowColor: colors.otelixRed,
    shadowOpacity: 0.35,
    transform: [{ translateY: -4 }],
  },
  etiquette: {
    position: "absolute",
    top: -4,
    right: -4,
    paddingHorizontal: 4,
    borderRadius: 999,
    backgroundColor: colors.otelixRed,
  },
  etiquetteTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10, letterSpacing: -0.2, textTransform: "uppercase" },
});
