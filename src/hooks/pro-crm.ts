import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { photosDe, useTempsReel, type ChampsPhotos, type ReservationHotel, type StatutReservation } from "./pro";

/**
 * CRM de l'hôtel — mêmes données et mêmes règles que web/app/admin/crm :
 * fiches clients (table clients), niveaux de fidélité, campagnes
 * (campagnes_crm + suivi d'ouverture campagnes_crm_destinataires) et envoi
 * d'emails par /api/send-email.
 */

export type Niveau = "platinum" | "gold" | "standard";

export type ClientCrm = {
  id: string;
  hotel_id: string;
  nom: string;
  prenom: string;
  email: string;
  telephone: string | null;
  pays: string | null;
  ville: string | null;
  tier: Niveau;
  nb_sejours: number;
  depenses_totales: number;
  preferences: (ChampsPhotos & { cni_numero?: string; cni_nationalite?: string; cni_expiration?: string; client_form_filled_at?: string }) | null;
  created_at: string;
};

export type Campagne = {
  id: string;
  nom: string | null;
  canal: "sms" | "email" | "both";
  audience: string;
  nb_destinataires: number;
  nb_succes: number;
  nb_echecs: number;
  nb_destinataires_email: number;
  nb_ouvertures: number;
  created_at: string;
};

export const NIVEAUX: Record<Niveau, { libelle: string; icone: "diamond" | "stars" | "person"; couleur: string }> = {
  platinum: { libelle: "Platinum", icone: "diamond", couleur: "#A5B4FC" },
  gold: { libelle: "Gold", icone: "stars", couleur: "#D4AF37" },
  standard: { libelle: "Standard", icone: "person", couleur: "rgba(255,255,255,0.6)" },
};

// Seuils de passage (add-tier-auto-upgrade.sql) — affichage seulement, le
// recalcul réel se fait en base au check-out.
const SEUILS: Record<Exclude<Niveau, "platinum">, { sejours: number; depenses: number; suivant: Niveau }> = {
  standard: { sejours: 5, depenses: 500_000, suivant: "gold" },
  gold: { sejours: 15, depenses: 2_000_000, suivant: "platinum" },
};

export function progressionNiveau(c: Pick<ClientCrm, "tier" | "nb_sejours" | "depenses_totales">) {
  if (c.tier === "platinum" || !SEUILS[c.tier]) return null;
  const s = SEUILS[c.tier];
  return {
    suivant: s.suivant,
    pct: Math.round(Math.max(Math.min(100, (c.nb_sejours / s.sejours) * 100), Math.min(100, (c.depenses_totales / s.depenses) * 100))),
    sejoursRestants: Math.max(0, s.sejours - c.nb_sejours),
    depensesRestantes: Math.max(0, s.depenses - c.depenses_totales),
  };
}

export type ContactHotel = {
  hotelNom: string;
  hotelLogoUrl: string | null;
  hotelTelephone: string | null;
  hotelEmail: string | null;
  hotelAdresse: string | null;
};

export function useCrm(hotelId: string | null | undefined) {
  const cle = ["pro", "crm", hotelId] as const;
  useTempsReel(hotelId, ["clients", "campagnes_crm"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [clients, campagnes, hotel, session] = await Promise.all([
        supabase.from("clients").select("*").eq("hotel_id", hotelId!).order("depenses_totales", { ascending: false }),
        supabase
          .from("campagnes_crm")
          .select("id, nom, canal, audience, nb_destinataires, nb_succes, nb_echecs, nb_destinataires_email, nb_ouvertures, created_at")
          .eq("hotel_id", hotelId!)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase.from("hotels").select("nom, logo_url, telephone, email, adresse, quartier, ville, pays").eq("id", hotelId!).maybeSingle(),
        supabase.auth.getUser(),
      ]);
      if (clients.error) throw new Error("Impossible de charger les clients.");
      const h = hotel.data as { nom: string; logo_url: string | null; telephone: string | null; email: string | null; adresse: string | null; quartier: string | null; ville: string | null; pays: string | null } | null;
      // Comme useHotelData du web : repli sur les coordonnées du compte si la
      // fiche hôtel est incomplète (pied de page de l'email).
      const user = session.data.user;
      const contact: ContactHotel = {
        hotelNom: h?.nom ?? "Votre Hôtel",
        hotelLogoUrl: h?.logo_url ?? null,
        hotelTelephone: h?.telephone ?? null,
        hotelEmail: h?.email ?? user?.email ?? null,
        hotelAdresse: [h?.adresse, h?.quartier, h?.ville, h?.pays].filter(Boolean).join(", ") || null,
      };
      if (!contact.hotelTelephone && user) {
        const { data: p } = await supabase.from("profiles").select("telephone").eq("id", user.id).maybeSingle();
        contact.hotelTelephone = (p as { telephone: string | null } | null)?.telephone ?? null;
      }
      return {
        clients: (clients.data ?? []) as ClientCrm[],
        campagnes: (campagnes.data ?? []) as Campagne[],
        contact,
      };
    },
  });
}

export type ReservationClient = {
  id: string;
  chambre_id: string | null;
  date_arrivee: string;
  date_depart: string;
  montant_total: number;
  statut: StatutReservation;
  mode_facturation: ReservationHotel["mode_facturation"];
  duree_heures: number | null;
};

