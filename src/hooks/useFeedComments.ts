import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import type { CommentItem } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Commentaires d'une vidéo — même règle que web/lib/hooks/useFeedComments.ts :
 * chaque vidéo a son propre fil (video_id), jamais celui de l'hôtel.
 */
export function useFeedComments(videoId: string | null | undefined, enabled: boolean) {
  const queryClient = useQueryClient();
  const id = videoId && UUID.test(videoId) ? videoId : "";
  const key = ["feed", "comments", id] as const;

  const query = useQuery({
    queryKey: key,
    enabled: Boolean(id) && enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const r = await api<{ comments?: CommentItem[]; count?: number }>(`/api/feed/comments${qs({ videoId: id })}`);
      return { comments: r.comments ?? [], count: r.count ?? r.comments?.length ?? 0 };
    },
  });

  const ajout = useMutation({
    mutationFn: ({ text, author }: { text: string; author: string }) =>
      api("/api/feed/comments", { method: "POST", body: { videoId: id, content: text, authorName: author } }),
    onMutate: async ({ text, author }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const avant = queryClient.getQueryData<{ comments: CommentItem[]; count: number }>(key);
      const temporaire: CommentItem = {
        id: `temp_${Date.now()}`,
        author,
        text,
        createdAt: new Date().toISOString(),
        likes: 0,
        isMine: true,
      };
      queryClient.setQueryData(key, {
        comments: [temporaire, ...(avant?.comments ?? [])],
        count: (avant?.count ?? 0) + 1,
      });
      return { avant };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.avant) queryClient.setQueryData(key, ctx.avant);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  return {
    comments: query.data?.comments ?? [],
    commentCount: query.data?.count ?? 0,
    loading: query.isLoading,
    canComment: Boolean(id),
    addComment: async (text: string, author: string) => {
      const t = text.trim();
      if (!t || !id) return false;
      try {
        await ajout.mutateAsync({ text: t, author });
        return true;
      } catch {
        return false;
      }
    },
  };
}
