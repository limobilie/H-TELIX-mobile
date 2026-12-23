import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type * as ImagePicker from "expo-image-picker";
import { api, apiEnvoyerImage, qs } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import type { HotelDetail } from "@/lib/types";
import { getVisitorId } from "@/lib/visitor";

/**
 * Données de la fiche hôtel — même sources et mêmes règles que
 * web/app/hotels/[id]/page.tsx (vidéos + likes, recommandations, notifications
 * et listes Abonnements/Fans du propriétaire, photos couverture/logo).
 */

export type VideoProfil = { id: string; url: string; views: number; likes: number; cover: string | null; caption: string | null };

/** Vidéos de l'hôtel (vues et likes réels) et total des likes. */
export function useVideosProfilHotel(hotel: HotelDetail | undefined) {
  return useQuery({
    queryKey: ["hotels", "profil-videos", hotel?.id],
    enabled: Boolean(hotel),
    queryFn: async (): Promise<{ videos: VideoProfil[]; totalLikes: number }> => {
      const h = hotel!;
      const [vues, likes, fv] = await Promise.all([
        api<{ byVideo?: Record<string, number> }>(`/api/feed/views${qs({ hotelId: h.id })}`).catch(() => null),
        api<{ byVideoLikes?: Record<string, number>; totalLikes?: number }>(`/api/feed/likes${qs({ hotelId: h.id })}`).catch(() => null),
        supabase.from("feed_videos").select("id, video_url, caption").eq("hotel_id", h.id).eq("status", "actif"),
      ]);
      const parUrl = vues?.byVideo ?? {};
      const likesParId = likes?.byVideoLikes ?? {};
      const lignes = ((fv.data ?? []) as { id: string; video_url: string; caption: string | null }[]);
      const chambres = h.chambres ?? [];
      const couverture = (i: number) => h.cover_url || chambres[i % (chambres.length || 1)]?.photo_url || null;
      const urls = Array.from(new Set(h.videos ?? []));
      const liste: VideoProfil[] = [];

      if (urls.length) {
        urls.forEach((url, i) => {
          const ligne = lignes.find((l) => l.video_url === url);
          const id = ligne?.id || lignes[i]?.id || "";
          liste.push({ id: id || `vid_${i}`, url, caption: ligne?.caption || null, views: parUrl[url] ?? 0, likes: id ? likesParId[id] ?? 0 : 0, cover: couverture(i) });
        });
      } else {
        lignes.forEach((l, i) => {
          liste.push({ id: l.id, url: l.video_url, caption: l.caption || null, views: parUrl[l.video_url] ?? 0, likes: likesParId[l.id] ?? 0, cover: couverture(i) });
        });
      }
      // Sans vidéo : vignettes des chambres (comme le site).
      if (!liste.length) {
        chambres.forEach((c) => liste.push({ id: c.id, url: c.photo_url || "", views: 0, likes: 0, cover: c.photo_url || h.cover_url || null, caption: null }));
      }
      return { videos: liste, totalLikes: typeof likes?.totalLikes === "number" ? likes.totalLikes : 0 };
    },
  });
}

export type CarteRecommandation = { id: string; nom: string; logo_url: string | null; type: string; lien: string | null; estHotel: boolean };

