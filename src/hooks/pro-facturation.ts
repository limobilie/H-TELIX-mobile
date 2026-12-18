import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { api } from "@/lib/api";
import { construireRecuHtml, type FactureRecu, type HotelRecu } from "@/lib/recu";
import { supabase } from "@/lib/supabase";
import { useTempsReel, type StatutReservation } from "./pro";

/**
 * Facturation — mêmes données et mêmes règles que
 * web/app/admin/facturation : factures issues des réservations (hors
 * annulées), des check-ins digitaux approuvés et des reçus libres ; charges
 * additionnelles par réservation ; reçu imprimable / PDF par email.
 */

export type Facture = FactureRecu & {
  id: string;
  statut: StatutReservation;
};

export type Charge = { id: string; reservation_id: string; label: string; montant: number };

export const STATUTS_FACTURE: Record<StatutReservation, { libelle: string; couleur: string }> = {
  confirmee: { libelle: "Confirmée", couleur: "#10B981" },
  en_attente: { libelle: "En attente", couleur: "#E11D48" },
  annulee: { libelle: "Annulée", couleur: "rgba(255,255,255,0.5)" },
  check_in: { libelle: "En séjour", couleur: "#3B82F6" },
  check_out: { libelle: "Terminé", couleur: "#10B981" },
  terminee: { libelle: "Terminée", couleur: "#10B981" },
};

/** Statuts comptés comme encaissés (même règle que le site). */
export const encaissee = (s: StatutReservation) => s === "check_out" || s === "confirmee" || s === "check_in";

const nuits = (a: string, d: string) => Math.max(1, Math.round((new Date(d).getTime() - new Date(a).getTime()) / 86400000));
const typeLisible = (t: string | null | undefined) => (t ?? "").replace(/_/g, " ");

type Resa = {
  id: string; chambre_id: string; client_id: string; date_arrivee: string; date_depart: string;
  montant_total: number; statut: StatutReservation; moyen_paiement: string | null; created_at: string;
  mode_facturation?: "nuitee" | "mensuel" | "heure" | null; duree_heures?: number | null;
};
type ChambreF = { id: string; numero: string; type: string; tarif_nuit: number };
type DemandeF = {
  id: string; nom: string; prenom: string; telephone: string | null; email: string | null;
  date_arrivee: string | null; date_depart: string | null; moyen_paiement: string | null;
  montant_paye: number | null; facture_ref: string | null; chambres_assignees: string[] | null; created_at: string;
};
type Libre = {
  id: string; client_nom: string; client_telephone: string | null; client_email: string | null;
  description: string; montant: number; moyen_paiement: string | null; created_at: string;
};

