import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { ApiError, apiEnvoyerImage } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { alerte } from "@/lib/alerte";

export type AngleVisage = "front" | "left" | "right";
export type PhotosVisageValeur = Record<AngleVisage, string | null>;

const ANGLES: { angle: AngleVisage; label: string; aide: string }[] = [
  { angle: "front", label: "Face", aide: "Regardez droit dans la caméra" },
  { angle: "left", label: "Profil gauche", aide: "Tournez légèrement à gauche" },
  { angle: "right", label: "Profil droit", aide: "Tournez légèrement à droite" },
];

/**
 * Trois photos du visage (face, profil gauche, profil droit) — équivalent de
 * web/components/checkin-digital/StepVisage. Prises avec la caméra frontale
 * uniquement (jamais depuis la galerie), envoyées à /api/checkin-upload
 * (types face_front, face_left, face_right) pour vérification par l'hôtel.
 */
export function PhotosVisage({ hotelId, valeur, onChange }: { hotelId: string; valeur: PhotosVisageValeur; onChange: (v: PhotosVisageValeur) => void }) {
  const { T } = useT();
  const [envoi, setEnvoi] = useState<AngleVisage | null>(null);

  const prendre = async (angle: AngleVisage) => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      alerte("Autorisation requise", "Autorisez l’appareil photo pour prendre les photos de votre visage.", [
        { text: "Annuler", style: "cancel" },
        ...(perm.canAskAgain ? [] : [{ text: "Ouvrir les réglages", onPress: () => Linking.openSettings() }]),
      ]);
      return;
    }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7, cameraType: ImagePicker.CameraType.front });
    if (r.canceled || !r.assets[0]) return;
    setEnvoi(angle);
    try {
      const res = await apiEnvoyerImage<{ url?: string }>("/api/checkin-upload", r.assets[0], { hotelId, type: `face_${angle}` });
      if (res.url) onChange({ ...valeur, [angle]: res.url });
    } catch (e) {
      alerte("Photo non envoyée", e instanceof ApiError ? e.message : "Réessayez dans un instant.");
    } finally {
      setEnvoi(null);
    }
  };

  return (
    <View style={styles.rang}>
      {ANGLES.map(({ angle, label, aide }) => (
        <Pressable key={angle} onPress={() => prendre(angle)} disabled={envoi !== null} style={styles.case} accessibilityLabel={T(label)}>
          {valeur[angle] ? <Image source={{ uri: valeur[angle]! }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <View style={[styles.voile, valeur[angle] && { backgroundColor: "rgba(0,0,0,0.35)" }]}>
            {envoi === angle ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <Icon name={valeur[angle] ? "check-circle" : "face"} size={26} color={valeur[angle] ? colors.success : colors.white70} />
                <Text style={styles.label}><Tr>{label}</Tr></Text>
                {!valeur[angle] ? <Text style={styles.aide} numberOfLines={2}><Tr>{aide}</Tr></Text> : null}
              </>
            )}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rang: { flexDirection: "row", gap: 8 },
  case: { flex: 1, height: 130, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderStyle: "dashed", borderColor: colors.white20, backgroundColor: colors.surface },
  voile: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", gap: 4, padding: 6 },
  label: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12, textAlign: "center" },
  aide: { color: colors.white60, fontFamily: fonts.inter, fontSize: 10, textAlign: "center" },
});
