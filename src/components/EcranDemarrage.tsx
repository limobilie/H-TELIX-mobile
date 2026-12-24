import { Image } from "expo-image";
import { SplashScreen } from "expo-router";
import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

/**
 * Écran de chargement : même animation que le site (web/components/SplashScreen.tsx).
 * Fond #18181B, lueur rouge d'ambiance, logo qui rebondit puis pulse avec son halo,
 * trois cadres qui s'élargissent en s'effaçant, puis sortie en zoom + fondu (300 ms).
 *
 * L'écran natif (app.json → expo-splash-screen) montre le même logo sur le même fond ;
 * il est masqué dès que cette version animée est affichée, pour enchaîner sans saut.
 */
const TAILLE = 220;
const HALO = 520; // splash-glow.png : logo 220 au centre d'un carré 520
const DUREE_MIN = 700; // le web passe en sortie après 700 ms
const DUREE_SORTIE = 300;

export function EcranDemarrage({ pret, onFini }: { pret: boolean; onFini: () => void }) {
  const entree = useState(() => new Animated.Value(0))[0];
  const pulse = useState(() => new Animated.Value(0))[0];
  const sortie = useState(() => new Animated.Value(0))[0];
  const anneaux = useState(() => [0, 1, 2].map(() => new Animated.Value(0)))[0];
  const [delaiPasse, setDelaiPasse] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDelaiPasse(true), DUREE_MIN);

    // mark-in : 0.9 → 1.05 → 1 en 250 ms
    Animated.timing(entree, { toValue: 1, duration: 250, easing: Easing.out(Easing.ease), useNativeDriver: true }).start();
    // mark-glow : 2,6 s, aller-retour, après l'entrée
    const boucleHalo = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    const tHalo = setTimeout(() => boucleHalo.start(), 250);
    // ring-out : 1,6 s, décalés de 0,1 / 0,4 / 0,7 s
    const boucles = anneaux.map((v) =>
      Animated.loop(Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.out(Easing.ease), useNativeDriver: true })),
    );
    const tAnneaux = boucles.map((b, i) => setTimeout(() => b.start(), 100 + i * 300));

    return () => {
      clearTimeout(t);
      clearTimeout(tHalo);
      tAnneaux.forEach(clearTimeout);
      boucleHalo.stop();
      boucles.forEach((b) => b.stop());
    };
  }, [entree, pulse, anneaux]);

  // Sortie quand l'appli est prête et que l'animation a duré au moins autant que sur le web.
  useEffect(() => {
    if (!pret || !delaiPasse) return;
    Animated.timing(sortie, {
      toValue: 1,
      duration: DUREE_SORTIE,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: true,
    }).start(({ finished }) => finished && onFini());
  }, [pret, delaiPasse, sortie, onFini]);

  const echelleEntree = entree.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.9, 1.05, 1] });
  const echellePulse = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.028] });

  return (
    <Animated.View
      pointerEvents="none"
      onLayout={() => SplashScreen.hideAsync()}
      style={[
        StyleSheet.absoluteFill,
        styles.fond,
        {
          opacity: sortie.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ scale: sortie.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }],
        },
      ]}
    >
      <Image source={require("../../assets/images/splash-ambiance.png")} style={StyleSheet.absoluteFill} contentFit="fill" />

      <View style={styles.centre}>
        {anneaux.map((v, i) => (
          <Animated.View
            key={i}
            style={[
              styles.anneau,
              {
                opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
                transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.8] }) }],
              },
            ]}
          />
        ))}

        <Animated.View style={{ transform: [{ scale: echelleEntree }, { scale: echellePulse }] }}>
          {/* Halo : de l'intensité de repos (≈ 0,55) au maximum de la pulsation */}
          <Animated.View
            style={[styles.halo, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }]}
          >
            <Image source={require("../../assets/images/splash-glow.png")} style={styles.haloImage} contentFit="contain" />
          </Animated.View>
          <Image source={require("../../assets/images/splash-logo.png")} style={styles.logo} contentFit="contain" />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fond: { backgroundColor: "#18181B", zIndex: 9999, elevation: 9999 },
  centre: { flex: 1, alignItems: "center", justifyContent: "center" },
  anneau: {
    position: "absolute",
    width: TAILLE,
    height: TAILLE,
    borderWidth: 1.5,
    borderColor: "rgba(229,0,10,0.38)",
  },
  halo: {
    position: "absolute",
    left: (TAILLE - HALO) / 2,
    top: (TAILLE - HALO) / 2,
    width: HALO,
    height: HALO,
  },
  haloImage: { width: HALO, height: HALO },
  // splash-logo.png : logo sur 700/1024 de l'image (marge pour l'écran natif d'Android 12+)
  logo: { width: TAILLE, height: TAILLE, transform: [{ scale: 1024 / 700 }] },
});
