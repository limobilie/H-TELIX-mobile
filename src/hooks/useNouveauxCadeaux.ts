import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useBonus, usePointRouge } from "@/hooks/queries";
import { useAuth } from "@/providers/AuthProvider";

/**
 * Nouveaux cadeaux du voyageur — port de web/lib/hooks/useNewGifts.ts :
 *  - gains crédités (transactions de points > 0, cadeau valide) depuis la
 *    dernière visite de l'écran Cadeaux ;
 *  - point rouge à gratter disponible.
 * (La carte « du jour » n'existe plus côté serveur : /api/client/bonus/scratch
 * renvoie toujours canScratchDaily = false.)
 * Dernière visite mémorisée PAR COMPTE, comme sur le web.
 */
const cle = (userId: string) => `otelix_gifts_seen_at:${userId}`;

/** Dernière visite de l'écran Cadeaux (ms), lue avant de marquer les cadeaux comme vus. */
export async function lireVuLe(userId: string): Promise<number> {
  const v = await AsyncStorage.getItem(cle(userId)).catch(() => null);
  return v ? new Date(v).getTime() || 0 : 0;
}

export function useNouveauxCadeaux() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const bonus = useBonus();
  const dot = usePointRouge();

  const vu = useQuery({
    queryKey: ["client", "cadeaux-vus", userId],
    enabled: Boolean(userId),
    staleTime: Infinity,
    queryFn: async () => {
      const v = await AsyncStorage.getItem(cle(userId!));
      return v ? new Date(v).getTime() || 0 : 0;
    },
  });

  const vuLe = vu.data ?? 0;
  const nouveauxGains = vu.isSuccess
    ? (bonus.data?.transactions ?? []).filter(
        (t) => Number(t.points) > 0 && t.cadeauValide !== false && t.createdAt && new Date(t.createdAt).getTime() > vuLe,
      ).length
    : 0;
  const pointRouge = Boolean(dot.data?.canScratch || (dot.data?.available ?? 0) > 0);

  /** À appeler à l'ouverture de l'écran Cadeaux et après un grattage. */
  const marquerVus = useCallback(
    async (auMoins?: string | null) => {
      if (!userId) return;
      const extra = auMoins ? new Date(auMoins).getTime() : 0;
      const precedent = (await AsyncStorage.getItem(cle(userId)).then((v) => (v ? new Date(v).getTime() : 0))) || 0;
      const le = Math.max(Date.now(), Number.isFinite(extra) ? extra : 0, precedent);
      await AsyncStorage.setItem(cle(userId), new Date(le).toISOString());
      queryClient.setQueryData(["client", "cadeaux-vus", userId], le);
    },
    [userId, queryClient],
  );

  return { total: nouveauxGains + (pointRouge ? 1 : 0), nouveauxGains, pointRouge, marquerVus };
}
