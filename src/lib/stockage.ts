import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";

/**
 * Choisit une image ou une vidéo dans la galerie et l'envoie dans le bucket
 * public `hotel-images` sous `dossier/`, avec la session de l'utilisateur
 * (mêmes règles de stockage que l'envoi direct du site). `recadrage` ouvre
 * le recadrage natif au format donné (ex. [16, 9] pour une couverture).
 * Renvoie l'URL publique, ou null si l'utilisateur annule.
 */
export async function choisirEtEnvoyerMedia(
  dossier: string,
  genre: "image" | "video",
  options: { maxMo?: number; recadrage?: [number, number] } = {},
): Promise<string | null> {
  const maxMo = options.maxMo ?? (genre === "video" ? 100 : 10);
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new ApiError(genre === "video" ? "Autorisez l'accès à vos vidéos." : "Autorisez l'accès à vos photos.", 0);
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: [genre === "video" ? "videos" : "images"],
    quality: 0.85,
    allowsEditing: Boolean(options.recadrage) && genre === "image",
    aspect: options.recadrage,
  });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  if (a.fileSize && a.fileSize > maxMo * 1024 * 1024) throw new ApiError(`Fichier trop volumineux (${maxMo} Mo maximum).`, 0);

  const mime = a.mimeType || (genre === "video" ? "video/mp4" : "image/jpeg");
  const ext = (a.fileName?.split(".").pop() || mime.split("/")[1] || (genre === "video" ? "mp4" : "jpg")).toLowerCase();
  const chemin = `${dossier.replace(/\/$/, "")}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  let octets: Uint8Array;
  try {
    octets = await new File(a.uri).bytes();
  } catch {
    throw new ApiError("Impossible de lire ce fichier. Choisissez-en un autre.", 0);
  }
  const { error } = await supabase.storage.from("hotel-images").upload(chemin, octets, { contentType: mime, upsert: true });
  if (error) throw new ApiError(error.message, 0);
  return supabase.storage.from("hotel-images").getPublicUrl(chemin).data.publicUrl;
}
