import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { jourPointage } from "./pro-equipe";
import { useTempsReel } from "./pro";

/**
 * Personnel de l'hôtel — mêmes données et mêmes règles que
 * web/app/admin/personnel : équipe et présence réelle du jour, planning
 * hebdomadaire (plannings), tâches (taches via /api/admin/*).
 */

export type Employe = {
  id: string;
  nom: string;
  prenom: string;
  email: string | null;
  telephone: string | null;
  role: string;
  departement: string;
  shift_debut: string | null;
  shift_fin: string | null;
  statut: string;
  performance: number;
  created_at: string;
  code_pin: string | null;
};

type PointagePerso = { personnel_id: string; statut: string; date: string; heure_depart: string | null };

export type StatutTache = "en_attente" | "en_cours" | "terminee";
export type Tache = {
  id: string;
  personnel_id: string | null;
  titre: string;
  type: string;
  priorite: "normale" | "urgente";
  statut: StatutTache;
  notes: string | null;
  created_at: string;
  terminee_at: string | null;
};

export type Planning = {
  id: string;
  personnel_id: string;
  date: string;
  shift_debut: string | null;
  shift_fin: string | null;
  repos: boolean;
};

export const DEPARTEMENTS = ["Front Office", "Ménage", "Restauration", "Maintenance", "Sécurité", "Direction", "Comptabilité", "Stock"];
export const TYPES_TACHE = ["Nettoyage", "Maintenance", "Sécurité", "Room Service", "Autre"];

export type Presence = "en_service" | "parti" | "absent" | "pas_arrive" | "conge" | "suspendu";
export const PRESENCES: Record<Presence, { libelle: string; couleur: string }> = {
  en_service: { libelle: "En service", couleur: "#10B981" },
  parti: { libelle: "Parti", couleur: "rgba(255,255,255,0.5)" },
  absent: { libelle: "Absent", couleur: "#EF4444" },
  pas_arrive: { libelle: "Pas encore arrivé", couleur: "rgba(255,255,255,0.5)" },
  conge: { libelle: "En congé", couleur: "#E11D48" },
  suspendu: { libelle: "Suspendu", couleur: "#EF4444" },
};

/** "08:00:00" → "08:00". */
export const heure = (v: string | null | undefined) => (v ? v.slice(0, 5) : "");
export const heureValide = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** AAAA-MM-JJ en heure locale. */
export function jourLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Lundi de la semaine contenant `d`. */
export function lundiDe(d = new Date()): string {
  const l = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return jourLocal(l);
}

export function joursSemaine(lundi: string): string[] {
  const base = new Date(`${lundi}T12:00:00`);
  return Array.from({ length: 7 }, (_, i) => jourLocal(new Date(base.getFullYear(), base.getMonth(), base.getDate() + i)));
}

export function useEquipe(hotelId: string | null | undefined) {
  const cle = ["pro", "personnel", hotelId] as const;
  useTempsReel(hotelId, ["personnel", "pointages", "taches"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const depuis = new Date();
      depuis.setDate(depuis.getDate() - 30);
      const [personnel, pointages, hotel, taches] = await Promise.all([
        supabase.from("personnel").select("*").eq("hotel_id", hotelId!).order("created_at", { ascending: true }),
        supabase.from("pointages").select("personnel_id, statut, date, heure_depart").eq("hotel_id", hotelId!).gte("date", depuis.toISOString().slice(0, 10)),
        supabase.from("hotels").select("heure_service_debut, heure_service_fin").eq("id", hotelId!).maybeSingle(),
        supabase.from("taches").select("*").eq("hotel_id", hotelId!).order("created_at", { ascending: false }),
      ]);
      if (personnel.error) throw new Error("Impossible de charger le personnel.");
      const h = hotel.data as { heure_service_debut: string | null; heure_service_fin: string | null } | null;
      return {
        employes: (personnel.data ?? []) as Employe[],
        pointages: (pointages.data ?? []) as PointagePerso[],
        taches: (taches.data ?? []) as Tache[],
        horaires: { debut: heure(h?.heure_service_debut) || "08:00", fin: heure(h?.heure_service_fin) || "17:00" },
      };
    },
  });
}

/** Présence réelle du jour, dérivée du pointage (getPresenceKey du web). */
export function presenceDe(e: Employe, pointages: PointagePerso[]): Presence {
  if (e.statut === "suspendu") return "suspendu";
  if (e.statut === "conge") return "conge";
  const p = pointages.find((x) => x.personnel_id === e.id && x.date === jourPointage());
  if (!p) return "pas_arrive";
  if (p.statut === "absent") return "absent";
  if (p.heure_depart || p.statut === "parti") return "parti";
  return "en_service";
}

/** Score d'assiduité sur 30 jours (calcPerf du web, 26 jours attendus). */
export function performanceDe(id: string, pointages: PointagePerso[]): number {
  const pts = pointages.filter((p) => p.personnel_id === id);
  if (!pts.length) return 0;
  const score = pts.reduce((s, p) => s + (p.statut === "present" ? 100 : p.statut === "retard" ? 60 : p.statut === "parti" ? 80 : 0), 0);
  return Math.min(100, Math.round(score / 26));
}

