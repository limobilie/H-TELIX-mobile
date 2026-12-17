import { API_URL } from "./config";
import { supabase } from "./supabase";

export class ApiError extends Error {
  constructor(message: string, public status: number, public body: unknown = null) {
    super(message);
  }
}

type Options = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

/**
 * Appelle une route /api/* du site web OTELIX. Si une session existe, le
 * jeton est envoyé en `Authorization: Bearer` : les routes du web le
 * reconnaissent déjà (lib/api/security.ts getAuthedUser, getSafeUser).
 */
export async function api<T = unknown>(path: string, { method = "GET", body, signal }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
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
  // React Native : un fichier se joint sous la forme { uri, name, type }.
  form.append("file", { uri: image.uri, name: nom, type } as unknown as Blob);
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
