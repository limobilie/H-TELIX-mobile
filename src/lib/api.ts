import { API_URL } from "./config";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { langueActive } from "./i18n";
import { supabase } from "./supabase";

export class ApiError extends Error {
  constructor(message: string, public status: number, public body: unknown = null) {
    super(message);
  }
}

type Options = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  /** En-têtes supplémentaires (ex. X-MissWe-Jeton du relais des votes Miss Wê). */
  headers?: Record<string, string>;
};

/**
 * Appelle une route /api/* du site web OTELIX. Si une session existe, le
 * jeton est envoyé en `Authorization: Bearer` : les routes du web le
 * reconnaissent déjà (lib/api/security.ts getAuthedUser, getSafeUser).
 */
export async function api<T = unknown>(path: string, { method = "GET", body, signal, headers: enPlus }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { ...enPlus, Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch {
    throw new ApiError("Connexion impossible. Vérifiez votre réseau.", 0);
  }

  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      json && typeof json === "object" && "error" in json && typeof (json as { error: unknown }).error === "string"
        ? (json as { error: string }).error
        : `Erreur ${res.status}`;
    throw new ApiError(message, res.status, json);
  }
  return json as T;
}

/**
 * Télécharge un PDF produit par une route /api/* du web (ex. POST
 * /api/finance/recu) puis ouvre la feuille de partage du téléphone.
 */
export async function apiPartagerPdf(path: string, body: unknown, nomFichier: string): Promise<void> {
  return apiPartagerFichier(path, { method: "POST", body, nomFichier, mime: "application/pdf", extension: "pdf", uti: "com.adobe.pdf" });
}

/**
 * Télécharge un fichier produit par une route /api/* du web (PDF, CSV…),
 * l'écrit dans le cache puis ouvre la feuille de partage du téléphone.
 */
export async function apiPartagerFichier(
  path: string,
  o: { method?: "GET" | "POST"; body?: unknown; nomFichier: string; mime: string; extension: string; uti?: string },
): Promise<void> {
  // Langue de l'appli : les PDF (reçus, exports) sont produits dans cette langue.
  const headers: Record<string, string> = { Accept: o.mime, "X-Otelix-Lang": langueActive() };
  if (o.body !== undefined) headers["Content-Type"] = "application/json";
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: o.method ?? "GET",
      headers,
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
    });
  } catch {
    throw new ApiError("Connexion impossible. Vérifiez votre réseau.", 0);
  }
  if (!res.ok) {
    const json: unknown = await res.json().catch(() => null);
    const message =
      json && typeof json === "object" && "error" in json && typeof (json as { error: unknown }).error === "string"
        ? (json as { error: string }).error
        : `Erreur ${res.status}`;
    throw new ApiError(message, res.status, json);
  }
  const octets = new Uint8Array(await res.arrayBuffer());
  const nom = o.nomFichier.replace(/[^\w.-]+/g, "-");
  const fichier = new File(Paths.cache, nom.endsWith(`.${o.extension}`) ? nom : `${nom}.${o.extension}`);
  if (fichier.exists) fichier.delete();
  fichier.create();
  fichier.write(octets);
  await Sharing.shareAsync(fichier.uri, { mimeType: o.mime, UTI: o.uti, dialogTitle: nom });
}

/** Construit une chaîne de requête en ignorant les valeurs vides. */
export function qs(params: Record<string, string | number | null | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

/**
 * Envoie une image du téléphone (multipart) vers une route /api/* du web,
 * ex. POST /api/client/upload (photo de profil ou de couverture).
 */
export async function apiEnvoyerImage<T = unknown>(
  path: string,
  image: { uri: string; mimeType?: string | null; fileName?: string | null },
  champs: Record<string, string> = {},
): Promise<T> {
  const form = new FormData();
  const type = image.mimeType || "image/jpeg";
  const nom = image.fileName || `photo.${type.split("/")[1] || "jpg"}`;
  // SDK 58 : le fetch global est expo/fetch, qui refuse l'ancienne forme
  // React Native { uri, name, type } (l'envoi échouait avant même d'atteindre
  // le serveur, d'où « Vérifiez votre réseau »). On joint donc une pièce qui
  // fournit ses octets : expo/fetch lit name, type et bytes().
  let octets: Uint8Array;
  try {
    octets = await new File(image.uri).bytes();
  } catch {
    throw new ApiError("Impossible de lire cette image. Choisissez-en une autre.", 0);
  }
  form.append("file", { name: nom, type, size: octets.byteLength, bytes: async () => octets } as unknown as Blob);
  for (const [k, v] of Object.entries(champs)) form.append(k, v);

  const headers: Record<string, string> = { Accept: "application/json" };
  const { data } = await supabase.auth.getSession();
  if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method: "POST", headers, body: form });
  } catch {
    throw new ApiError("Connexion impossible. Vérifiez votre réseau.", 0);
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      json && typeof json === "object" && "error" in json && typeof (json as { error: unknown }).error === "string"
        ? (json as { error: string }).error
        : `Erreur ${res.status}`;
    throw new ApiError(message, res.status, json);
  }
  return json as T;
}
