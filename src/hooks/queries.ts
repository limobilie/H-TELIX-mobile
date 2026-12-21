import { useQuery } from "@tanstack/react-query";
import { api, ApiError, qs } from "@/lib/api";
import { capitaliser } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { getVisitorId } from "@/lib/visitor";
import type {
  CoupDeCoeur,
  Abonnement,
  BonusSolde,
  CatalogHotel,
  ClientNotification,
  ClientProfile,
  HotelDetail,
  HotelFeedItem,
  MonAvis,
  MonCommentaire,
  PointRouge,
  SejourTimeline,
  StatsVoyage,
  TravelerPublicProfile,
} from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";

/**
 * Flux d'accueil : /api/feed (lib/hotels/feed.ts getHotelFeedItems côté web).
 * Avec videoId (lien de partage /v/<id>), la publication partagée vient en
 * premier, comme sur la page /v/<id> du site.
 */
export function useFeedQuery(videoId?: string | null) {
  return useQuery({
    queryKey: ["feed", videoId ?? null],
    queryFn: async () => (await api<{ items: HotelFeedItem[] }>(`/api/feed${qs({ video: videoId || undefined })}`)).items ?? [],
    staleTime: 60_000,
  });
}

/** Réel : vidéos des comptes suivis (compte requis). */
export function useReelQuery() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["reel", userId],
    enabled: Boolean(userId),
    queryFn: () => api<{ items: HotelFeedItem[]; subscriptionsCount: number }>("/api/feed/reel"),
    staleTime: 60_000,
  });
}

// Même tri que le web : formule Prestige, puis Privilège, puis Gratuit.
const PLAN_RANK: Record<string, number> = { prestige: 0, privilege: 1, gratuit: 2, demo: 2 };

/** Catalogue des établissements — même requête que web/lib/hooks/queries/useHotelCatalog.ts. */
export function useHotelCatalog() {
  return useQuery({
    queryKey: ["hotels", "catalog"],
    staleTime: 3 * 60_000,
    queryFn: async (): Promise<CatalogHotel[]> => {
      const { data, error } = await supabase
        .from("hotels")
        .select(
          "id, nom, pays, ville, quartier, type_etablissement, etoiles, logo_url, cover_url, gallery, features, description, statut, statut_abonnement, plan, created_at, chambres(tarif_nuit)",
        )
        .order("created_at", { ascending: false });
      if (error) throw new Error("Impossible de charger les établissements.");

      type Ligne = CatalogHotel & { statut_abonnement?: string | null };
      return ((data ?? []) as Ligne[])
        .filter((h) => (h.statut?.toLowerCase() === "actif" || h.statut === "active") && h.statut_abonnement !== "suspendu")
        .sort((a, b) => (PLAN_RANK[a.plan ?? "gratuit"] ?? 2) - (PLAN_RANK[b.plan ?? "gratuit"] ?? 2))
        .map((h) => ({
          ...h,
          nom: h.nom?.trim() ?? "",
          pays: capitaliser(h.pays),
          ville: capitaliser(h.ville),
          quartier: h.quartier?.trim() || null,
          chambres: h.chambres ?? [],
        }));
    },
  });
}

/**
 * Fiche publique d'un établissement : /api/hotel-info (colonnes publiques
 * uniquement — jamais de select("*") sur hotels, qui contient des RIB).
 */
export function useHotelDetail(id: string | undefined) {
  return useQuery({
    queryKey: ["hotels", "detail", id],
    enabled: Boolean(id),
    staleTime: 3 * 60_000,
    queryFn: async () => (await api<{ hotel: HotelDetail }>(`/api/hotel-info${qs({ id })}`)).hotel,
  });
}

/** Moyen de reversement de l'hôtel : détermine les frais de service affichés. */
export function useHotelModeVersement(hotelId: string | undefined) {
  return useQuery({
    queryKey: ["hotels", "mode-versement", hotelId],
    enabled: Boolean(hotelId),
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("hotels").select("mode_versement").eq("id", hotelId!).maybeSingle();
      return ((data as { mode_versement?: string | null } | null)?.mode_versement ?? null) as string | null;
    },
  });
}

export type HotelVideo = { id: string; url: string; views: number; thumbnail: string | null };

type LigneVideo = { id: string; video_url: string; thumbnail_url?: string | null };