export type FormulaireEmploye = {
  nom: string;
  prenom: string;
  email: string;
  telephone: string;
  role: string;
  departement: string;
  shift_debut: string;
  shift_fin: string;
  code_pin: string;
};

export function useActionsPersonnel(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["pro", "personnel", hotelId] });

  /** Un même PIN partagé par deux employés crée une collision à la borne. */
  const verifierPin = async (pin: string, sauf?: string) => {
    let q = supabase.from("personnel").select("id, nom, prenom").eq("hotel_id", hotelId!).eq("code_pin", pin);
    if (sauf) q = q.neq("id", sauf);
    const { data } = await q.limit(1);
    const c = (data ?? [])[0] as { nom: string; prenom: string } | undefined;
    if (c) throw new Error(`Ce code PIN est déjà utilisé par ${c.prenom} ${c.nom} — choisissez-en un autre.`);
  };

  const enregistrer = useMutation({
    mutationFn: async ({ employe, form }: { employe?: Employe; form: FormulaireEmploye }) => {
      if (!hotelId) throw new Error("Établissement introuvable.");
      if (form.code_pin && !/^\d{4}$/.test(form.code_pin)) throw new Error("Le code PIN doit comporter 4 chiffres.");
      for (const h of [form.shift_debut, form.shift_fin]) {
        if (h && !heureValide(h)) throw new Error("Horaire invalide (format HH:MM).");
      }
      const base = {
        nom: form.nom.trim(),
        prenom: form.prenom.trim(),
        role: form.role.trim(),
        departement: form.departement,
        shift_debut: form.shift_debut || null,
        shift_fin: form.shift_fin || null,
        code_pin: form.code_pin || null,
      };
      if (employe) {
        const pinChange = form.code_pin.length === 4 && form.code_pin !== (employe.code_pin ?? "");
        if (pinChange) await verifierPin(form.code_pin, employe.id);
        const { error } = await supabase
          .from("personnel")
          // Un nouveau PIN repasse par la vérification téléphone (comme le web).
          .update({ ...base, ...(pinChange ? { pin_verifie: false } : {}) })
          .eq("id", employe.id);
        if (error) throw new Error(error.message);
      } else {
        if (form.code_pin.length === 4) await verifierPin(form.code_pin);
        const { error } = await supabase.from("personnel").insert({
          hotel_id: hotelId,
          ...base,
          email: form.email.trim() || null,
          telephone: form.telephone.trim() || null,
          statut: "actif",
          performance: 80,
        });
        if (error) throw new Error(error.message);
      }
    },
    onSuccess: rafraichir,
  });

  const supprimer = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("personnel").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: rafraichir,
  });

  const statutTache = useMutation({
    mutationFn: ({ id, statut }: { id: string; statut: StatutTache }) =>
      api("/api/admin/complete-task", { method: "POST", body: { tacheId: id, statut, hotelId } }),
    onSuccess: () => {
      rafraichir();
      queryClient.invalidateQueries({ queryKey: ["pro", "chambres", hotelId] });
      queryClient.invalidateQueries({ queryKey: ["pro", "menage", hotelId] });
    },
  });

  const creerTache = useMutation({
    mutationFn: async (t: { titre: string; type: string; priorite: "normale" | "urgente"; personnelId: string; notes: string }) => {
      await api("/api/admin/taches", {
        method: "POST",
        body: { titre: t.titre.trim(), type: t.type, priorite: t.priorite, personnel_id: t.personnelId || null, notes: t.notes.trim() || null },
      });
      if (t.personnelId) {
        api("/api/admin/notify-task", {
          method: "POST",
          body: { personnelId: t.personnelId, tacheTitre: t.titre.trim(), tacheType: t.type, priorite: t.priorite },
        }).catch(() => {});
      }
    },
    onSuccess: rafraichir,
  });

  return { enregistrer, supprimer, statutTache, creerTache };
}

export function usePlanning(hotelId: string | null | undefined, lundi: string) {
  const cle = ["pro", "planning", hotelId, lundi] as const;
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const jours = joursSemaine(lundi);
      const { data, error } = await supabase
        .from("plannings")
        .select("*")
        .eq("hotel_id", hotelId!)
        .gte("date", jours[0])
        .lte("date", jours[6]);
      if (error) throw new Error("Impossible de charger le planning.");
      return (data ?? []) as Planning[];
    },
  });
}

export function useEnregistrerCase(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ existant, personnelId, date, repos, debut, fin }: {
      existant?: Planning; personnelId: string; date: string; repos: boolean; debut: string; fin: string;
    }) => {
      if (!hotelId) throw new Error("Établissement introuvable.");
      if (!repos && (!heureValide(debut) || !heureValide(fin))) throw new Error("Horaire invalide (format HH:MM).");
      const payload = { repos, shift_debut: repos ? null : debut, shift_fin: repos ? null : fin };
      const { error } = existant
        ? await supabase.from("plannings").update(payload).eq("id", existant.id)
        : await supabase.from("plannings").insert({ hotel_id: hotelId, personnel_id: personnelId, date, ...payload });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pro", "planning", hotelId] }),
  });
}