export function useFacturation(hotelId: string | null | undefined) {
  const cle = ["pro", "facturation", hotelId] as const;
  useTempsReel(hotelId, ["reservations", "factures_libres", "checkin_demandes"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [res, cl, ch, hi, ck, lb] = await Promise.all([
        supabase.from("reservations").select("*").eq("hotel_id", hotelId!).order("created_at", { ascending: false }),
        supabase.from("clients").select("id,nom,prenom,email,telephone").eq("hotel_id", hotelId!),
        supabase.from("chambres").select("id,numero,type,tarif_nuit").eq("hotel_id", hotelId!),
        supabase.from("hotels").select("nom,adresse,telephone,email,ville").eq("id", hotelId!).maybeSingle(),
        supabase.from("checkin_demandes").select("*").eq("hotel_id", hotelId!).eq("statut", "approuve").order("created_at", { ascending: false }),
        // Table optionnelle (migration add-factures-libres) : erreur = aucune.
        supabase.from("factures_libres").select("*").eq("hotel_id", hotelId!).order("created_at", { ascending: false }),
      ]);
      if (res.error) throw new Error("Impossible de charger les factures.");
      const clients = (cl.data ?? []) as { id: string; nom: string; prenom: string; email: string; telephone: string | null }[];
      const chambres = (ch.data ?? []) as ChambreF[];
      const libres = lb.error ? [] : ((lb.data ?? []) as Libre[]);
      const h = hi.data as { nom: string; adresse: string | null; telephone: string | null; email: string | null; ville: string | null } | null;

      const actives = ((res.data ?? []) as Resa[]).filter((r) => r.statut !== "annulee");
      const depuisResa: Facture[] = actives.map((r, i) => {
        const c = clients.find((x) => x.id === r.client_id);
        const chb = chambres.find((x) => x.id === r.chambre_id);
        const mode = r.mode_facturation === "mensuel" ? "mensuel" : r.mode_facturation === "heure" ? "heure" : "nuitee";
        return {
          id: r.id,
          statut: r.statut,
          statutLibelle: STATUTS_FACTURE[r.statut]?.libelle ?? r.statut,
          source: "reservation",
          modeFacturation: mode,
          created_at: r.created_at,
          date_arrivee: r.date_arrivee,
          date_depart: r.date_depart,
          nb_nuits: mode === "heure" ? 0 : nuits(r.date_arrivee, r.date_depart),
          dureeHeures: r.duree_heures ?? 0,
          montant_total: r.montant_total,
          tarifNuit: chb?.tarif_nuit ?? 0,
          clientNom: c ? `${c.prenom} ${c.nom}`.trim() : "Client inconnu",
          clientEmail: c?.email ?? "",
          clientTel: c?.telephone ?? null,
          chambreInfo: chb ? `Chambre N°${chb.numero}` : "Chambre inconnue",
          chambreType: typeLisible(chb?.type),
          moyen_paiement: r.moyen_paiement,
          facNumero: `FAC-${new Date(r.created_at).getFullYear()}-${String(actives.length - i).padStart(4, "0")}`,
        };
      });

      const depuisCheckin: Facture[] = ((ck.data ?? []) as DemandeF[])
        .filter((d) => d.facture_ref && d.montant_paye)
        .map((d) => {
          const n = d.date_arrivee && d.date_depart ? nuits(d.date_arrivee, d.date_depart) : 1;
          const assignees = (d.chambres_assignees ?? []).map((id) => chambres.find((c) => c.id === id)).filter((c): c is ChambreF => Boolean(c));
          return {
            id: d.id,
            statut: "confirmee",
            statutLibelle: STATUTS_FACTURE.confirmee.libelle,
            source: "checkin_digital",
            modeFacturation: "nuitee",
            created_at: d.created_at,
            date_arrivee: d.date_arrivee ?? "",
            date_depart: d.date_depart ?? "",
            nb_nuits: n,
            dureeHeures: 0,
            montant_total: d.montant_paye ?? 0,
            tarifNuit: assignees.length ? assignees.reduce((s, c) => s + c.tarif_nuit, 0) : (d.montant_paye ?? 0) / n,
            clientNom: `${d.prenom} ${d.nom}`.trim(),
            clientEmail: d.email ?? "",
            clientTel: d.telephone,
            chambreInfo: `Chambre ${assignees.length ? assignees.map((c) => `N°${c.numero}`).join(", ") : "Check-in digital"}`,
            chambreType: assignees.map((c) => typeLisible(c.type)).join(", "),
            moyen_paiement: d.moyen_paiement,
            facNumero: d.facture_ref!,
          };
        });

      const depuisLibre: Facture[] = libres.map((l, i) => ({
        id: l.id,
        statut: "confirmee",
        statutLibelle: STATUTS_FACTURE.confirmee.libelle,
        source: "libre",
        modeFacturation: "nuitee",
        created_at: l.created_at,
        date_arrivee: l.created_at,
        date_depart: l.created_at,
        nb_nuits: 1,
        dureeHeures: 0,
        montant_total: l.montant,
        tarifNuit: l.montant,
        clientNom: l.client_nom,
        clientEmail: l.client_email ?? "",
        clientTel: l.client_telephone,
        chambreInfo: l.description,
        chambreType: "",
        moyen_paiement: l.moyen_paiement,
        facNumero: `FAC-L-${new Date(l.created_at).getFullYear()}-${String(libres.length - i).padStart(4, "0")}`,
      }));

      // Charges (table optionnelle add-facturation-longue-duree).
      const charges: Record<string, Charge[]> = {};
      if (actives.length) {
        const { data, error } = await supabase.from("reservation_charges").select("*").in("reservation_id", actives.map((r) => r.id));
        if (!error) for (const c of (data ?? []) as Charge[]) (charges[c.reservation_id] ??= []).push(c);
      }

      const hotel: HotelRecu = { nom: h?.nom ?? "Votre Hôtel", adresse: h?.adresse ?? null, ville: h?.ville ?? null, telephone: h?.telephone ?? null, email: h?.email ?? null };
      return {
        factures: [...depuisResa, ...depuisCheckin, ...depuisLibre].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
        charges,
        hotel,
      };
    },
  });
}

