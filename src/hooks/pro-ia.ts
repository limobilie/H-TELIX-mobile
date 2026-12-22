import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

/**
 * Modules « IA & Analytics » de l'hôtel (web/app/ia/*), calculés uniquement à
 * partir des données réelles de l'établissement : chambres, réservations
 * (hors annulées), personnel, tickets de maintenance et avis clients.
 */

type Chambre = { id: string; type: string | null; tarif_nuit: number | null; statut: string | null };
type Resa = {
  chambre_id: string | null;
  date_arrivee: string;
  date_depart: string;
  montant_total: number | null;
  nb_nuits: number | null;
  statut: string;
};

const JOUR = 86_400_000;
const jourIso = (d: Date) => d.toISOString().slice(0, 10);
const debutJour = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));

/** Nuits d'une réservation (nb_nuits, sinon écart entre les dates). */
function nuits(r: Resa): number {
  if (r.nb_nuits && r.nb_nuits > 0) return r.nb_nuits;
  const n = Math.round((Date.parse(r.date_depart) - Date.parse(r.date_arrivee)) / JOUR);
  return n > 0 ? n : 1;
}

/** Réservation présente la nuit du jour donné (arrivée ≤ jour < départ). */
const presente = (r: Resa, jour: string) => r.date_arrivee.slice(0, 10) <= jour && jour < r.date_depart.slice(0, 10);

async function chargerBase(hotelId: string) {
  const [ch, res] = await Promise.all([
    supabase.from("chambres").select("id,type,tarif_nuit,statut").eq("hotel_id", hotelId),
    supabase
      .from("reservations")
      .select("chambre_id,date_arrivee,date_depart,montant_total,nb_nuits,statut")
      .eq("hotel_id", hotelId)
      .neq("statut", "annulee"),
  ]);
  if (ch.error || res.error) throw new Error("Impossible de charger les données de l'établissement.");
  return { chambres: (ch.data ?? []) as Chambre[], resas: (res.data ?? []) as Resa[] };
}

/** Occupation et revenu d'une nuit donnée. */
function nuitee(resas: Resa[], totalChambres: number, jour: string) {
  const presentes = resas.filter((r) => presente(r, jour));
  const occupees = new Set(presentes.map((r) => r.chambre_id ?? `${r.date_arrivee}-${r.montant_total}`)).size;
  const revenu = presentes.reduce((s, r) => s + (r.montant_total ?? 0) / nuits(r), 0);
  return { occupation: totalChambres ? Math.min(100, Math.round((occupees / totalChambres) * 100)) : 0, revenu: Math.round(revenu) };
}

export type JourYield = { jour: string; occupation: number; revenu: number };
export type DonneesYield = {
  totalChambres: number;
  occupation: number;
  adr: number;
  revpar: number;
  revenuTotal: number;
  /** Occupation moyenne des 7 prochaines nuits, d'après les réservations déjà prises. */
  prevision: number;
  septJours: JourYield[];
};

