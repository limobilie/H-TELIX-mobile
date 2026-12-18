import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/AuthProvider";
import type { PlanHotel } from "@/lib/espaces";

/**
 * Espace hôtelier natif : mêmes données et mêmes règles que les pages
 * web/app/admin/reservations et admin/dashboard (client Supabase soumis au
 * RLS, routes /api/admin/* pour les actions qui préviennent le client).
 */

export type StatutReservation = "confirmee" | "check_in" | "check_out" | "annulee" | "en_attente" | "terminee";

export type ReservationHotel = {
  id: string;
  chambre_id: string;
  client_id: string;
  date_arrivee: string;
  date_depart: string;
  montant_total: number;
  statut: StatutReservation;
  canal: string | null;
  notes: string | null;
  moyen_paiement: string | null;
  statut_paiement: "non_requis" | "en_attente" | "paye" | "echoue" | null;
  mode_facturation: "nuitee" | "mensuel" | "heure" | null;
  heure_arrivee: string | null;
  duree_heures: number | null;
};
export type ClientHotel = { id: string; nom: string; prenom: string; email: string | null; telephone: string | null; tier: string | null };
export type ChambreHotel = { id: string; numero: string; type: string; tarif_nuit: number | null; statut: string | null };

export type InfosPro = { userId: string; role: string; hotelId: string | null; prenom: string | null; nom: string | null };

/** Rôle, hôtel et identité du compte (/api/auth/role, comme le web). */
export function useInfosPro() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["pro", "infos", userId],
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    queryFn: () => api<InfosPro>("/api/auth/role"),
  });
}

/** Réservations, clients et chambres de l'hôtel, tenus à jour en temps réel. */
export function useDonneesHotel(hotelId: string | null | undefined) {
  const cle = ["pro", "hotel", hotelId] as const;

  const requete = useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [res, cl, ch] = await Promise.all([
        supabase.from("reservations").select("*").eq("hotel_id", hotelId!).order("date_arrivee", { ascending: false }),
        supabase.from("clients").select("id,nom,prenom,email,telephone,tier").eq("hotel_id", hotelId!),
        supabase.from("chambres").select("id,numero,type,tarif_nuit,statut").eq("hotel_id", hotelId!),
      ]);
      if (res.error) throw new Error("Impossible de charger les réservations.");
      return {
        reservations: (res.data ?? []) as ReservationHotel[],
        clients: (cl.data ?? []) as ClientHotel[],
        chambres: (ch.data ?? []) as ChambreHotel[],
      };
    },
  });

  // Nouvelles réservations et changements de statut, comme la page web.
  useTempsReel(hotelId, ["reservations", "chambres"], cle);

  return requete;
}

let numeroCanal = 0;

/**
 * Recharge la requête `cle` à chaque changement des tables de l'hôtel
 * (Supabase Realtime, comme les pages web). Un canal unique par abonnement :
 * deux écrans empilés ne se coupent pas l'un l'autre en se fermant.
 */
export function useTempsReel(hotelId: string | null | undefined, tables: string[], cle: readonly unknown[]) {
  const queryClient = useQueryClient();
  const cleTexte = JSON.stringify(cle);
  const tablesTexte = tables.join(",");
  useEffect(() => {
    if (!hotelId) return;
    const queryKey = JSON.parse(cleTexte) as unknown[];
    let canal = supabase.channel(`pro-${tablesTexte}-${hotelId}-${++numeroCanal}`);
    for (const table of tablesTexte.split(",")) {
      canal = canal.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `hotel_id=eq.${hotelId}` },
        () => { queryClient.invalidateQueries({ queryKey }); },
      );
    }
    canal.subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [hotelId, tablesTexte, cleTexte, queryClient]);
}

/** Formule et services cochés de l'hôtel (verrous du menu, comme le site). */
export function usePlanHotel(hotelId: string | null | undefined) {
  return useQuery({
    queryKey: ["pro", "plan", hotelId],
    enabled: Boolean(hotelId),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<PlanHotel> => {
      const { data } = await supabase.from("hotels").select("plan, features").eq("id", hotelId!).maybeSingle();
      const h = data as { plan: string | null; features: string[] | null } | null;
      return { plan: h?.plan ?? null, features: h?.features ?? [] };
    },
  });
}

