import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { isoJour } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useTempsReel } from "./pro";

/**
 * Statistiques de l'hôtel : mêmes données et mêmes calculs que le tableau de
 * bord web (web/app/admin/dashboard/page.tsx) — client Supabase soumis au
 * RLS, avis via /api/admin/reviews, vues et boosts via /api/feed/*.
 */

export const CATEGORIES_DEPENSE = ["fournitures", "maintenance", "personnel", "electricite", "eau", "autre"] as const;
export type CategorieDepense = (typeof CATEGORIES_DEPENSE)[number];

export type Depense = { id: string; montant: number; motif: string; categorie: string; date_depense: string; created_at: string };
export type TicketActif = { id: string; type: string; priorite: string; statut: string; chambre: string };
export type AvisRecent = { id: string; client_nom: string | null; rating_global: number | null; commentaire: string | null; reponse_hotel: string | null; created_at: string };
export type LigneRevenus = { cle: string; nb: number; total: number };
export type VideoStat = { url: string; vues: number; boostee: boolean };

type Resa = { statut: string; chambre_id: string; montant_total: number | null; date_arrivee: string; date_depart: string; created_at: string };
type Commande = { montant_total: number | null; created_at: string };

const somme = (l: { v: number }[]) => l.reduce((s, x) => s + x.v, 0);

