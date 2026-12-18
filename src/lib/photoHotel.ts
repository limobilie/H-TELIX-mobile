import * as ImagePicker from "expo-image-picker";
import { ApiError, apiEnvoyerImage } from "@/lib/api";

/**
 * Choisit une photo dans la galerie et l'envoie dans le dossier de l'hôtel
 * (bucket hotel-images) par /api/hotel/upload, comme ImageUpload du site.
 * `chemin` est relatif à hotels/<hotelId>/ ; renvoie l'URL publique, ou null
 * si l'utilisateur annule.
 */
export async function choisirPhotoHotel(hotelId: string | null | undefined, chemin: string, maxMo = 10): Promise<string | null> {
  if (!hotelId) throw new Error("Établissement introuvable.");
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new ApiError("Autorisez l'accès à vos photos.", 0);
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  if (a.fileSize && a.fileSize > maxMo * 1024 * 1024) throw new ApiError(`Image trop volumineuse (${maxMo} Mo maximum).`, 0);
  const res = await apiEnvoyerImage<{ url?: string; error?: string }>("/api/hotel/upload", a, {
    storagePath: `hotels/${hotelId}/${chemin}-${Date.now()}.jpg`,
    bucket: "hotel-images",
  });
  if (!res.url) throw new Error(res.error || "Erreur upload");
  return res.url;
}