/** Identifiant de l'hôtel du compte connecté et nom de l'acteur pour le journal. */
export function useHotelPro() {
  const infos = useInfosPro();
  const d = infos.data;
  return {
    chargement: infos.isLoading,
    hotelId: d?.hotelId ?? null,
    acteur: d ? { id: d.userId, nom: `${d.prenom ?? ""} ${d.nom ?? ""}`.trim() || "Équipe" } : null,
  };
}

/* ───────────────────────── Chambres ───────────────────────── */

export type StatutChambre = "libre" | "occupee" | "nettoyage" | "reservee" | "maintenance";
export type Chambre = {
  id: string;
  numero: string;
  type: string;
  etage: number | null;
  statut: StatutChambre;
  tarif_nuit: number | null;
  capacite: number | null;
  photo_url: string | null;
};

export function useChambres(hotelId: string | null | undefined) {
  const cle = ["pro", "chambres", hotelId] as const;
  useTempsReel(hotelId, ["chambres"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chambres")
        .select("id,numero,type,etage,statut,tarif_nuit,capacite,photo_url")
        .eq("hotel_id", hotelId!)
        .order("numero");
      if (error) throw new Error("Impossible de charger les chambres.");
      return (data ?? []) as Chambre[];
    },
  });
}

/** Statut rapide d'une chambre (handleStatusChange de web/app/admin/chambres). */
export function useStatutChambre(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, statut }: { id: string; statut: StatutChambre }) => {
      const { error } = await supabase.from("chambres").update({ statut }).eq("id", id);
      if (error) throw new Error(`Échec du changement de statut : ${error.message}`);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["pro", "chambres", hotelId] }),
  });
}

export type SejourChambre = { id: string; date_arrivee: string; date_depart: string; montant_total: number; statut: StatutReservation; client: string };

/** 20 derniers séjours d'une chambre (openHistorique du web). */
export function useHistoriqueChambre(chambreId: string | null) {
  return useQuery({
    queryKey: ["pro", "historique-chambre", chambreId],
    enabled: Boolean(chambreId),
    queryFn: async () => {
      const { data } = await supabase
        .from("reservations")
        .select("id,date_arrivee,date_depart,montant_total,statut,clients(nom,prenom)")
        .eq("chambre_id", chambreId!)
        .order("date_arrivee", { ascending: false })
        .limit(20);
      type Ligne = Omit<SejourChambre, "client"> & { clients: { nom: string | null; prenom: string | null } | null };
      return ((data ?? []) as unknown as Ligne[]).map((r) => ({
        id: r.id,
        date_arrivee: r.date_arrivee,
        date_depart: r.date_depart,
        montant_total: r.montant_total,
        statut: r.statut,
        client: `${r.clients?.prenom ?? ""} ${r.clients?.nom ?? ""}`.trim() || "—",
      }));
    },
  });
}

/* ───────────────────────── Ménage ───────────────────────── */

export type Employe = { id: string; prenom: string; nom: string; role: string | null; departement: string | null };
export type TicketMenage = {
  id: string;
  chambre_id: string | null;
  zone: string | null;
  type: string;
  description: string;
  statut: "ouvert" | "en_cours" | "resolu" | "ferme";
  created_at: string;
  notes: string | null;
};

/** Demandes de ménage et personnel en service aujourd'hui (web/app/admin/menage). */
export function useMenage(hotelId: string | null | undefined) {
  const cle = ["pro", "menage", hotelId] as const;
  useTempsReel(hotelId, ["tickets_maintenance", "pointages"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      // Même jour que le web (date UTC, new Date().toISOString().slice(0, 10)).
      const jour = new Date().toISOString().slice(0, 10);
      const [tickets, personnel, pointages] = await Promise.all([
        supabase.from("tickets_maintenance").select("*").eq("hotel_id", hotelId!).ilike("type", "%ménage%").order("created_at", { ascending: false }),
        supabase.from("personnel").select("id,prenom,nom,role,departement,statut").eq("hotel_id", hotelId!).eq("statut", "actif").order("nom"),
        supabase.from("pointages").select("personnel_id,statut,heure_depart").eq("hotel_id", hotelId!).eq("date", jour),
      ]);
      const pts = (pointages.data ?? []) as { personnel_id: string; statut: string; heure_depart: string | null }[];
      // Seul le personnel pointé présent (ou en retard) et pas encore parti
      // peut recevoir une tâche — revérifié par /api/admin/taches.
      const enService = ((personnel.data ?? []) as Employe[]).filter((p) => {
        const pt = pts.find((x) => x.personnel_id === p.id);
        return Boolean(pt) && ["present", "retard"].includes(pt!.statut) && !pt!.heure_depart;
      });
      return { tickets: (tickets.data ?? []) as TicketMenage[], enService };
    },
  });
}