export const totalFacture = (f: Facture, charges: Record<string, Charge[]>) =>
  f.montant_total + (charges[f.id] ?? []).reduce((s, c) => s + c.montant, 0);

export function useActionsFacturation(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["pro", "facturation", hotelId] });

  const ajouterCharge = useMutation({
    mutationFn: async ({ reservationId, label, montant }: { reservationId: string; label: string; montant: string }) => {
      const m = Number(montant.replace(",", "."));
      if (!label.trim() || !Number.isFinite(m) || m <= 0) throw new Error("Renseignez un libellé et un montant valide.");
      const { error } = await supabase.from("reservation_charges").insert({ reservation_id: reservationId, label: label.trim(), montant: m });
      if (error) throw new Error("Erreur lors de l'ajout de la charge.");
    },
    onSuccess: rafraichir,
  });

  const supprimerCharge = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("reservation_charges").delete().eq("id", id);
      if (error) throw new Error("Erreur lors de la suppression de la charge.");
    },
    onSuccess: rafraichir,
  });

  const creerLibre = useMutation({
    mutationFn: async (f: { clientNom: string; clientTel: string; clientEmail: string; description: string; montant: string; moyenPaiement: string }) => {
      if (!hotelId) throw new Error("Établissement introuvable.");
      const m = Number(f.montant.replace(",", "."));
      if (!f.clientNom.trim() || !f.description.trim() || !Number.isFinite(m) || m <= 0) {
        throw new Error("Renseignez au moins le client, la description et un montant valide.");
      }
      const { error } = await supabase.from("factures_libres").insert({
        hotel_id: hotelId,
        client_nom: f.clientNom.trim(),
        client_telephone: f.clientTel.trim() || null,
        client_email: f.clientEmail.trim() || null,
        description: f.description.trim(),
        montant: m,
        moyen_paiement: f.moyenPaiement || null,
      });
      if (error) throw new Error("Erreur lors de la création de la facture.");
    },
    onSuccess: rafraichir,
  });

  return { ajouterCharge, supprimerCharge, creerLibre };
}

/** Reçu : impression, partage du PDF et envoi par email (pièce jointe). */
export function useRecu() {
  // Format ticket comme le site (≈ 420 px de large).
  const pdf = (html: string, base64: boolean) => Print.printToFileAsync({ html, width: 420, height: 900, base64 });

  const imprimer = useMutation({ mutationFn: (html: string) => Print.printAsync({ html }) });

  const partager = useMutation({
    mutationFn: async ({ html, facNumero }: { html: string; facNumero: string }) => {
      const { uri } = await pdf(html, false);
      if (!(await Sharing.isAvailableAsync())) throw new Error("Le partage n'est pas disponible sur cet appareil.");
      await Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: `Reçu ${facNumero}` });
    },
  });

  const envoyer = useMutation({
    mutationFn: async ({ html, email, facture, hotelNom }: { html: string; email: string; facture: Facture; hotelNom: string }) => {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error("Adresse email invalide.");
      const { base64 } = await pdf(html, true);
      if (!base64) throw new Error("Erreur lors de la génération du reçu.");
      await api("/api/admin/facturation/envoyer-recu", {
        method: "POST",
        body: { email: email.trim(), pdfBase64: base64, facNumero: facture.facNumero, clientNom: facture.clientNom, hotelNom },
      });
    },
  });

  return { imprimer, partager, envoyer, construire: construireRecuHtml };
}
