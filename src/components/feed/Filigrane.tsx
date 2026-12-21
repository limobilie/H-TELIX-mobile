import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

/**
 * Filigrane OTELIX : port de web/components/feed/OtelixWatermark.tsx.
 * Logo discret qui change de place toutes les 5 s de vidéo, uniquement à
 * l'intérieur de l'image filmée :
 * - vidéo verticale plein cadre (« cover ») : toute la carte, avec des
 *   positions qui évitent l'en-tête, les actions et les infos ;
 * - vidéo horizontale / carrée (« contain ») : seulement la zone occupée par
 *   l'image, jamais sur les bandes noires autour.
 */
const POSITIONS_PLEIN_CADRE = [
  { top: 0.22, left: 0.05 },
  { top: 0.52, left: 0.48 },
  { top: 0.36, left: 0.08 },
  { top: 0.26, left: 0.46 },
  { top: 0.46, left: 0.56 },
] as const;

// Dans la zone de l'image (fractions de cette zone ; le logo reste à l'intérieur).
const POSITIONS_ZONE = [
  { top: 0.08, left: 0.05 },
  { top: 0.62, left: 0.62 },
  { top: 0.4, left: 0.08 },
  { top: 0.1, left: 0.6 },
  { top: 0.2, left: 0.7 },
] as const;

/** Durée (s de vidéo) avant que le logo change de place (FILIGRANE_INTERVALLE_S du site). */
export const FILIGRANE_INTERVALLE_S = 5;
const OPACITE = 0.3;
const DUREE_MS = 1200;
const LARGEUR = 40;
const HAUTEUR = (LARGEUR * 101) / 360; // proportions du fichier otelix-logo-filigrane.png

/** Format de la vidéo tel qu'affiché par le lecteur. */
export type FormatVideo = { ratio: number; mode: "cover" | "contain" };

type Zone = { left: number; top: number; width: number; height: number };

export function Filigrane({
  position,
  visible,
  format,
}: {
  position: number;
  visible: boolean;
  /** null tant que la vidéo n'a pas donné ses dimensions (logo masqué, comme le site). */
  format: FormatVideo | null;
}) {
  const [carte, setCarte] = useState<{ w: number; h: number } | null>(null);
  const [x] = useState(() => new Animated.Value(0));
  const [y] = useState(() => new Animated.Value(0));
  const [opacite] = useState(() => new Animated.Value(0));
  const place = useRef(false);

  // Zone de la carte réellement occupée par l'image filmée.
  let zone: Zone | null = null;
  if (format && format.ratio > 0 && carte) {
    if (format.mode === "cover") {
      zone = { left: 0, top: 0, width: carte.w, height: carte.h };
    } else {
      const echelle = Math.min(carte.w / format.ratio, carte.h);
      const dw = format.ratio * echelle;
      const dh = echelle;
      if (dw > 40 && dh > 20) zone = { left: (carte.w - dw) / 2, top: (carte.h - dh) / 2, width: dw, height: dh };
    }
  }
  const pleinCadre = format?.mode === "cover";
  const zl = zone?.left ?? 0;
  const zt = zone?.top ?? 0;
  const zw = zone?.width ?? 0;
  const zh = zone?.height ?? 0;
  const pret = zone !== null;

  useEffect(() => {
    if (!pret) return;
    const positions = pleinCadre ? POSITIONS_PLEIN_CADRE : POSITIONS_ZONE;
    const p = positions[position % positions.length];
    const cibleX = zl + p.left * zw;
    const cibleY = zt + p.top * zh;
    if (!place.current) {
      // Première pose : sans animation (pas de glissement depuis le coin).
      place.current = true;
      x.setValue(cibleX);
      y.setValue(cibleY);
      return;
    }
    const opts = { duration: DUREE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: true };
    Animated.parallel([Animated.timing(x, { ...opts, toValue: cibleX }), Animated.timing(y, { ...opts, toValue: cibleY })]).start();
  }, [position, pret, pleinCadre, zl, zt, zw, zh, x, y]);

  useEffect(() => {
    Animated.timing(opacite, { toValue: visible ? OPACITE : 0, duration: DUREE_MS, useNativeDriver: true }).start();
  }, [visible, opacite]);

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setCarte((c) => (c && c.w === w && c.h === h ? c : { w, h }));
      }}
    >
      {pret ? (
        <Animated.View style={[styles.logo, { opacity: opacite, transform: [{ translateX: x }, { translateY: y }] }]}>
          <Image source={require("../../../assets/images/otelix-logo-filigrane.png")} style={{ width: LARGEUR, height: HAUTEUR }} contentFit="contain" />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  logo: {
    position: "absolute",
    top: 0,
    left: 0,
    // Équivalent de drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] du site.
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
});