export function useActionsMenage(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  const rafraichir = () => {
    queryClient.invalidateQueries({ queryKey: ["pro", "chambres", hotelId] });
    queryClient.invalidateQueries({ queryKey: ["pro", "menage", hotelId] });
  };

  /** Nettoyage terminé : chambre libre et tâches de la chambre closes (/api/admin/complete-room). */
  const terminer = useMutation({
    mutationFn: (c: Pick<Chambre, "id" | "numero">) =>
      api("/api/admin/complete-room", { method: "POST", body: { chambreId: c.id, numero: c.numero, hotelId } }),
    onSettled: rafraichir,
  });

  /** Tâche de nettoyage confiée à un employé en service, puis notification (assignToStaff du web). */
  const assigner = useMutation({
    mutationFn: async ({ chambre, personnelId }: { chambre: Pick<Chambre, "numero" | "type">; personnelId: string }) => {
      const titre = `Nettoyage chambre ${chambre.numero}`;
      await api("/api/admin/taches", {
        method: "POST",
        body: {
          titre,
          type: "Nettoyage",
          priorite: "normale",
          personnel_id: personnelId,
          notes: `Chambre ${chambre.numero} (${chambre.type.replace(/_/g, " ")}) — assignée après départ client`,
        },
      });
      api("/api/admin/notify-task", {
        method: "POST",
        body: { personnelId, tacheTitre: titre, tacheType: "Nettoyage", priorite: "normale" },
      }).catch(() => {});
    },
    onSettled: rafraichir,
  });

  const resoudre = useMutation({
    mutationFn: async (ticketId: string) => {
      const { error } = await supabase.from("tickets_maintenance").update({ statut: "resolu" }).eq("id", ticketId);
      if (error) throw new Error("La mise à jour a échoué.");
    },
    onSettled: rafraichir,
  });

  return { terminer, assigner, resoudre };
}

/* ───────────────────────── Room service ───────────────────────── */

export type StatutCommande = "en_attente" | "en_preparation" | "en_livraison" | "livre" | "annule";
export type Commande = {
  id: string;
  chambre_id: string | null;
  reservation_id: string | null;
  items: { nom: string; prix: number; quantite: number }[];
  montant_total: number;
  statut: StatutCommande;
  notes: string | null;
  created_at: string;
  livre_at: string | null;
  lieu_service: "chambre" | "restaurant" | null;
};
export type Plat = {
  id: string;
  nom: string;
  description: string | null;
  prix: number;
  categorie: string;
  icon: string | null;
  disponible: boolean;
  photo_url: string | null;
};

/** Commandes, carte et chambres (web/app/admin/restauration). */
export function useRestauration(hotelId: string | null | undefined) {
  const cle = ["pro", "restauration", hotelId] as const;
  useTempsReel(hotelId, ["commandes_room_service", "menu_items"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [plats, commandes, chambres] = await Promise.all([
        supabase.from("menu_items").select("id,nom,description,prix,categorie,icon,disponible,photo_url").eq("hotel_id", hotelId!).order("categorie").order("nom"),
        supabase.from("commandes_room_service").select("*").eq("hotel_id", hotelId!).order("created_at", { ascending: false }),
        supabase.from("chambres").select("id,numero,type").eq("hotel_id", hotelId!),
      ]);
      if (commandes.error) throw new Error("Impossible de charger les commandes.");
      return {
        plats: (plats.data ?? []) as Plat[],
        commandes: ((commandes.data ?? []) as (Omit<Commande, "items"> & { items: unknown })[]).map((c) => ({
          ...c,
          items: Array.isArray(c.items) ? c.items : typeof c.items === "string" ? JSON.parse(c.items) : [],
        })) as Commande[],
        chambres: (chambres.data ?? []) as { id: string; numero: string; type: string }[],
      };
    },
  });
}