/** Vidéos actives d'un établissement + vues réelles (même source que la fiche web). */
export function useHotelVideos(hotel: HotelDetail | undefined) {
  return useQuery({
    queryKey: ["hotels", "videos", hotel?.id],
    enabled: Boolean(hotel),
    queryFn: async (): Promise<HotelVideo[]> => {
      const lireVideos = async (): Promise<LigneVideo[]> => {
        const base = () => supabase.from("feed_videos").select("id, video_url, thumbnail_url").eq("hotel_id", hotel!.id).eq("status", "actif");
        const r = await base();
        if (!r.error) return (r.data ?? []) as unknown as LigneVideo[];
        // Base sans la colonne thumbnail_url (même repli que lib/hotels/feed.ts).
        const r2 = await supabase.from("feed_videos").select("id, video_url").eq("hotel_id", hotel!.id).eq("status", "actif");
        return (r2.data ?? []) as unknown as LigneVideo[];
      };
      const [vues, actives] = await Promise.all([
        api<{ byVideo?: Record<string, number> }>(`/api/feed/views${qs({ hotelId: hotel!.id })}`).catch(() => null),
        lireVideos(),
      ]);
      const parUrl = vues?.byVideo ?? {};
      const urls = Array.from(new Set([...(hotel!.videos ?? []), ...actives.map((v) => v.video_url)]));
      return urls.map((url, i) => {
        const ligne = actives.find((v) => v.video_url === url);
        return {
          id: ligne?.id ?? `vid_${i}`,
          url,
          views: typeof parUrl[url] === "number" ? parUrl[url] : 0,
          thumbnail: ligne?.thumbnail_url ?? null,
        };
      });
    },
  });
}

export function useHotelStats(hotelId: string | undefined) {
  return useQuery({
    queryKey: ["hotels", "stats", hotelId],
    enabled: Boolean(hotelId),
    queryFn: () => api<{ sejours: number; abonnements: number }>(`/api/hotel/profil-stats${qs({ hotelId })}`),
  });
}

export function useClientProfile() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["client", "profile", userId],
    enabled: Boolean(userId),
    queryFn: () => api<ClientProfile>("/api/client/profile"),
  });
}

/** Séjours réels du voyageur (même source que le carnet de voyage web). */
export function useClientStays() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["client", "stays", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const r = await api<{ monAnnee?: SejourTimeline[]; villesVisitees?: { ville: string; count: number }[] }>(
        "/api/client/analytics?period=year",
      );
      return {
        // Le plus récent d'abord pour la liste.
        sejours: [...(r.monAnnee ?? [])].reverse(),
        villes: r.villesVisitees ?? [],
      };
    },
  });
}

export function useNotifications() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["client", "notifications", userId],
    enabled: Boolean(userId),
    refetchInterval: 60_000,
    queryFn: () => api<{ notifications: ClientNotification[]; unreadCount: number }>("/api/client/notifications"),
  });
}

/**
 * Profil public d'un voyageur (GET /api/traveler/[id]) — même clé que le web :
 * la réponse dépend de qui regarde, l'identifiant du visiteur en fait partie.
 */
export function useTravelerProfile(idOrUsername: string | undefined, viewerId: string | null) {
  return useQuery<TravelerPublicProfile | null>({
    queryKey: ["traveler", "public-profile", idOrUsername, viewerId ?? "visiteur"],
    enabled: Boolean(idOrUsername),
    retry: 2,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      try {
        const r = await api<{ traveler: TravelerPublicProfile }>(`/api/traveler/${encodeURIComponent(idOrUsername!)}`);
        return r.traveler ?? null;
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
  });
}

/** Solde de points et historique (GET /api/client/bonus). */
export function useBonus() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["client", "bonus", userId],
    enabled: Boolean(userId),
    queryFn: () => api<BonusSolde>("/api/client/bonus"),
  });
}

/** Grattages disponibles du point rouge (GET /api/client/bonus/dot). */
export function usePointRouge() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["client", "point-rouge", userId],
    enabled: Boolean(userId),
    queryFn: () => api<PointRouge>("/api/client/bonus/dot"),
  });
}

/** Statistiques de voyage sur une période (GET /api/client/analytics). */
export function useStatsVoyage(period: "week" | "month" | "year") {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["client", "analytics", userId, period],
    enabled: Boolean(userId),
    queryFn: () => api<StatsVoyage>(`/api/client/analytics${qs({ period })}`),
  });
}

export function useMesCommentaires(enabled = true) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["client", "comments", userId],
    enabled: Boolean(userId) && enabled,
    queryFn: async () => (await api<{ comments: MonCommentaire[] }>("/api/client/comments")).comments ?? [],
  });
}

export function useMesAvis(enabled = true) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["client", "reviews", userId],
    enabled: Boolean(userId) && enabled,
    queryFn: async () => (await api<{ reviews: MonAvis[] }>("/api/client/reviews?mes_avis=true")).reviews ?? [],
  });
}

/** Établissements suivis (table feed_subscriptions, GET /api/feed/favorites?list=true). */
/** Coups de cœur du voyageur (écran Favoris et compteur des Paramètres). */
export function useCoupsDeCoeur() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["favoris", "likes", userId],
    queryFn: async () => {
      const visitorId = await getVisitorId();
      return (await api<{ hotels: CoupDeCoeur[] }>(`/api/feed/likes${qs({ mine: "true", visitorId })}`)).hotels ?? [];
    },
  });
}

export function useMesAbonnements(enabled = true) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["client", "abonnements", userId],
    enabled: Boolean(userId) && enabled,
    queryFn: async () => (await api<{ favorites: Abonnement[] }>("/api/feed/favorites?list=true")).favorites ?? [],
  });
}
