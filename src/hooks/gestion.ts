import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { mfaRequis } from "@/hooks/superadmin";
import { useAuth } from "@/providers/AuthProvider";

/* Gestionnaires partagés entre le superadmin et le responsable commercial
   (mêmes routes /api/superadmin/*, autorisées côté serveur pour ces rôles). */

export type StatsPartenaire = { videos: number; views: number; likes: number; comments: number; favorites: number };
export type PartenaireGestion = {
  id: string;
  nom: string;
  logo_url: string;
  cover_url?: string | null;
  lien: string | null;
  description: string | null;
  actif: boolean;
  is_platform: boolean;
  ordre: number;
  created_at: string;
  stats?: StatsPartenaire;
};

export function usePartenairesGestion() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["gestion", "partenaires", userId],
    enabled: Boolean(userId),
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: async () => {
      const d = await api<PartenaireGestion[] | null>("/api/superadmin/partenaires");
      return Array.isArray(d) ? d : [];
    },
  });
}

export function enregistrerPartenaireGestion(corps: Record<string, unknown>, id?: string) {
  return api<unknown>("/api/superadmin/partenaires", { method: id ? "PATCH" : "POST", body: id ? { id, ...corps } : corps });
}

export function supprimerPartenaireGestion(id: string) {
  return api<unknown>("/api/superadmin/partenaires", { method: "DELETE", body: { id } });
}
