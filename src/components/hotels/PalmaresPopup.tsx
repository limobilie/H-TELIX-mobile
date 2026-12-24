import { useT } from "@/providers/LangProvider";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { capitaliser, moisAnnee } from "@/lib/format";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

interface PalmHotel {
  hotel_id: string;
  nom?: string;
  ville?: string;
  pays?: string;
  logo_url?: string | null;
  count: number;
}

interface Palmares {
  mois: PalmHotel | null;
  annee: PalmHotel | null;
  periode_mois: string;
  periode_annee: string;
  popupActif?: boolean;
}

const CLE_VU = "otelix_palmares_seen";
const BLEU = "#4361EE";

/** « 2026-12 » → « Décembre 2026 ». */
function libelleMois(periode: string): string {
  const [a, m] = periode.split("-").map(Number);
  if (!a || !m) return periode;
  return capitaliser(moisAnnee(new Date(a, m - 1, 1)));
}

/**
 * Palmarès OTELIX — port de web/components/ui/PalmaresPopup : les hôtels les
 * mieux réservés du mois et de l'année (GET /api/palmares). Affiché une seule
 * fois par palmarès sur l'appareil, et seulement si l'équipe OTELIX l'a activé.
 */
export function PalmaresPopup() {
  const { T } = useT();
  const [palmares, setPalmares] = useState<Palmares | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let annule = false;
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      try {
        const data = await api<Palmares>("/api/palmares");
        if (data.popupActif === false || (!data.mois && !data.annee)) return;
        const signature = `${data.periode_mois}-${data.mois?.hotel_id ?? ""}-${data.periode_annee}-${data.annee?.hotel_id ?? ""}`;
        if ((await AsyncStorage.getItem(CLE_VU)) === signature) return;
        await AsyncStorage.setItem(CLE_VU, signature);
        if (annule) return;
        setPalmares(data);
        minuteur = setTimeout(() => setVisible(true), 1800);
      } catch {
        // Palmarès facultatif.
      }
    })();
    return () => {
      annule = true;
      if (minuteur) clearTimeout(minuteur);
    };
  }, []);

  if (!palmares) return null;

  const ouvrir = (id: string) => {
    setVisible(false);
    router.push(`/hotels/${id}`);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
      <Pressable style={styles.fond} onPress={() => setVisible(false)}>
        <Pressable style={styles.carte} onPress={() => {}}>
          <Pressable onPress={() => setVisible(false)} style={styles.fermer} hitSlop={8} accessibilityLabel={T("Fermer")}>
            <Icon name="close" size={18} color={colors.white50} />
          </Pressable>

          <View style={styles.badge}>
            <Text style={{ fontSize: 13 }}>🏆</Text>
            <Text style={styles.badgeText}><Tr>{"PALMARÈS OTELIX"}</Tr></Text>
          </View>
          <Text style={styles.titre}><Tr>{"Les meilleurs du mois"}</Tr></Text>
          <Text style={styles.periode}>{libelleMois(palmares.periode_mois)}</Text>
          <Text style={styles.intro}><Tr>{"Chaque mois, OTELIX met en avant les hôtels les mieux réservés par nos clients."}</Tr></Text>

          <View style={styles.separateur} />

          <View style={{ gap: 10 }}>
            {palmares.mois ? (
              <Ligne hotel={palmares.mois} titre="Meilleur du mois" medaille="🥇" teinte={colors.otelixRed} onPress={() => ouvrir(palmares.mois!.hotel_id)} />
            ) : null}
            {palmares.annee ? (
              <Ligne hotel={palmares.annee} titre="Meilleur de l'année" medaille="🏆" teinte={BLEU} onPress={() => ouvrir(palmares.annee!.hotel_id)} />
            ) : null}
          </View>

          <Pressable onPress={() => setVisible(false)} style={styles.continuer} accessibilityRole="button">
            <Text style={styles.continuerText}><Tr>{"Continuer ma recherche"}</Tr></Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Ligne({ hotel, titre, medaille, teinte, onPress }: { hotel: PalmHotel; titre: string; medaille: string; teinte: string; onPress: () => void }) {
  const nom = hotel.nom?.trim() || "Établissement OTELIX";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      style={({ pressed }) => [styles.ligne, { backgroundColor: `${teinte}14`, borderColor: `${teinte}33` }, pressed && { opacity: 0.85 }]}
    >
      <View>
        <View style={styles.logo}>
          {hotel.logo_url ? (
            <Image source={{ uri: hotel.logo_url }} style={{ width: "100%", height: "100%" }} contentFit="contain" />
          ) : (
            <Text style={[styles.initiale, { color: teinte }]}>{nom.charAt(0).toUpperCase()}</Text>
          )}
        </View>
        <View style={[styles.medaille, { borderColor: `${teinte}99` }]}>
          <Text style={{ fontSize: 12 }}>{medaille}</Text>
        </View>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.ligneTitre, { color: teinte }]}>{titre.toUpperCase()}</Text>
        <Text style={styles.nom} numberOfLines={1}>{nom}</Text>
        <Text style={styles.detail} numberOfLines={1}>
          {[capitaliser(hotel.ville), `${hotel.count} ${hotel.count > 1 ? "réservations" : "réservation"}`].filter(Boolean).join(" · ")}
        </Text>
      </View>
      <Icon name="arrow-forward" size={18} color={teinte} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", alignItems: "center", justifyContent: "center", padding: 16 },
  carte: { width: "100%", maxWidth: 420, borderRadius: 24, padding: 22, backgroundColor: "#141418", borderWidth: 1, borderColor: colors.white08 },
  fermer: { position: "absolute", top: 14, right: 14, width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.white10, zIndex: 1 },
  badge: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(229,0,10,0.15)", borderWidth: 1, borderColor: "rgba(229,0,10,0.3)", marginTop: 6 },
  badgeText: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 11, letterSpacing: 1.5 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22, textAlign: "center", marginTop: 14 },
  periode: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, textAlign: "center", marginTop: 2 },
  intro: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, textAlign: "center", lineHeight: 18, marginTop: 8 },
  separateur: { height: 1, backgroundColor: "rgba(229,0,10,0.35)", marginVertical: 16, marginHorizontal: 24 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 18, borderWidth: 1 },
  logo: { width: 56, height: 56, borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.white08, borderWidth: 1, borderColor: colors.white10, padding: 4 },
  initiale: { fontFamily: fonts.syneBold, fontSize: 22 },
  medaille: { position: "absolute", bottom: -6, right: -6, width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "#1a1a20", borderWidth: 2 },
  ligneTitre: { fontFamily: fonts.interBold, fontSize: 10, letterSpacing: 1 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16, marginTop: 2 },
  detail: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, marginTop: 2 },
  continuer: { marginTop: 16, paddingVertical: 12, borderRadius: 12, alignItems: "center", borderWidth: 1, borderColor: colors.white08 },
  continuerText: { color: colors.white50, fontFamily: fonts.interMedium, fontSize: 13 },
});