export function useClientCrm(hotelId: string | null | undefined, id: string | undefined) {
  return useQuery({
    queryKey: ["pro", "crm", hotelId, "client", id],
    enabled: Boolean(hotelId && id),
    queryFn: async () => {
      const { data: cl } = await supabase.from("clients").select("*").eq("id", id!).maybeSingle();
      const client = cl as ClientCrm | null;
      if (!client || client.hotel_id !== hotelId) return null;
      const [resas, chambres] = await Promise.all([
        supabase
          .from("reservations")
          .select("id, chambre_id, date_arrivee, date_depart, montant_total, statut, mode_facturation, duree_heures")
          .eq("client_id", id!)
          .order("date_arrivee", { ascending: false }),
        supabase.from("chambres").select("id, numero, type").eq("hotel_id", hotelId!),
      ]);
      return {
        client,
        photos: photosDe(client.preferences ?? {}),
        reservations: (resas.data ?? []) as ReservationClient[],
        chambres: (chambres.data ?? []) as { id: string; numero: string; type: string }[],
      };
    },
  });
}

type Email = { message: string; sujet: string; affiche: string | null; nomCampagne?: string };

const corpsEmail = (contact: ContactHotel, c: ClientCrm, e: Email, message: string, trackingId?: string) => ({
  to: c.email,
  prenom: c.prenom,
  ...contact,
  posterUrl: e.affiche,
  trackingId,
  campagneNom: e.nomCampagne,
  subject: e.sujet.trim() || `Message de ${contact.hotelNom}`,
  message,
});

export function useActionsCrm(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["pro", "crm", hotelId] });

  /**
   * Email à un client, journalisé comme le web dans l'historique des
   * campagnes (audience "individuel") avec suivi d'ouverture.
   */
  const envoyerEmail = useMutation({
    mutationFn: async ({ client, contact, email }: { client: ClientCrm; contact: ContactHotel; email: Email }) => {
      if (!hotelId) throw new Error("Établissement introuvable.");
      if (!client.email) throw new Error("Ce client n'a pas d'adresse email.");
      const { data: camp } = await supabase
        .from("campagnes_crm")
        .insert({ hotel_id: hotelId, nom: `${client.prenom} ${client.nom}`.trim(), canal: "email", audience: "individuel", message: email.message.trim(), nb_destinataires: 1 })
        .select("id")
        .maybeSingle();
      const campagneId = (camp as { id: string } | null)?.id ?? null;
      let trackingId: string | undefined;
      if (campagneId) {
        const { data: dest } = await supabase
          .from("campagnes_crm_destinataires")
          .insert({ campagne_id: campagneId, client_id: client.id, email: client.email })
          .select("id")
          .maybeSingle();
        trackingId = (dest as { id: string } | null)?.id;
      }
      let ok = false;
      try {
        await api("/api/send-email", { method: "POST", body: corpsEmail(contact, client, email, email.message.trim(), trackingId) });
        ok = true;
      } finally {
        if (campagneId) {
          await supabase.from("campagnes_crm").update({ nb_succes: ok ? 1 : 0, nb_echecs: ok ? 0 : 1, nb_destinataires_email: 1 }).eq("id", campagneId);
        }
      }
    },
    onSettled: rafraichir,
  });

  /** Campagne email groupée ([Prénom] remplacé pour chaque client). */
  const campagne = useMutation({
    mutationFn: async ({ cibles, audience, contact, email }: { cibles: ClientCrm[]; audience: string; contact: ContactHotel; email: Email & { nomCampagne: string } }) => {
      if (!hotelId) throw new Error("Établissement introuvable.");
      const avecEmail = cibles.filter((c) => c.email);
      if (!avecEmail.length) throw new Error("Aucun destinataire avec un contact valide pour ce canal.");
      const { data: camp, error } = await supabase
        .from("campagnes_crm")
        .insert({ hotel_id: hotelId, nom: email.nomCampagne.trim() || null, canal: "email", audience, message: email.message.trim(), nb_destinataires: cibles.length })
        .select("id")
        .maybeSingle();
      if (error || !camp) {
        const bloque = error?.code === "42501" || /row-level security/i.test(error?.message ?? "");
        throw new Error(
          bloque
            ? "Les campagnes CRM sont réservées aux formules Privilège et Prestige. Veuillez mettre à niveau votre abonnement."
            : error?.message ?? "Erreur lors de l'enregistrement de la campagne.",
        );
      }
      const campagneId = (camp as { id: string }).id;
      const { data: dests } = await supabase
        .from("campagnes_crm_destinataires")
        .insert(avecEmail.map((c) => ({ campagne_id: campagneId, client_id: c.id, email: c.email })))
        .select("id, client_id");
      const suivi = new Map(((dests ?? []) as { id: string; client_id: string }[]).map((d) => [d.client_id, d.id]));

      let succes = 0;
      let echecs = 0;
      await Promise.all(
        avecEmail.map(async (c) => {
          const message = email.message.trim().replace(/\[Prénom\]/gi, c.prenom?.trim() || "");
          try {
            await api("/api/send-email", { method: "POST", body: corpsEmail(contact, c, { ...email, sujet: email.nomCampagne }, message, suivi.get(c.id)) });
            succes++;
          } catch {
            echecs++;
          }
        }),
      );
      await supabase.from("campagnes_crm").update({ nb_succes: succes, nb_echecs: echecs, nb_destinataires_email: avecEmail.length }).eq("id", campagneId);
      return { succes, echecs };
    },
    onSettled: rafraichir,
  });

  return { envoyerEmail, campagne };
}
