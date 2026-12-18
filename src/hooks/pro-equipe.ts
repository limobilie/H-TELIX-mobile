import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useTempsReel, type StatutChambre } from "./pro";

/**
 * Espace hôtelier natif, suite : maintenance, pointage du personnel et fil
 * des notifications — mêmes données et mêmes règles que
 * web/app/admin/maintenance, admin/pointage et admin/notifications.
 */

/** Jour au format des pointages du web (todayISO : date UTC). */
export function jourPointage(): string {
  return new Date().toISOString().slice(0, 10);
}

/* ───────────────────────── Maintenance ───────────────────────── */

export type StatutTicket = "ouvert" | "en_cours" | "resolu" | "ferme";
export type TicketMaintenance = {
  id: string;
  chambre_id: string | null;
  zone: string | null;
  type: string;
  description: string;
  priorite: string;
  statut: StatutTicket;
  created_at: string;
  notes: string | null;
  technicien_nom: string | null;
};

export const TYPES_PANNE = ["Climatisation", "Plomberie", "Électricité", "Serrure", "TV/AV", "Peinture", "Autre"];
export const PRIORITES = ["critique", "haute", "moyenne", "basse"];
/** Étape suivante (STATUS_NEXT du web). */
export const SUITE_TICKET: Record<StatutTicket, StatutTicket | null> = { ouvert: "en_cours", en_cours: "resolu", resolu: "ferme", ferme: null };

export function useMaintenance(hotelId: string | null | undefined) {
  const cle = ["pro", "maintenance", hotelId] as const;
  useTempsReel(hotelId, ["tickets_maintenance", "pointages"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [tickets, chambres, personnel, pointages] = await Promise.all([
        supabase.from("tickets_maintenance").select("*").eq("hotel_id", hotelId!).order("created_at", { ascending: false }),
        supabase.from("chambres").select("id,numero,statut").eq("hotel_id", hotelId!).order("numero"),
        supabase.from("personnel").select("id,nom,prenom").eq("hotel_id", hotelId!).eq("statut", "actif"),
        supabase.from("pointages").select("personnel_id, statut, heure_depart").eq("hotel_id", hotelId!).eq("date", jourPointage()),
      ]);
      if (tickets.error) throw new Error("Impossible de charger les tickets.");
      // Technicien proposé seulement s'il est en service aujourd'hui
      // (pointé, ni absent ni parti) — même règle que le web.
      const enService = new Set(
        ((pointages.data ?? []) as { personnel_id: string; statut: string; heure_depart: string | null }[])
          .filter((p) => p.statut !== "absent" && p.statut !== "parti" && !p.heure_depart)
          .map((p) => p.personnel_id),
      );
      return {
        tickets: (tickets.data ?? []) as TicketMaintenance[],
        chambres: (chambres.data ?? []) as { id: string; numero: string; statut: StatutChambre }[],
        techniciens: ((personnel.data ?? []) as { id: string; nom: string; prenom: string }[]).filter((p) => enService.has(p.id)),
      };
    },
  });
}

