import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Icon } from "@/components/ui/Icon";
import { colors, fonts } from "@/theme";

const ZOOM = 15; // même zoom que LocationMap du site
const TUILE = 256;

/**
 * Carte de localisation de l'établissement — équivalent natif de
 * web/components/ui/LocationMap (tuiles OpenStreetMap, repère centré).
 * Sans bibliothèque de cartes : les tuiles sont posées en grille autour du point.
 */
export function CarteLocalisation({ lat, lng, hauteur = 180 }: { lat: number; lng: number; hauteur?: number }) {
  const [largeur, setLargeur] = useState(0);
  const n = 2 ** ZOOM;
  const x = ((lng + 180) / 360) * n;
  const rad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  // Position en pixels du point dans le monde, puis décalage pour le centrer.
  const px = x * TUILE;
  const py = y * TUILE;
  const origineX = px - largeur / 2;
  const origineY = py - hauteur / 2;
  const tx0 = Math.floor(origineX / TUILE);
  const ty0 = Math.floor(origineY / TUILE);
  const tx1 = Math.floor((origineX + largeur) / TUILE);
  const ty1 = Math.floor((origineY + hauteur) / TUILE);

  const tuiles: { cle: string; uri: string; left: number; top: number }[] = [];
  if (largeur > 0) {
    for (let tx = tx0; tx <= tx1; tx++) {
      for (let ty = ty0; ty <= ty1; ty++) {
        if (ty < 0 || ty >= n) continue;
        const xx = ((tx % n) + n) % n;
        tuiles.push({ cle: `${tx}_${ty}`, uri: `https://tile.openstreetmap.org/${ZOOM}/${xx}/${ty}.png`, left: tx * TUILE - origineX, top: ty * TUILE - origineY });
      }
    }
  }

  return (
    <View style={[styles.cadre, { height: hauteur }]} onLayout={(e) => setLargeur(e.nativeEvent.layout.width)}>
      {tuiles.map((t) => (
        <Image key={t.cle} source={{ uri: t.uri }} style={{ position: "absolute", left: t.left, top: t.top, width: TUILE, height: TUILE }} />
      ))}
      {largeur > 0 ? (
        <View pointerEvents="none" style={[styles.repere, { left: largeur / 2 - 16, top: hauteur / 2 - 32 }]}>
          <Icon name="location-on" size={32} color={colors.otelixRed} />
        </View>
      ) : null}
      <Text style={styles.attribution}>© OpenStreetMap</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cadre: { borderRadius: 4, overflow: "hidden", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  repere: { position: "absolute" },
  attribution: {
    position: "absolute", right: 0, bottom: 0, paddingHorizontal: 4, paddingVertical: 1,
    backgroundColor: "rgba(255,255,255,0.8)", color: "#333", fontFamily: fonts.inter, fontSize: 9,
  },
});
