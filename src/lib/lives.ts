import { useQuery } from "@tanstack/react-query";
import { NativeModules } from "react-native";
import { api } from "./api";
import { useAuth } from "@/providers/AuthProvider";

/** GET /api/lives et /api/lives/[id] (web/app/api/lives). */
export interface LiveResume {
  id: string;
  titre: string | null;
  role: string;
  startedAt: string;
  auteur: { id: string; nom: string; avatarUrl: string | null; hotelId?: string | null };
}
export interface InfosLive extends LiveResume {
  statut: string;
}

/**
 * Les lives utilisent WebRTC (module natif) : présent dans un build de
 * développement ou de production, absent d'Expo Go.
 */
export const livesDisponibles = Boolean(NativeModules.WebRTCModule);

/** Lives en cours (réservés aux comptes connectés, comme sur le web). */
export function useLives() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ["lives", session?.user.id ?? null],
    enabled: Boolean(session),
    refetchInterval: 30_000,
    queryFn: async () => (await api<{ lives: LiveResume[] }>("/api/lives")).lives ?? [],
  });
}

/** Le compte peut-il diffuser (créateur OTELIX ou Miss Wê actif) ? */
export function useEligibiliteLive() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ["lives", "eligibilite", session?.user.id ?? null],
    enabled: Boolean(session),
    queryFn: () => api<{ peutDiffuser: boolean; liveEnCours: string | null }>("/api/lives/eligibilite"),
  });
}

// Messages de données LiveKit encodés en UTF-8 (TextDecoder n'est pas garanti sous Hermes).
export function versOctets(texte: string): Uint8Array<ArrayBuffer> {
  const octets: number[] = [];
  for (const car of texte) {
    let c = car.codePointAt(0)!;
    if (c < 0x80) octets.push(c);
    else if (c < 0x800) octets.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) octets.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else {
      c = Math.min(c, 0x10ffff);
      octets.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
  }
  return new Uint8Array(octets);
}

export function depuisOctets(o: Uint8Array): string {
  let s = "";
  for (let i = 0; i < o.length; ) {
    const b = o[i++];
    let c: number;
    if (b < 0x80) c = b;
    else if (b < 0xe0) c = ((b & 31) << 6) | (o[i++] & 63);
    else if (b < 0xf0) c = ((b & 15) << 12) | ((o[i++] & 63) << 6) | (o[i++] & 63);
    else c = ((b & 7) << 18) | ((o[i++] & 63) << 12) | ((o[i++] & 63) << 6) | (o[i++] & 63);
    s += String.fromCodePoint(c);
  }
  return s;
}