export function useActionsMaintenance(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  const rafraichir = () => {
    queryClient.invalidateQueries({ queryKey: ["pro", "maintenance", hotelId] });
    queryClient.invalidateQueries({ queryKey: ["pro", "chambres", hotelId] });
  };

  /** Nouveau ticket ; la chambre concernée passe en maintenance (SignalerModal du web). */
  const creer = useMutation({
    mutationFn: async (p: { type: string; priorite: string; chambreId: string | null; zone: string; description: string; technicien: string }) => {
      const { error } = await supabase.from("tickets_maintenance").insert({
        hotel_id: hotelId,
        chambre_id: p.chambreId,
        zone: p.chambreId ? null : p.zone.trim() || "Zone commune",
        type: p.type,
        priorite: p.priorite,
        description: p.description.trim(),
        statut: "ouvert",
        technicien_nom: p.technicien.trim() || null,
      });
      if (error) throw new Error("Erreur lors de la création.");
      if (p.chambreId) await supabase.from("chambres").update({ statut: "maintenance" }).eq("id", p.chambreId);
    },
    onSettled: rafraichir,
  });

  /**
   * Mise à jour d'un ticket (EditModal du web) ; une chambre dont le ticket
   * est résolu ou fermé redevient libre. Appliqué aussi à l'avancement
   * rapide, pour ne pas laisser une chambre bloquée en maintenance.
   */
  const modifier = useMutation({
    mutationFn: async (p: { ticket: TicketMaintenance; statut: StatutTicket; notes?: string; technicien?: string }) => {
      const patch: Record<string, unknown> = { statut: p.statut };
      if (p.notes !== undefined) patch.notes = p.notes.trim() || null;
      if (p.technicien !== undefined) patch.technicien_nom = p.technicien.trim() || null;
      const { error } = await supabase.from("tickets_maintenance").update(patch).eq("id", p.ticket.id);
      if (error) throw new Error("Erreur lors de la mise à jour.");
      if (p.ticket.chambre_id && (p.statut === "resolu" || p.statut === "ferme")) {
        await supabase.from("chambres").update({ statut: "libre" }).eq("id", p.ticket.chambre_id);
      }
    },
    onSettled: rafraichir,
  });

  return { creer, modifier };
}

/* ───────────────────────── Pointage ───────────────────────── */

export type StatutPointage = "present" | "absent" | "retard" | "parti";
export type Employe = {
  id: string;
  nom: string;
  prenom: string;
  role: string | null;
  departement: string | null;
  shift_debut: string | null;
  shift_fin: string | null;
};
export type Pointage = {
  id: string;
  personnel_id: string;
  date: string;
  heure_arrivee: string | null;
  heure_depart: string | null;
  statut: StatutPointage;
  notes: string | null;
};

export function usePointage(hotelId: string | null | undefined) {
  const cle = ["pro", "pointage", hotelId] as const;
  useTempsReel(hotelId, ["pointages"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [personnel, pointages, hotel] = await Promise.all([
        supabase.from("personnel").select("id,nom,prenom,role,departement,shift_debut,shift_fin,statut").eq("hotel_id", hotelId!).eq("statut", "actif").order("nom"),
        supabase.from("pointages").select("*").eq("hotel_id", hotelId!).eq("date", jourPointage()),
        supabase.from("hotels").select("retard_tolerance_minutes, heure_service_debut").eq("id", hotelId!).maybeSingle(),
      ]);
      if (personnel.error) throw new Error("Impossible de charger le personnel.");
      const h = hotel.data as { retard_tolerance_minutes?: number | null; heure_service_debut?: string | null } | null;
      return {
        personnel: (personnel.data ?? []) as Employe[],
        pointages: (pointages.data ?? []) as Pointage[],
        tolerance: typeof h?.retard_tolerance_minutes === "number" ? h.retard_tolerance_minutes : 15,
        debutService: h?.heure_service_debut ? String(h.heure_service_debut).slice(0, 5) : "08:00",
      };
    },
  });
}

/** Présent ou en retard selon le début de service (calcStatut du web). */
export function statutArrivee(e: Pick<Employe, "shift_debut">, debutService: string, tolerance: number): StatutPointage {
  const maintenant = new Date();
  const [h, m] = (e.shift_debut ?? debutService).split(":").map(Number);
  const debut = new Date(maintenant);
  debut.setHours(h, m, 0, 0);
  return (maintenant.getTime() - debut.getTime()) / 60000 > tolerance ? "retard" : "present";
}

/** Badge du personnel : QR « OTELIX-STAFF:<id> » (QRBadgeModal du web). */
export function lireBadge(contenu: string): string | null {
  return contenu.match(/^OTELIX-STAFF:(.+)$/)?.[1] ?? null;
}

