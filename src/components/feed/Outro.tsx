import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import { colors, fonts } from "@/theme";

/**
 * Écran de fin OTELIX : port de web/components/feed/OtelixOutro.tsx.
 * Affiché à la fin de chaque vidéo (logo animé + nom de l'auteur + jingle),
 * puis la vidéo repart du début.
 */

/** Durée de l'écran de fin avant que la vidéo reparte (OUTRO_DUREE_MS du site). */
export const OUTRO_DUREE_MS = 2600;

const LARGEUR_LOGO = 176; // w-44 du site
const HAUTEUR_LOGO = (LARGEUR_LOGO * 101) / 360;

let son: AudioPlayer | null = null;

/** Joue le jingle de fin (un seul lecteur, préparé une fois pour tout le flux). */
export function jouerSonOutro() {
  try {
    if (!son) {
      son = createAudioPlayer(require("../../../assets/sounds/otelix-outro.wav"));
      son.volume = 0.7;
    }
    son.seekTo(0).catch(() => {});
    son.play();
  } catch {
    /* son indisponible : écran de fin sans son */
  }
}

export function couperSonOutro() {
  try {
    son?.pause();
  } catch {
    /* ignore */
  }
}

export function Outro({ nom }: { nom?: string | null }) {
  const nomPropre = (nom || "").replace(/^@/, "").trim();
  const [fond] = useState(() => new Animated.Value(0));
  const [logo] = useState(() => new Animated.Value(0));
  const [texte] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(fond, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.timing(logo, { toValue: 1, duration: 700, delay: 150, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      Animated.timing(texte, { toValue: 1, duration: 400, delay: 600, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [fond, logo, texte]);

  // Mêmes étapes que le site : échelle 0,4 → 1,12 (à 65 %) → 1, rotation -8° → 0.
  const echelle = logo.interpolate({ inputRange: [0, 0.65, 1], outputRange: [0.4, 1.12, 1] });
  const rotation = logo.interpolate({ inputRange: [0, 1], outputRange: ["-8deg", "0deg"] });
  const montee = texte.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });

  return (
    <Animated.View pointerEvents="none" style={[styles.fond, { opacity: fond }]}>
      <Animated.View style={[styles.logo, { opacity: logo, transform: [{ scale: echelle }, { rotate: rotation }] }]}>
        <Image source={require("../../../assets/images/otelix-logo-filigrane.png")} style={{ width: LARGEUR_LOGO, height: HAUTEUR_LOGO }} contentFit="contain" />
      </Animated.View>
      {nomPropre ? <Animated.Text style={[styles.nom, { opacity: texte, transform: [{ translateY: montee }] }]}>{nomPropre}</Animated.Text> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // bg-black/80 du site (le flou d'arrière-plan n'existe pas en natif sans module dédié).
  fond: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.85)", alignItems: "center", justifyContent: "center" },
  // drop-shadow rouge du site.
  logo: { shadowColor: "#FF0000", shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 4 } },
  nom: { marginTop: 16, color: colors.white85, fontFamily: fonts.interBold, fontSize: 15, letterSpacing: 0.4 },
});