/** Partenaires actifs puis hôtels actifs (Prestige, puis Privilège), et favoris de l'appelant. */
export function useRecommandations(hotelId: string | undefined) {
  return useQuery({
    queryKey: ["hotels", "recommandations", hotelId],
    enabled: Boolean(hotelId),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const visitorId = await getVisitorId();
      const [p, h, fav] = await Promise.all([
        supabase.from("partenaires").select("id, nom, logo_url, lien, is_platform, ordre").eq("actif", true).order("ordre", { ascending: true }),
        supabase.from("hotels").select("id, nom, logo_url, cover_url, plan, type_etablissement, statut").eq("statut", "actif").neq("id", hotelId!),
        api<{ hotelIds?: string[]; partnerIds?: string[] }>(`/api/feed/favorites${qs({ ids: "true", visitorId })}`).catch(() => null),
      ]);
      type P = { id: string; nom: string; logo_url: string | null; lien: string | null; is_platform: boolean | null };
      type H = { id: string; nom: string; logo_url: string | null; cover_url: string | null; plan: string | null; type_etablissement: string | null };
      const score = (plan: string | null) => {
        const x = (plan || "").toLowerCase();
        if (x === "prestige" || x.includes("400")) return 3;
        if (x === "privilege" || x === "pro" || x.includes("200")) return 2;
        return 1;
      };
      const partenaires: CarteRecommandation[] = ((p.data ?? []) as P[]).map((x) => ({
        id: x.id, nom: x.nom, logo_url: x.logo_url, type: x.is_platform ? "Startup" : "Partenaire", lien: x.lien, estHotel: false,
      }));
      const hotels: CarteRecommandation[] = [...((h.data ?? []) as H[])]
        .sort((a, b) => score(b.plan) - score(a.plan))
        .map((x) => ({ id: x.id, nom: x.nom, logo_url: x.logo_url || x.cover_url, type: x.type_etablissement || "Hôtel", lien: `/hotels/${x.id}`, estHotel: true }));
      const favoris: Record<string, boolean> = {};
      for (const id of [...(fav?.hotelIds ?? []), ...(fav?.partnerIds ?? [])]) favoris[id] = true;
      return { partenaires, hotels, favoris };
    },
  });
}

/** Abonnement / désabonnement à une carte recommandée (hôtel ou partenaire). */
export function useBasculerFavoriCarte(hotelId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (c: CarteRecommandation) => {
      const visitorId = await getVisitorId();
      await api("/api/feed/favorites", {
        method: "POST",
        body: c.estHotel ? { hotelId: c.id, visitorId, action: "toggle" } : { partnerId: c.id, visitorId, action: "toggle" },
      });
    },
    onMutate: (c) => {
      qc.setQueryData<{ partenaires: CarteRecommandation[]; hotels: CarteRecommandation[]; favoris: Record<string, boolean> }>(
        ["hotels", "recommandations", hotelId],
        (d) => (d ? { ...d, favoris: { ...d.favoris, [c.id]: !d.favoris[c.id] } } : d),
      );
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["client", "abonnements"] });
    },
  });
}

export type CompteSocialHotel = { id: string; username: string | null; fullName: string | null; avatarUrl: string | null; isCertified: boolean; followedAt: string; isFollowedBack?: boolean };
export type LieuSocialHotel = { id: string; hotelId: string; partnerId: string | null; nom: string; ville: string; pays: string; logoUrl: string | null; coverUrl: string | null };

/** Abonnements et fans de l'hôtel (/api/hotel/social, vue propriétaire). */
export function useSocialHotel(hotelId: string | undefined, actif: boolean) {
  return useQuery({
    queryKey: ["hotel", "social", hotelId],
    enabled: Boolean(hotelId) && actif,
    staleTime: 60_000,
    queryFn: async () => {
      const j = await api<{ travelers?: CompteSocialHotel[]; places?: LieuSocialHotel[]; fans?: CompteSocialHotel[]; anonymousFans?: number }>(
        `/api/hotel/social${qs({ hotelId })}`,
      );
      return { travelers: j.travelers ?? [], places: j.places ?? [], fans: j.fans ?? [], anonymousFans: Number(j.anonymousFans) || 0 };
    },
  });
}

/** Nouvelle couverture ou nouveau logo (même route que le site, qui met à jour la fiche). */
export async function envoyerPhotoProfilHotel(hotelId: string, type: "cover" | "logo", image: ImagePicker.ImagePickerAsset): Promise<string> {
  const r = await apiEnvoyerImage<{ url?: string; error?: string }>("/api/hotel/upload", image, { hotelId, type });
  if (!r.url) throw new Error(r.error || "Envoi de la photo impossible.");
  return r.url;
}