export function usePointer(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    /** pointer() du web : met à jour le pointage du jour ou le crée. */
    mutationFn: async ({ personnelId, statut, existant }: { personnelId: string; statut: StatutPointage; existant?: Pointage }) => {
      const maintenant = new Date().toISOString();
      if (existant) {
        const patch: Partial<Pointage> = { statut };
        if (statut === "parti" && !existant.heure_depart) patch.heure_depart = maintenant;
        const { error } = await supabase.from("pointages").update(patch).eq("id", existant.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase.from("pointages").insert({
          hotel_id: hotelId,
          personnel_id: personnelId,
          date: jourPointage(),
          heure_arrivee: statut !== "absent" ? maintenant : null,
          statut,
        });
        if (error) throw new Error(error.message);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["pro", "pointage", hotelId] }),
  });
}

/* ───────────────────────── Notifications ───────────────────────── */

export type TypeNotif = "reservation" | "checkin" | "checkout" | "maintenance" | "roomservice" | "menage" | "reveille" | "taxi" | "feedback";
export type Notif = { id: string; type: TypeNotif; titre: string; texte: string; date: string; ecran: string };

/** Catégorie d'un ticket (ticketType du web). */
function typeTicket(type: string): TypeNotif {
  const t = type.toLowerCase();
  if (t.includes("ménage") || t === "menage") return "menage";
  if (t.includes("réveil") || t === "reveille") return "reveille";
  if (t === "taxi") return "taxi";
  if (t === "feedback") return "feedback";
  return "maintenance";
}

const LIBELLES_TICKET: Record<string, string> = { maintenance: "Maintenance", menage: "Ménage", reveille: "Réveil", taxi: "Taxi", feedback: "Avis client" };

/**
 * Fil d'activité des 30 derniers jours (buildNotifs du web) : réservations,
 * arrivées, départs, tickets et commandes. Chaque élément ouvre l'écran
 * natif concerné.
 */