/** Étape suivante d'une commande (ORDER_NEXT du web). */
export const SUITE_COMMANDE: Partial<Record<StatutCommande, StatutCommande>> = {
  en_attente: "en_preparation",
  en_preparation: "en_livraison",
  en_livraison: "livre",
};

export function useActionsRestauration(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["pro", "restauration", hotelId] });

  const statut = useMutation({
    mutationFn: async ({ id, statut }: { id: string; statut: StatutCommande }) => {
      const patch: Record<string, unknown> = { statut };
      if (statut === "livre") patch.livre_at = new Date().toISOString();
      const { error } = await supabase.from("commandes_room_service").update(patch).eq("id", id);
      if (error) throw new Error(`Échec de la mise à jour de la commande : ${error.message}`);
    },
    onSettled: rafraichir,
  });

  const disponibilite = useMutation({
    mutationFn: async (p: Pick<Plat, "id" | "disponible">) => {
      const { error } = await supabase.from("menu_items").update({ disponible: !p.disponible }).eq("id", p.id);
      if (error) throw new Error("La mise à jour a échoué.");
    },
    onSettled: rafraichir,
  });

  return { statut, disponibilite };
}

/* ───────────────────────── Check-ins ───────────────────────── */

/** Dossier d'arrivée d'une réservation en ligne (ResaDossier du web). */
export type DossierResa = {
  id: string;
  nom: string;
  prenom: string;
  telephone: string | null;
  email: string | null;
  chambre: string;
  mode_facturation: string | null;
  date_arrivee: string;
  date_depart: string;
  heure_arrivee: string | null;
  duree_heures: number | null;
  cni_numero: string | null;
  cni_expiration: string | null;
  photos: { url: string; libelle: string }[];
  complet: boolean;
  checkin_verifie: "en_attente" | "valide" | "rejete" | null;
  checkin_rejet_motif: string | null;
};

/** Demande faite sur la borne de l'hôtel (table checkin_demandes). */
export type DemandeBorne = {
  id: string;
  nom: string;
  prenom: string;
  telephone: string | null;
  email: string | null;
  nationalite: string | null;
  cni_numero: string | null;
  cni_expiration: string | null;
  cni_photo_recto: string | null;
  cni_photo_verso: string | null;
  face_photo_front: string | null;
  face_photo_left: string | null;
  face_photo_right: string | null;
  statut: "en_attente" | "approuve" | "rejete";
  notes_admin: string | null;
  created_at: string;
  date_arrivee: string | null;
  date_depart: string | null;
  nb_chambres: number | null;
  nb_personnes_par_chambre: number | null;
  chambres_assignees: string[] | null;
  moyen_paiement: string | null;
  montant_paye: number | null;
  facture_ref: string | null;
};

export type ChampsPhotos = Partial<Record<"cni_photo_recto" | "cni_photo_verso" | "face_photo_front" | "face_photo_left" | "face_photo_right", string | null>>;

export function photosDe(p: ChampsPhotos) {
  return [
    { url: p.cni_photo_recto, libelle: "CNI recto" },
    { url: p.cni_photo_verso, libelle: "CNI verso" },
    { url: p.face_photo_front, libelle: "Face avant" },
    { url: p.face_photo_left, libelle: "Profil gauche" },
    { url: p.face_photo_right, libelle: "Profil droit" },
  ].filter((x): x is { url: string; libelle: string } => Boolean(x.url));
}
export const photosDemande = (d: DemandeBorne) => photosDe(d);

