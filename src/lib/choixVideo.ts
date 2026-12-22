import * as ImagePicker from "expo-image-picker";
import { alerte } from "@/lib/alerte";

/** Règles de publication du web (studio voyageur) : 20 s maximum, 50 Mo maximum. */
export const DUREE_MAX = 20;
export const TAILLE_MAX = 50 * 1024 * 1024;

export type VideoChoisie = { uri: string; duree: number; taille?: number; nom: string; type: string };

export type ResultatChoix = { video: VideoChoisie } | { erreur: string } | null;

/**
 * Choix d'une vidéo à publier — « Vidéo HD » (caméra) ou « Galerie », comme
 * les bulles du bouton Média du site. null : annulé ou autorisation refusée.
 */
export async function choisirVideo(source: "galerie" | "camera"): Promise<ResultatChoix> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["videos"],
    videoMaxDuration: DUREE_MAX,
    allowsEditing: true,
    quality: 1,
    // iPhone : vidéo convertie en H.264 (1080p max) au lieu du HEVC d'origine,
    // illisible sur une partie des appareils — le serveur refuse le HEVC
    // (web lib/video/formatVideo.ts). Option marquée obsolète mais toujours
    // appliquée par expo-image-picker sur iOS ; sans effet sur Android.
    videoExportPreset: ImagePicker.VideoExportPreset.H264_1920x1080,
  };
  let r: ImagePicker.ImagePickerResult;
  if (source === "camera") {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) {
      alerte("Autorisation requise", "Autorisez la caméra pour filmer une vidéo.");
      return null;
    }
    r = await ImagePicker.launchCameraAsync(options);
  } else {
    const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) {
      alerte("Autorisation requise", "Autorisez l’accès à vos vidéos pour en publier une.");
      return null;
    }
    r = await ImagePicker.launchImageLibraryAsync(options);
  }
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  if (a.fileSize && a.fileSize > TAILLE_MAX) {
    return { erreur: "Vidéo trop lourde pour être envoyée (maximum 50 Mo). Choisissez une vidéo plus courte ou filmée en qualité standard (1080p)." };
  }
  return {
    video: {
      uri: a.uri,
      duree: (a.duration ?? 0) / 1000,
      taille: a.fileSize ?? undefined,
      nom: a.fileName || "video.mp4",
      type: a.mimeType || "video/mp4",
    },
  };
}
