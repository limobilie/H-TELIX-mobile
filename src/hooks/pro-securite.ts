import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";

/**
 * Sécurité & Conformité (web/app/admin/securite) : journal d'activité de
 * l'hôtel, comptes rattachés, réglages du pointage. Lectures soumises au RLS ;
 * le rôle passe par /api/admin/personnel/role (profiles.role est protégé).
 */
export type NiveauJournal = "info" | "success" | "warning" | "error";

export type EvenementJournal = { id: string; date: string; evenement: string; auteur: string; niveau: NiveauJournal; action: string };

export type CompteHotel = { id: string; nom: string | null; prenom: string | null; role: string; created_at: string; email: string | null };

export type DonneesSecurite = {
  journal: EvenementJournal[];
  comptes: CompteHotel[];
  toleranceRetard: number | null;
  serviceDebut: string | null;
  serviceFin: string | null;
};

type LigneJournal = { id: string; created_at: string; actor_name: string | null; action: string; detail: string | null; level: NiveauJournal | null };

export function useSecurite(hotelId: string | null | undefined) {
  return useQuery({
    queryKey: ["pro", "securite", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async (): Promise<DonneesSecurite> => {
      const [activite, profils, moi, hotel] = await Promise.all([
        supabase
          .from("hotel_activity_logs")
          .select("id,created_at,actor_name,action,detail,level")
          .eq("hotel_id", hotelId!)
          .order("created_at", { ascending: false })
          .limit(100),
        supabase.from("profiles").select("id,nom,prenom,role,hotel_id,created_at").eq("hotel_id", hotelId!),
        supabase.auth.getUser(),
        supabase.from("hotels").select("retard_tolerance_minutes, heure_service_debut, heure_service_fin").eq("id", hotelId!).maybeSingle(),
      ]);
      if (activite.error) throw activite.error;
      const user = moi.data.user;

      const journal: EvenementJournal[] = ((activite.data ?? []) as LigneJournal[]).map((a) => ({
        id: a.id,
        date: a.created_at,
        evenement: a.detail ?? a.action,
        auteur: a.actor_name ?? "—",
        niveau: a.level ?? "info",
        action: a.action,
      }));
      // Dernière connexion du compte : seule information d'authentification disponible (comme le site).
      if (user?.last_sign_in_at) {
        journal.push({
          id: "auth_login",
          date: user.last_sign_in_at,
          evenement: "Connexion administrateur",
          auteur: user.email ?? "—",
          niveau: "info",
          action: "LOGIN",
        });
      }
      journal.sort((x, y) => new Date(y.date).getTime() - new Date(x.date).getTime());

      // Seul l'e-mail du compte connecté est connu ici : jamais d'adresse reconstituée.
      const comptes = ((profils.data ?? []) as Omit<CompteHotel, "email">[]).map((p) => ({
        ...p,
        email: p.id === user?.id ? user?.email ?? null : null,
      }));

      const h = hotel.data as { retard_tolerance_minutes: number | null; heure_service_debut: string | null; heure_service_fin: string | null } | null;
      return {
        journal,
        comptes,
        toleranceRetard: typeof h?.retard_tolerance_minutes === "number" ? h.retard_tolerance_minutes : null,
        serviceDebut: h?.heure_service_debut ? h.heure_service_debut.slice(0, 5) : null,
        serviceFin: h?.heure_service_fin ? h.heure_service_fin.slice(0, 5) : null,
      };
    },
  });
}

export function changerRole(profileId: string, role: string) {
  return api("/api/admin/personnel/role", { method: "PATCH", body: { profileId, role } });
}

export async function enregistrerToleranceRetard(hotelId: string, minutes: number) {
  const { error } = await supabase.from("hotels").update({ retard_tolerance_minutes: minutes }).eq("id", hotelId);
  if (error) throw error;
}

export async function enregistrerHorairesService(hotelId: string, debut: string, fin: string) {
  const { error } = await supabase.from("hotels").update({ heure_service_debut: debut, heure_service_fin: fin }).eq("id", hotelId);
  if (error) throw error;
}