export function useCheckins(hotelId: string | null | undefined) {
  const cle = ["pro", "checkins", hotelId] as const;
  useTempsReel(hotelId, ["checkin_demandes", "reservations"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [demandes, resas] = await Promise.all([
        supabase.from("checkin_demandes").select("*").eq("hotel_id", hotelId!).order("created_at", { ascending: false }),
        supabase
          .from("reservations")
          .select("id, client_id, chambre_id, date_arrivee, date_depart, mode_facturation, duree_heures, heure_arrivee, statut, created_at, checkin_verifie, checkin_rejet_motif")
          .eq("hotel_id", hotelId!)
          .neq("statut", "annulee")
          .order("created_at", { ascending: false }),
      ]);
      type Resa = {
        id: string; client_id: string; chambre_id: string; date_arrivee: string; date_depart: string;
        mode_facturation: string | null; duree_heures: number | null; heure_arrivee: string | null;
        checkin_verifie: DossierResa["checkin_verifie"]; checkin_rejet_motif: string | null;
      };
      const lignes = (resas.data ?? []) as Resa[];
      let dossiers: DossierResa[] = [];
      if (lignes.length) {
        const [clients, chambres] = await Promise.all([
          supabase.from("clients").select("id,nom,prenom,telephone,email,preferences").in("id", [...new Set(lignes.map((r) => r.client_id))]),
          supabase.from("chambres").select("id,numero,type").in("id", [...new Set(lignes.map((r) => r.chambre_id))]),
        ]);
        type Cl = { id: string; nom: string | null; prenom: string | null; telephone: string | null; email: string | null; preferences: Record<string, string | null> | null };
        const parClient = new Map(((clients.data ?? []) as Cl[]).map((c) => [c.id, c]));
        const parChambre = new Map(((chambres.data ?? []) as { id: string; numero: string; type: string }[]).map((c) => [c.id, c]));
        dossiers = lignes.map((r) => {
          const c = parClient.get(r.client_id);
          const prefs = c?.preferences ?? {};
          const ch = parChambre.get(r.chambre_id);
          return {
            id: r.id,
            nom: c?.nom ?? "—",
            prenom: c?.prenom ?? "",
            telephone: c?.telephone ?? null,
            email: c?.email ?? null,
            chambre: ch ? `Ch. ${ch.numero} · ${ch.type.replace(/_/g, " ")}` : "—",
            mode_facturation: r.mode_facturation,
            date_arrivee: r.date_arrivee,
            date_depart: r.date_depart,
            heure_arrivee: r.heure_arrivee,
            duree_heures: r.duree_heures,
            cni_numero: prefs.cni_numero ?? null,
            cni_expiration: prefs.cni_expiration ?? null,
            photos: photosDe(prefs),
            complet: Boolean(prefs.cni_photo_recto) && Boolean(prefs.face_photo_front),
            checkin_verifie: r.checkin_verifie ?? null,
            checkin_rejet_motif: r.checkin_rejet_motif ?? null,
          };
        });
      }
      return { demandes: (demandes.data ?? []) as DemandeBorne[], dossiers };
    },
  });
}

/** Facture de check-in borne (genFactureRef du web). */
function refFacture() {
  return "FCT-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
}

export function useActionsCheckins(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  const rafraichir = () => {
    queryClient.invalidateQueries({ queryKey: ["pro", "checkins", hotelId] });
    queryClient.invalidateQueries({ queryKey: ["pro", "chambres", hotelId] });
  };

  /** Dossier d'une réservation en ligne : valider, ou rejeter avec motif (email au client). */
  const verifier = useMutation({
    mutationFn: (p: { reservationId: string; action: "valider" | "rejeter"; motif?: string }) =>
      api("/api/admin/checkin-verification", { method: "POST", body: p }),
    onSettled: rafraichir,
  });

  const rejeterDemande = useMutation({
    mutationFn: async ({ id, notes }: { id: string; notes: string }) => {
      const { error } = await supabase.from("checkin_demandes").update({ statut: "rejete", notes_admin: notes || null }).eq("id", id);
      if (error) throw new Error("La mise à jour a échoué.");
    },
    onSettled: rafraichir,
  });

  /**
   * Approbation d'une demande de la borne (handleApprouver du web) : les
   * chambres sont d'abord prises atomiquement (libre → occupee) ; si l'une
   * d'elles vient d'être attribuée ailleurs, tout est relâché et refusé.
   */
  const approuver = useMutation({
    mutationFn: async (p: {
      demande: DemandeBorne;
      chambres: Pick<Chambre, "id" | "tarif_nuit">[];
      nuits: number;
      moyenPaiement: string;
      numeroTransaction: string;
      notes: string;
    }) => {
      const ids = p.chambres.map((c) => c.id);
      const total = p.chambres.reduce((s, c) => s + (c.tarif_nuit ?? 0) * p.nuits, 0);
      const { data: prises, error: errChambres } = await supabase
        .from("chambres")
        .update({ statut: "occupee" })
        .in("id", ids)
        .eq("statut", "libre")
        .select("id");
      if (errChambres || (prises?.length ?? 0) !== ids.length) {
        if (prises?.length) await supabase.from("chambres").update({ statut: "libre" }).in("id", prises.map((r: { id: string }) => r.id));
        throw new Error("Une ou plusieurs chambres ne sont plus disponibles : un autre membre du personnel les a peut-être déjà attribuées. Rechargez et réessayez.");
      }
      const { error } = await supabase
        .from("checkin_demandes")
        .update({
          statut: "approuve",
          notes_admin: p.notes || null,
          chambres_assignees: ids,
          moyen_paiement: p.moyenPaiement,
          montant_paye: total,
          numero_transaction: p.numeroTransaction || null,
          facture_ref: refFacture(),
        })
        .eq("id", p.demande.id)
        .eq("hotel_id", hotelId!);
      if (error) {
        await supabase.from("chambres").update({ statut: "libre" }).in("id", ids);
        throw new Error(`Erreur lors de la mise à jour : ${error.message}`);
      }
    },
    onSettled: rafraichir,
  });

  return { verifier, rejeterDemande, approuver };
}