/** Yield Management : occupation, ADR, RevPAR, 7 dernières nuits et prévision. */
export function useYield(hotelId: string | null | undefined) {
  return useQuery({
    queryKey: ["pro", "ia", "yield", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async (): Promise<DonneesYield> => {
      const { chambres, resas } = await chargerBase(hotelId!);
      const total = chambres.length;
      const occupeesMaintenant = chambres.filter((c) => c.statut === "occupee" || c.statut === "reservee").length;
      const occupation = total ? Math.round((occupeesMaintenant / total) * 100) : 0;
      const revenuTotal = resas.reduce((s, r) => s + (r.montant_total ?? 0), 0);
      const nuitsVendues = resas.reduce((s, r) => s + nuits(r), 0);
      // ADR : revenu moyen par nuit vendue ; RevPAR : ADR × taux d'occupation.
      const adr = nuitsVendues ? Math.round(revenuTotal / nuitsVendues) : 0;
      const revpar = Math.round((occupation / 100) * adr);
      const aujourdhui = debutJour(new Date());
      const septJours = Array.from({ length: 7 }, (_, i) => {
        const jour = jourIso(new Date(aujourdhui.getTime() - (6 - i) * JOUR));
        return { jour, ...nuitee(resas, total, jour) };
      });
      const futures = Array.from({ length: 7 }, (_, i) => nuitee(resas, total, jourIso(new Date(aujourdhui.getTime() + (i + 1) * JOUR))).occupation);
      const prevision = Math.round(futures.reduce((s, v) => s + v, 0) / futures.length);
      return { totalChambres: total, occupation, adr, revpar, revenuTotal, prevision, septJours };
    },
  });
}

export type ActionTarif = "Augmenter" | "Stable" | "Réduire";
export type LigneTarif = {
  type: string;
  nbChambres: number;
  tarifMoyen: number;
  min: number;
  max: number;
  /** Occupation du type sur les 30 dernières nuits. */
  occupation30: number;
  action: ActionTarif;
};
export type DonneesRevenue = { revenuMois: number; occupation30: number; nbTypes: number; lignes: LigneTarif[] };

/** Règle affichée telle quelle à l'écran : forte demande → augmenter, faible → réduire. */
export const SEUILS_TARIF = { augmenter: 80, reduire: 40 };

/** Revenue & Tarifs : grille par type de chambre, occupation des 30 dernières nuits. */
export function useRevenue(hotelId: string | null | undefined) {
  return useQuery({
    queryKey: ["pro", "ia", "revenue", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async (): Promise<DonneesRevenue> => {
      const { chambres, resas } = await chargerBase(hotelId!);
      const aujourdhui = debutJour(new Date());
      const jours30 = Array.from({ length: 30 }, (_, i) => jourIso(new Date(aujourdhui.getTime() - (29 - i) * JOUR)));
      const typeDe = new Map(chambres.map((c) => [c.id, c.type ?? "standard"]));
      const parType = new Map<string, Chambre[]>();
      for (const c of chambres) {
        const t = c.type ?? "standard";
        parType.set(t, [...(parType.get(t) ?? []), c]);
      }
      const nuitsParType = new Map<string, number>();
      for (const jour of jours30) {
        for (const r of resas) {
          if (!r.chambre_id || !presente(r, jour)) continue;
          const t = typeDe.get(r.chambre_id);
          if (t) nuitsParType.set(t, (nuitsParType.get(t) ?? 0) + 1);
        }
      }
      const lignes: LigneTarif[] = [...parType].map(([type, liste]) => {
        const tarifs = liste.map((c) => c.tarif_nuit ?? 0).filter((v) => v > 0);
        const occ = Math.min(100, Math.round(((nuitsParType.get(type) ?? 0) / (liste.length * 30)) * 100));
        return {
          type,
          nbChambres: liste.length,
          tarifMoyen: tarifs.length ? Math.round(tarifs.reduce((s, v) => s + v, 0) / tarifs.length) : 0,
          min: tarifs.length ? Math.min(...tarifs) : 0,
          max: tarifs.length ? Math.max(...tarifs) : 0,
          occupation30: occ,
          action: occ >= SEUILS_TARIF.augmenter ? "Augmenter" : occ <= SEUILS_TARIF.reduire ? "Réduire" : "Stable",
        };
      });
      lignes.sort((a, b) => a.tarifMoyen - b.tarifMoyen);
      const totalNuits = [...nuitsParType.values()].reduce((s, v) => s + v, 0);
      const mois = jourIso(aujourdhui).slice(0, 7);
      const revenuMois = resas.filter((r) => r.date_arrivee.slice(0, 7) === mois).reduce((s, r) => s + (r.montant_total ?? 0), 0);
      return {
        revenuMois,
        occupation30: chambres.length ? Math.min(100, Math.round((totalNuits / (chambres.length * 30)) * 100)) : 0,
        nbTypes: lignes.length,
        lignes,
      };
    },
  });
}

export type DonneesRapport = {
  chiffreAffaires: number;
  reservations: number;
  occupation: number;
  /** Note moyenne des avis clients (sur 5), null sans avis. */
  noteMoyenne: number | null;
  nbAvis: number;
  personnel: number;
  ticketsResolus: number;
};

/** Rapport analytique : chiffres clés de l'établissement. */
export function useRapportIa(hotelId: string | null | undefined) {
  return useQuery({
    queryKey: ["pro", "ia", "rapport", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async (): Promise<DonneesRapport> => {
      const [res, ch, perso, tickets, avis] = await Promise.all([
        supabase.from("reservations").select("montant_total,statut").eq("hotel_id", hotelId!),
        supabase.from("chambres").select("statut").eq("hotel_id", hotelId!),
        supabase.from("personnel").select("id").eq("hotel_id", hotelId!),
        supabase.from("tickets_maintenance").select("statut").eq("hotel_id", hotelId!),
        supabase.from("hotel_reviews").select("rating_global").eq("hotel_id", hotelId!),
      ]);
      if (res.error || ch.error) throw new Error("Impossible de charger le rapport.");
      const valides = ((res.data ?? []) as { montant_total: number | null; statut: string }[]).filter((r) => r.statut !== "annulee");
      const chambres = (ch.data ?? []) as { statut: string | null }[];
      const occupees = chambres.filter((c) => c.statut === "occupee" || c.statut === "reservee").length;
      const notes = ((avis.data ?? []) as { rating_global: number | null }[]).map((a) => a.rating_global).filter((n): n is number => typeof n === "number" && n > 0);
      return {
        chiffreAffaires: valides.reduce((s, r) => s + (r.montant_total ?? 0), 0),
        reservations: valides.length,
        occupation: chambres.length ? Math.round((occupees / chambres.length) * 100) : 0,
        noteMoyenne: notes.length ? Math.round((notes.reduce((s, n) => s + n, 0) / notes.length) * 10) / 10 : null,
        nbAvis: notes.length,
        personnel: perso.data?.length ?? 0,
        ticketsResolus: ((tickets.data ?? []) as { statut: string }[]).filter((t) => t.statut === "resolu").length,
      };
    },
  });
}

/** Nombre de chambres de l'hôtel (valeur de départ du simulateur). */
export function useNombreChambres(hotelId: string | null | undefined) {
  return useQuery({
    queryKey: ["pro", "ia", "nb-chambres", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const { count } = await supabase.from("chambres").select("id", { count: "exact", head: true }).eq("hotel_id", hotelId!);
      return count ?? 0;
    },
  });
}
