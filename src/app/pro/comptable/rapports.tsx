import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranComptable, EnteteCompta, stylesCompta } from "@/components/comptable/Commun";
import { SelecteurMois } from "@/components/comptable/SelecteurMois";
import { CarteSA } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { ChampDate } from "@/components/ui/ChampDate";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { useDepensesFinance } from "@/hooks/comptable";
import { useAnalytiquesSA, usePaiementsSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { partagerCsv } from "@/lib/csv";
import { dateFr, dateValide, fmt, joursDepuis, LIBELLE_CATEGORIE, moisGlissant, partagerPdfTableau } from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

const debutMois = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};

/** Rapports & exports — portage de web/app/comptable/(protege)/rapports. */
export default function ComptableRapports() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const paiements = usePaiementsSA();
  const analytiques = useAnalytiquesSA();
  const depensesQ = useDepensesFinance();
  const [mois, setMois] = useState(() => moisGlissant(0).cle);
  const [hotelId, setHotelId] = useState("");
  const [choixHotel, setChoixHotel] = useState(false);
  const [debut, setDebut] = useState(debutMois);
  const [fin, setFin] = useState(() => new Date().toISOString().slice(0, 10));
  const [enCours, setEnCours] = useState<string | null>(null);

  const hotels = useMemo(() => paiements.data?.hotels ?? [], [paiements.data]);
  const prix = useMemo(() => new Map((paiements.data?.plansConfig ?? []).map((p) => [p.id, p.prix_mensuel])), [paiements.data]);
  const creances = useMemo(
    () =>
      hotels
        .filter((h) => h.statut_abonnement === "suspendu")
        .map((h) => ({
          ...h,
          montantDu: prix.get(h.plan?.toLowerCase()) ?? 0,
          jours: h.date_expiration ? joursDepuis(h.date_expiration) : 0,
        }))
        .sort((a, b) => b.jours - a.jours),
    [hotels, prix],
  );

  const generer = async (cle: string, nomFichier: string, corps: Parameters<typeof partagerPdfTableau>[1]) => {
    setEnCours(cle);
    try {
      await partagerPdfTableau(nomFichier, corps);
    } catch (e) {
      alerte("Génération impossible", e instanceof Error ? e.message : undefined);
    } finally {
      setEnCours(null);
    }
  };

  const rapportMensuel = () => {
    const reservations = paiements.data?.reservations ?? [];
    const abonnements = analytiques.data?.abonnements ?? [];
    const depensesMois = (depensesQ.data ?? []).filter((d) => d.date_depense.slice(0, 7) === mois);
    const revAbo = abonnements.filter((a) => a.created_at.slice(0, 7) === mois).reduce((s, a) => s + (a.montant ?? 0), 0);
    const revResa = reservations.filter((r) => r.statut_paiement === "paye" && r.created_at.slice(0, 7) === mois).reduce((s, r) => s + r.montant_total, 0);
    const totalDep = depensesMois.reduce((s, d) => s + d.montant, 0);
    const parCat = depensesMois.reduce((acc: Record<string, number>, d) => ({ ...acc, [d.categorie]: (acc[d.categorie] ?? 0) + d.montant }), {});
    const totalRev = revAbo + revResa;
    generer("mensuel", `rapport-mensuel-${mois}`, {
      titre: "Rapport mensuel",
      sousTitre: `Période : ${mois}`,
      colonnes: ["Ligne", "", "Montant FCFA"],
      lignes: [
        ["Revenus abonnements hôtels", "", revAbo],
        ["Revenus réservations (commissions/encaissement)", "", revResa],
        ...Object.entries(parCat).map(([c, m]) => [`Dépense — ${T(LIBELLE_CATEGORIE[c] ?? c)}`, "", -m]),
        ["Total revenus", "", totalRev],
        ["Total dépenses", "", -totalDep],
        ["Résultat net", "", totalRev - totalDep],
      ],
    });
  };

  const etatCreances = () =>
    generer("creances", "etat-creances", {
      titre: "État des créances",
      sousTitre: `À la date du ${dateFr(new Date().toISOString())}`,
      colonnes: ["Hôtel", "Plan", "Montant dû FCFA", "Jours de retard"],
      lignes: creances.map((h) => [h.nom, h.plan, h.montantDu, h.jours]),
    });
  const etatCreancesCsv = () =>
    partagerCsv("etat-creances", [["Hôtel", "Plan", "Montant dû FCFA", "Jours de retard"], ...creances.map((h) => [h.nom, h.plan, h.montantDu, h.jours])]).catch(() =>
      alerte("Export impossible"),
    );

  const hotel = hotels.find((h) => h.id === hotelId);
  const rapportHotel = () => {
    if (!hotel) return;
    if (!dateValide(debut) || !dateValide(fin)) return alerte("Choisissez les deux dates de la période.");
    const lignes = (paiements.data?.reservations ?? [])
      .filter((r) => r.hotel_id === hotel.id && r.statut_paiement === "paye" && r.created_at.slice(0, 10) >= debut && r.created_at.slice(0, 10) <= fin)
      .map((r) => [dateFr(r.created_at), fmt(r.montant_total), r.geniuspay_reference ?? "—"]);
    generer("hotel", `rapport-${hotel.nom}`, {
      titre: `Rapport — ${hotel.nom}`,
      sousTitre: `Du ${dateFr(debut)} au ${dateFr(fin)}`,
      colonnes: ["Date", "Montant FCFA", "Référence"],
      lignes,
    });
  };

  return (
    <EcranComptable
      titre="Rapports & exports"
      chargement={paiements.isLoading || analytiques.isLoading || depensesQ.isLoading}
      erreur={paiements.error ?? analytiques.error}
      onReessayer={() => { paiements.refetch(); analytiques.refetch(); depensesQ.refetch(); }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={paiements.isRefetching} onRefresh={() => { paiements.refetch(); analytiques.refetch(); depensesQ.refetch(); }} tintColor={colors.white} />}
      >
        <EnteteCompta titre="Rapports & exports" sous="Génération des documents comptables récurrents." />

        <CarteSA titre="Rapport mensuel" action={<Icon name="summarize" size={24} color={colors.otelixRed} />}>
          <Text style={stylesCompta.detail}>{T("Revenus, dépenses et résultat net d'un mois donné.")}</Text>
          <SelecteurMois mois={mois} onChange={setMois} />
          <Button label="Générer le PDF" icon="picture-as-pdf" onPress={rapportMensuel} loading={enCours === "mensuel"} />
        </CarteSA>

        <CarteSA titre="État des créances" action={<Icon name="request-quote" size={24} color={colors.error} />}>
          <Text style={stylesCompta.detail}>{T("Photo des hôtels en retard de paiement, à la date du jour.")}</Text>
          <View style={styles.rang}>
            <Button label="PDF" icon="picture-as-pdf" onPress={etatCreances} loading={enCours === "creances"} style={{ flex: 1 }} />
            <Button label="CSV" icon="download" variant="secondary" onPress={etatCreancesCsv} style={{ flex: 1 }} />
          </View>
        </CarteSA>

        <CarteSA titre="Rapport par hôtel" action={<Icon name="apartment" size={24} color="#5B8DEF" />}>
          <Text style={stylesCompta.detail}>{T("Réservations payées d'un hôtel sur une période choisie.")}</Text>
          <Choice label={hotel?.nom ?? "Sélectionner un hôtel…"} icon="apartment" selected={Boolean(hotel)} onPress={() => setChoixHotel(true)} />
          <ChampDate label="Du" valeur={debut} onChange={setDebut} max={fin || undefined} />
          <ChampDate label="Au" valeur={fin} onChange={setFin} min={debut || undefined} />
          <Button label="Générer le PDF" icon="picture-as-pdf" onPress={rapportHotel} loading={enCours === "hotel"} disabled={!hotel} />
        </CarteSA>
      </ScrollView>

      <Sheet visible={choixHotel} onClose={() => setChoixHotel(false)} title="Sélectionner un hôtel" icon="apartment">
        <View style={{ gap: 8 }}>
          {hotels.map((h) => (
            <Choice key={h.id} label={h.nom} detail={[h.ville, h.pays].filter(Boolean).join(", ")} selected={h.id === hotelId} onPress={() => { setHotelId(h.id); setChoixHotel(false); }} />
          ))}
        </View>
      </Sheet>
    </EcranComptable>
  );
}

const styles = StyleSheet.create({
  rang: { flexDirection: "row", gap: 10 },
});