/** Moyens de paiement proposés à l'approbation (MOYENS_PAIEMENT du web). */
export const MOYENS_PAIEMENT = [
  { id: "especes", libelle: "Espèces" },
  { id: "wave", libelle: "Wave" },
  { id: "orange_money", libelle: "Orange Money" },
  { id: "mtn_money", libelle: "MTN Money" },
  { id: "moov_money", libelle: "Moov Money" },
  { id: "carte", libelle: "Carte bancaire" },
  { id: "djamo", libelle: "Djamo" },
  { id: "virement", libelle: "Virement" },
];

const LIBELLE_ACTION: Partial<Record<StatutReservation, string>> = {
  check_in: "a effectué le check-in de la réservation",
  check_out: "a effectué le check-out de la réservation",
};

/**
 * Changement de statut — reprend quickStatus / annulerReservation de
 * web/app/admin/reservations/page.tsx :
 *  - confirmation et annulation passent par le serveur (partage des
 *    revenus, email au client, libération de la chambre) ;
 *  - check-in / check-out : mise à jour directe, puis chambre « occupee »
 *    ou « nettoyage » (jamais « libre » directement), et journal d'activité.
 */
export function useChangerStatut(hotelId: string | null | undefined, acteur: { id: string; nom: string } | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, statut }: { id: string; statut: StatutReservation }) => {
      if (statut === "confirmee") {
        return api<ReservationHotel>("/api/admin/reservations/confirmer", { method: "POST", body: { id } });
      }
      if (statut === "annulee") {
        return api<ReservationHotel>("/api/admin/reservations/annuler", { method: "POST", body: { id } });
      }
      const { data, error } = await supabase
        .from("reservations")
        .update({ statut, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();
      if (error || !data) throw new Error("La mise à jour a échoué.");
      const r = data as ReservationHotel;
      await supabase.from("chambres").update({ statut: statut === "check_in" ? "occupee" : "nettoyage" }).eq("id", r.chambre_id);
      const libelle = LIBELLE_ACTION[statut];
      if (hotelId && acteur && libelle) {
        await supabase.from("hotel_activity_logs").insert({
          hotel_id: hotelId,
          actor_id: acteur.id,
          actor_name: acteur.nom,
          action: `RESERVATION_${statut.toUpperCase()}`,
          detail: `${acteur.nom} ${libelle} #${id.slice(0, 6).toUpperCase()}`,
          level: "info",
        });
      }
      return r;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["pro", "hotel", hotelId] }),
  });
}

/** Date locale du jour (AAAA-MM-JJ), comme todayStr() du web. */
export function aujourdhui(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Durée affichée : heures pour un passager, nuits sinon (dureeAffichee du web). */
export function dureeAffichee(r: Pick<ReservationHotel, "date_arrivee" | "date_depart" | "mode_facturation" | "duree_heures">): string {
  if (r.mode_facturation === "heure") return `${r.duree_heures ?? 0} h`;
  const nuits = Math.max(0, Math.round((new Date(r.date_depart).getTime() - new Date(r.date_arrivee).getTime()) / 86400000));
  return `${nuits} nuit${nuits > 1 ? "s" : ""}`;
}