export function useNotificationsHotel(hotelId: string | null | undefined) {
  const cle = ["pro", "notifications", hotelId] as const;
  useTempsReel(hotelId, ["reservations", "tickets_maintenance", "commandes_room_service"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const depuis = new Date(Date.now() - 30 * 24 * 3600000).toISOString();
      const [resas, tickets, commandes, chambres, clients] = await Promise.all([
        supabase.from("reservations").select("id,statut,chambre_id,client_id,date_arrivee,created_at,updated_at").eq("hotel_id", hotelId!).gte("created_at", depuis).order("created_at", { ascending: false }),
        supabase.from("tickets_maintenance").select("id,type,description,chambre_id,zone,statut,created_at").eq("hotel_id", hotelId!).gte("created_at", depuis).order("created_at", { ascending: false }),
        supabase.from("commandes_room_service").select("id,items,chambre_id,statut,montant_total,created_at,lieu_service").eq("hotel_id", hotelId!).gte("created_at", depuis).order("created_at", { ascending: false }),
        supabase.from("chambres").select("id,numero").eq("hotel_id", hotelId!),
        supabase.from("clients").select("id,nom,prenom").eq("hotel_id", hotelId!),
      ]);
      const numero = new Map(((chambres.data ?? []) as { id: string; numero: string }[]).map((c) => [c.id, c.numero]));
      const nomClient = new Map(((clients.data ?? []) as { id: string; nom: string; prenom: string }[]).map((c) => [c.id, `${c.prenom} ${c.nom}`.trim()]));
      const liste: Notif[] = [];

      type R = { id: string; statut: string; chambre_id: string; client_id: string; date_arrivee: string; created_at: string; updated_at: string | null };
      for (const r of (resas.data ?? []) as R[]) {
        const qui = `Chambre ${numero.get(r.chambre_id) ?? "?"}${nomClient.get(r.client_id) ? ` · ${nomClient.get(r.client_id)}` : ""}`;
        const arrivee = new Date(r.date_arrivee).toLocaleDateString("fr-FR");
        if (r.statut === "en_attente") liste.push({ id: `resa_${r.id}`, type: "reservation", titre: "Réservation à confirmer", texte: `${qui} · Arrivée ${arrivee}`, date: r.created_at, ecran: "/pro/reservations" });
        else if (r.statut === "confirmee") liste.push({ id: `resa_${r.id}`, type: "reservation", titre: "Nouvelle réservation confirmée", texte: `${qui} · Arrivée ${arrivee}`, date: r.created_at, ecran: "/pro/reservations" });
        else if (r.statut === "check_in") liste.push({ id: `checkin_${r.id}`, type: "checkin", titre: "Arrivée enregistrée", texte: `${qui} · Client enregistré`, date: r.updated_at ?? r.created_at, ecran: "/pro/reservations" });
        else if (r.statut === "check_out") liste.push({ id: `checkout_${r.id}`, type: "checkout", titre: "Départ enregistré", texte: `${qui} · Séjour terminé`, date: r.updated_at ?? r.created_at, ecran: "/pro/menage" });
      }

      type T = { id: string; type: string; description: string; chambre_id: string | null; zone: string | null; created_at: string };
      for (const t of (tickets.data ?? []) as T[]) {
        const type = typeTicket(t.type);
        const lieu = t.chambre_id && numero.get(t.chambre_id) ? `Ch. ${numero.get(t.chambre_id)}` : t.zone ?? "Zone commune";
        const desc = t.description.length > 80 ? `${t.description.slice(0, 80)}…` : t.description;
        liste.push({ id: `ticket_${t.id}`, type, titre: `${LIBELLES_TICKET[type]} — ${t.type}`, texte: `${lieu} · ${desc}`, date: t.created_at, ecran: type === "menage" ? "/pro/menage" : "/pro/maintenance" });
      }

      type O = { id: string; items: unknown; chambre_id: string | null; montant_total: number; created_at: string; lieu_service: string | null };
      for (const o of (commandes.data ?? []) as O[]) {
        const items = (Array.isArray(o.items) ? o.items : []) as { nom: string; quantite: number }[];
        const apercu = items.slice(0, 2).map((i) => `${i.quantite}× ${i.nom}`).join(", ");
        const lieu = o.chambre_id && numero.get(o.chambre_id) ? `Ch. ${numero.get(o.chambre_id)}` : "Chambre inconnue";
        liste.push({
          id: `order_${o.id}`,
          type: "roomservice",
          titre: o.lieu_service === "restaurant" ? "Nouvelle commande à servir au restaurant" : "Nouvelle commande Room Service",
          texte: `${lieu} · ${apercu}${items.length > 2 ? ` +${items.length - 2} article(s)` : ""} · ${(o.montant_total ?? 0).toLocaleString("fr-FR")} FCFA`,
          date: o.created_at,
          ecran: "/pro/room-service",
        });
      }

      return liste.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 80);
    },
  });
}

const CLE_LUES = "otelix.pro.notifications-lues";

/** Notifications déjà lues, gardées sur l'appareil (localStorage sur le web). */
export function useNotifsLues() {
  const [lues, setLues] = useState<Set<string>>(new Set());
  useEffect(() => {
    AsyncStorage.getItem(CLE_LUES)
      .then((v) => { if (v) setLues(new Set(JSON.parse(v) as string[])); })
      .catch(() => {});
  }, []);
  const marquer = useCallback((ids: string[]) => {
    setLues((avant) => {
      const suite = new Set([...avant, ...ids]);
      // Taille bornée : seules les plus récentes servent (fil de 80 éléments).
      AsyncStorage.setItem(CLE_LUES, JSON.stringify([...suite].slice(-500))).catch(() => {});
      return suite;
    });
  }, []);
  return { lues, marquer };
}

/* ───────────────────────── Conciergerie ───────────────────────── */

/**
 * Traitement d'une demande client (web/app/admin/conciergerie-support) :
 * statut et note interne seulement — contrairement à la page Maintenance,
 * le site ne libère pas la chambre ici.
 */
export function useTraiterDemande(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, statut, notes }: { id: string; statut: StatutTicket; notes: string }) => {
      const { error } = await supabase.from("tickets_maintenance").update({ statut, notes: notes.trim() || null }).eq("id", id);
      if (error) throw new Error("Erreur lors de la mise à jour.");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pro", "maintenance", hotelId] }),
  });
}
