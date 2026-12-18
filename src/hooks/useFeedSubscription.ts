import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { api, ApiError, qs } from "@/lib/api";
import { getVisitorId } from "@/lib/visitor";

type Cible = { hotelId?: string | null; partnerId?: string | null; travelerId?: string | null };
type Etat = { isSubscribed: boolean; totalSubscribers: number; isSelf?: boolean };

/**
 * Bouton « + » de l'avatar dans le flux — même logique que
 * web/lib/hooks/useFeedSubscription.ts :
 *  - voyageur → /api/feed/follow-traveler (compte requis) ;
 *  - partenaire / hôtel → /api/feed/subscribe (visiteur accepté).
 */
export function useFeedSubscription({ hotelId, partnerId, travelerId }: Cible) {
  const queryClient = useQueryClient();
  const kind: "traveler" | "partnerId" | "hotelId" = travelerId ? "traveler" : partnerId ? "partnerId" : "hotelId";
  const targetId = travelerId || partnerId || hotelId || "";
  const queryKey = ["feed-subscription", kind, targetId] as const;

  const { data } = useQuery<Etat>({
    queryKey,
    enabled: Boolean(targetId),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (kind === "traveler") {
        const r = await api<{ isFollowing?: boolean; followersCount?: number; isSelf?: boolean }>(
          `/api/feed/follow-traveler${qs({ travelerId: targetId })}`,
        ).catch(() => null);
        return { isSubscribed: Boolean(r?.isFollowing), totalSubscribers: Number(r?.followersCount) || 0, isSelf: Boolean(r?.isSelf) };
      }
      const visitorId = await getVisitorId();
      const r = await api<{ isSubscribed?: boolean; totalSubscribers?: number }>(
        `/api/feed/subscribe${qs({ [kind]: targetId, visitorId })}`,
      ).catch(() => null);
      return { isSubscribed: Boolean(r?.isSubscribed), totalSubscribers: Number(r?.totalSubscribers) || 0 };
    },
  });

  const mutation = useMutation({
    mutationFn: async (): Promise<Etat> => {
      if (kind === "traveler") {
        const r = await api<{ isFollowing?: boolean; followersCount?: number }>("/api/feed/follow-traveler", {
          method: "POST",
          body: { travelerId: targetId, action: "toggle" },
        });
        return { isSubscribed: Boolean(r.isFollowing), totalSubscribers: Number(r.followersCount) || 0 };
      }
      const visitorId = await getVisitorId();
      const r = await api<{ isSubscribed?: boolean; totalSubscribers?: number }>("/api/feed/subscribe", {
        method: "POST",
        body: { [kind]: targetId, action: "toggle", visitorId },
      });
      return { isSubscribed: Boolean(r.isSubscribed), totalSubscribers: Number(r.totalSubscribers) || 0 };
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<Etat>(queryKey);
      queryClient.setQueryData<Etat>(queryKey, (old) => ({
        ...old,
        isSubscribed: !old?.isSubscribed,
        totalSubscribers: Math.max(0, (old?.totalSubscribers || 0) + (old?.isSubscribed ? -1 : 1)),
      }));
      return { previous };
    },
    onError: (err, _v, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(queryKey, ctx.previous);
      // S'abonner à un voyageur demande un compte.
      if (err instanceof ApiError && err.status === 401) router.push("/connexion");
    },
    onSuccess: (etat) => {
      queryClient.setQueryData<Etat>(queryKey, (old) => ({ ...old, ...etat }));
      queryClient.invalidateQueries({ queryKey: ["reel"] });
    },
  });

  return {
    canSubscribe: Boolean(targetId) && !data?.isSelf,
    isSubscribed: Boolean(data?.isSubscribed),
    totalSubscribers: data?.totalSubscribers ?? 0,
    isPending: mutation.isPending,
    /** Vrai une fois l'état réel relu sur le serveur. */
    charge: data !== undefined,
    toggle: () => {
      if (targetId && !mutation.isPending) mutation.mutate();
    },
  };
}