export function useStatistiquesHotel(hotelId: string | null | undefined) {
  const cle = ["pro", "statistiques", hotelId] as const;
  useTempsReel(hotelId, ["reservations", "chambres", "tickets_maintenance", "commandes_room_service", "depenses"], cle);

  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const jour = isoJour(0);
      const hier = isoJour(-1);
      const estJour = (iso?: string | null) => !!iso && iso.slice(0, 10) === jour;
      const estHier = (iso?: string | null) => !!iso && iso.slice(0, 10) === hier;

      const [hotel, chambres, reservations, tickets, walkins, commandes, depenses, avis, vues, boosts] = await Promise.all([
        supabase.from("hotels").select("nom, nb_chambres, videos").eq("id", hotelId!).maybeSingle(),
        supabase.from("chambres").select("id, numero, statut").eq("hotel_id", hotelId!),
        supabase.from("reservations").select("statut, chambre_id, montant_total, date_arrivee, date_depart, created_at").eq("hotel_id", hotelId!),
        supabase.from("tickets_maintenance").select("id, type, priorite, statut, chambre_id").eq("hotel_id", hotelId!).neq("statut", "resolu").neq("statut", "ferme"),
        supabase
          .from("checkin_demandes")
          .select("montant_paye, created_at")
          .eq("hotel_id", hotelId!)
          .eq("statut", "approuve")
          .not("facture_ref", "is", null)
          .not("montant_paye", "is", null),
        supabase.from("commandes_room_service").select("montant_total, created_at").eq("hotel_id", hotelId!).neq("statut", "annule"),
        supabase.from("depenses").select("*").eq("hotel_id", hotelId!).in("date_depense", [jour, hier]).order("created_at", { ascending: false }),
        api<{ reviews: AvisRecent[]; stats?: { averageRating?: number } }>("/api/admin/reviews").catch(() => null),
        api<{ totalViews?: number; byVideo?: Record<string, number> }>(`/api/feed/views?hotelId=${encodeURIComponent(hotelId!)}`).catch(() => null),
        api<{ activeBoosts?: { video_url: string }[] }>(`/api/feed/boost?hotelId=${encodeURIComponent(hotelId!)}`).catch(() => null),
      ]);
      if (reservations.error) throw new Error("Impossible de charger les statistiques.");

      const listeChambres = (chambres.data ?? []) as { id: string; numero: string; statut: string | null }[];
      const resas = (reservations.data ?? []) as Resa[];
      const total = listeChambres.length;

      // Occupation : chambres « occupée » maintenant, comparée aux séjours d'hier.
      const occupation = total ? Math.round((listeChambres.filter((c) => c.statut === "occupee").length / total) * 100) : 0;
      const occupeesHier = new Set(
        resas.filter((r) => r.statut !== "annulee" && r.date_arrivee <= hier && r.date_depart >= hier).map((r) => r.chambre_id),
      );
      const occupationHier = total ? Math.round((occupeesHier.size / total) * 100) : 0;

      // Revenus : hébergement + walk-in + restauration − dépenses du jour.
      const actives = resas.filter((r) => r.statut !== "annulee").map((r) => ({ v: Number(r.montant_total) || 0, d: r.created_at }));
      const walk = ((walkins.data ?? []) as { montant_paye: number | null; created_at: string }[]).map((w) => ({ v: Number(w.montant_paye) || 0, d: w.created_at }));
      const resto = ((commandes.data ?? []) as Commande[]).map((c) => ({ v: Number(c.montant_total) || 0, d: c.created_at }));
      const deps = (depenses.data ?? []) as Depense[];
      const depensesJour = deps.filter((d) => d.date_depense === jour);
      const totalDepJour = depensesJour.reduce((s, d) => s + Number(d.montant), 0);
      const totalDepHier = deps.filter((d) => d.date_depense === hier).reduce((s, d) => s + Number(d.montant), 0);

      const hebergement = somme(actives);
      const walkin = somme(walk);
      const restauration = somme(resto);
      const duJour = (l: { v: number; d: string }[]) => somme(l.filter((x) => estJour(x.d)));
      const dHier = (l: { v: number; d: string }[]) => somme(l.filter((x) => estHier(x.d)));
      const netJour = duJour(actives) + duJour(walk) + duJour(resto) - totalDepJour;
      const netHier = dHier(actives) + dHier(walk) + dHier(resto) - totalDepHier;
      const evolutionRevenus = netHier !== 0 ? Math.round(((netJour - netHier) / Math.abs(netHier)) * 100) : netJour > 0 ? 100 : 0;

      // Historique mensuel des réservations payantes (clé AAAA-MM).
      const parMois: Record<string, LigneRevenus> = {};
      for (const r of resas) {
        const m = Number(r.montant_total) || 0;
        if (r.statut === "annulee" || m <= 0 || !r.created_at) continue;
        const k = r.created_at.slice(0, 7);
        parMois[k] ??= { cle: k, nb: 0, total: 0 };
        parMois[k].nb += 1;
        parMois[k].total += m;
      }

      const numero = (id: string | null) => listeChambres.find((c) => c.id === id)?.numero ?? null;
      const listeTickets = ((tickets.data ?? []) as { id: string; type: string; priorite: string; statut: string; chambre_id: string | null }[]).map(
        (t): TicketActif => ({ id: t.id, type: t.type, priorite: t.priorite, statut: t.statut, chambre: numero(t.chambre_id) ?? "Zone" }),
      );

      const h = hotel.data as { nom: string | null; nb_chambres: number | null; videos: string[] | null } | null;
      const boostees = new Set((boosts?.activeBoosts ?? []).map((b) => b.video_url));
      const parVideo = vues?.byVideo ?? {};
      const videos: VideoStat[] = (Array.isArray(h?.videos) ? h!.videos.filter(Boolean) : []).map((url) => ({
        url,
        vues: parVideo[url] ?? 0,
        boostee: boostees.has(url),
      }));

      const listeAvis = avis?.reviews ?? [];

      return {
        nomHotel: h?.nom ?? null,
        capacite: h?.nb_chambres ?? total,
        occupation,
        evolutionOccupation: occupation - occupationHier,
        revenus: { total: hebergement + walkin + restauration - totalDepJour, hebergement, walkin, restauration, depenses: totalDepJour },
        evolutionRevenus,
        clientsPresents: resas.filter((r) => r.statut === "check_in").length,
        tickets: listeTickets,
        vuesTotal: typeof vues?.totalViews === "number" ? vues.totalViews : 0,
        videos,
        nbBoosts: boostees.size,
        avis: {
          total: listeAvis.length,
          moyenne: listeAvis.length ? avis?.stats?.averageRating ?? 5 : 0,
          enAttente: listeAvis.filter((a) => !a.reponse_hotel).length,
          recents: listeAvis.slice(0, 3),
        },
        historique: Object.values(parMois).sort((a, b) => b.cle.localeCompare(a.cle)),
        depensesJour,
      };
    },
  });
}

/** Ajout d'une dépense du jour (même insertion que le formulaire du web). */
export function useAjouterDepense(hotelId: string | null | undefined, userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (p: { montant: number; motif: string; categorie: CategorieDepense }) => {
      const { error } = await supabase.from("depenses").insert({
        hotel_id: hotelId!,
        created_by: userId!,
        montant: p.montant,
        motif: p.motif.trim(),
        categorie: p.categorie,
        date_depense: isoJour(0),
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pro", "statistiques", hotelId] }),
  });
}

export function useSupprimerDepense(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("depenses").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pro", "statistiques", hotelId] }),
  });
}
