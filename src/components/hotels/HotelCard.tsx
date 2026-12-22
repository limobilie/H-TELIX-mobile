import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { DRAPEAUX, nombre } from "@/lib/format";
import type { CatalogHotel } from "@/lib/types";
import { colors, fonts } from "@/theme";
import { Icon } from "../ui/Icon";
import { Stars } from "../ui/Stars";
import { Tr } from "@/components/ui/Tr";

function prixMin(chambres: { tarif_nuit: number | null }[]): number | null {
  const prix = chambres.map((c) => c.tarif_nuit).filter((p): p is number => p !== null && p > 0);
  return prix.length ? Math.min(...prix) : null;
}

/**
 * Carte établissement — même composition que HotelCard de
 * web/app/hotels/page.tsx : image pleine, dégradé bas, numéro éditorial,
 * badge « Recommandé » (Prestige), prix rouge, étoiles, nom, lieu.
 */
export function HotelCard({ hotel, index }: { hotel: CatalogHotel; index: number }) {
  const image = hotel.gallery?.[0] ?? hotel.cover_url ?? null;
  const prix = prixMin(hotel.chambres ?? []);
  const drapeau = DRAPEAUX[hotel.pays] ?? "🌍";

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={hotel.nom}
      onPress={() => router.push(`/hotels/${hotel.id}`)}
      style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.99 }] }]}
    >
      {image ? (
        <Image source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.noImage]}>
          <Icon name="hotel" size={64} color={colors.white15} />
        </View>
      )}
      <LinearGradient
        colors={["transparent", "rgba(6,6,10,0.30)", "rgba(6,6,10,0.92)"]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />

      <Text style={styles.num}>{String(index + 1).padStart(2, "0")}</Text>

      {hotel.plan === "prestige" ? (
        <View style={styles.recommande}>
          <Icon name="workspace-premium" size={13} />
          <Text style={styles.recommandeText}><Tr>{"Recommandé"}</Tr></Text>
        </View>
      ) : null}

      {prix !== null ? (
        <View style={styles.prix}>
          <Text style={styles.prixText}><Tr>À partir de</Tr> {nombre(prix)} FCFA</Text>
        </View>
      ) : null}

      <View style={styles.infos}>
        {hotel.etoiles ? <Stars count={hotel.etoiles} /> : null}
        <Text style={styles.nom} numberOfLines={2}>
          {hotel.nom}
        </Text>
        <View style={styles.lieu}>
          <Icon name="location-on" size={13} color={colors.otelixRed} />
          <Text style={styles.lieuText} numberOfLines={1}>
            {drapeau} {hotel.pays}
            {hotel.ville ? ` · ${hotel.ville}` : ""}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 360,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: colors.skeleton,
  },
  noImage: { alignItems: "center", justifyContent: "center", backgroundColor: colors.skeleton },
  num: {
    position: "absolute",
    top: 18,
    left: 22,
    fontFamily: fonts.syneBold,
    fontSize: 52,
    lineHeight: 56,
    color: colors.white15,
  },
  recommande: {
    position: "absolute",
    top: 78,
    left: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.hospitalityGold,
  },
  recommandeText: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  prix: {
    position: "absolute",
    top: 18,
    right: 18,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: colors.otelixRed,
  },
  prixText: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  infos: { position: "absolute", left: 22, right: 22, bottom: 22, gap: 6 },
  nom: {
    color: colors.white,
    fontFamily: fonts.syneBold,
    fontSize: 22,
    lineHeight: 27,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowRadius: 12,
  },
  lieu: { flexDirection: "row", alignItems: "center", gap: 4 },
  lieuText: { color: colors.white60, fontFamily: fonts.inter, fontSize: 14 },
});
