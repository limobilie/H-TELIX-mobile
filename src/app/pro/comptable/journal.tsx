import { useMemo, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BarreRecherche, BoutonAction, CarteKpi, EcranComptable, EnteteCompta, RangKpi, stylesCompta, Vide } from "@/components/comptable/Commun";
import { Puces } from "@/components/pro/Commun";
import { useDepensesFinance } from "@/hooks/comptable";
import { useAnalytiquesSA, useCommerciauxSA, usePaiementsSA, useSortantsSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { partagerCsv } from "@/lib/csv";
import { dateHeureFr, fmt, partagerPdfTableau } from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Ligne = { cle: string; date: string; type: string; libelle: string; montant: number; reference?: string; solde?: number };

const TYPES: Record<string, { libelle: string; couleur: string }> = {
  encaissement: { libelle: "Encaissement réservation", couleur: "#10B981" },
  abonnement: { libelle: "Abonnement hôtel", couleur: "#10B981" },
  reversement: { libelle: "Reversement hôtel", couleur: "#FF5A5F" },
  commission: { libelle: "Commission commerciale", couleur: "#FF5A5F" },
  depense: { libelle: "Dépense", couleur: "#FF5A5F" },
};
const signe = (n: number) => `${n >= 0 ? "+" : "-"}${fmt(n)} FCFA`;

/**
 * Grand livre unifié — portage de web/app/comptable/(protege)/journal :
 * tous les mouvements (encaissements, abonnements, reversements, commissions,
 * dépenses) fusionnés côté client, avec solde courant chronologique.
 */
export default function ComptableJournal() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const paiements = usePaiementsSA();
  const analytiques = useAnalytiquesSA();
  const sortants = useSortantsSA();
  const commerciaux = useCommerciauxSA();
  const depensesQ = useDepensesFinance();
  const [recherche, setRecherche] = useState("");
  const [type, setType] = useState("tous");
  const [vue, setVue] = useState<"chronologique" | "categorie">("chronologique");
  const [pdf, setPdf] = useState(false);

  const lignes = useMemo(() => {
    const l: Omit<Ligne, "cle">[] = [];
    const nomsP = new Map((paiements.data?.hotels ?? []).map((h) => [h.id, h.nom]));
    (paiements.data?.reservations ?? []).filter((r) => r.statut_paiement === "paye").forEach((r) =>
      l.push({ date: r.created_at, type: "encaissement", libelle: `${nomsP.get(r.hotel_id) ?? "Hôtel"} — ${T("réservation")}`, montant: r.montant_total, reference: r.geniuspay_reference ?? undefined }),
    );
    const nomsA = new Map((analytiques.data?.hotels ?? []).map((h) => [h.id, h.nom]));
    (analytiques.data?.abonnements ?? []).forEach((a) =>
      l.push({ date: a.created_at, type: "abonnement", libelle: `${nomsA.get(a.hotel_id) ?? "Hôtel"} — ${T("abonnement")} ${a.plan}`, montant: a.montant ?? 0 }),
    );
    (sortants.data?.payouts ?? []).filter((p) => p.statut === "complete").forEach((p) => {
      const reversement = p.type === "reversement_hotel";
      l.push({
        date: p.updated_at ?? p.created_at,
        type: reversement ? "reversement" : "commission",
        libelle: `${p.destinataire_nom} — ${T(reversement ? "reversement" : "commission")}`,
        montant: -p.montant,
      });
    });
    const nomsC = new Map((commerciaux.data?.commerciaux ?? []).map((c) => [c.id, `${c.prenom} ${c.nom}`]));
    (commerciaux.data?.paiements ?? []).forEach((p) => {
      if (!p.paye_le) return;
      l.push({ date: p.paye_le, type: "commission", libelle: `${nomsC.get(p.commercial_id) ?? "Commercial"} — ${T("commission")} ${p.mois?.slice(0, 7) ?? ""}`, montant: -(p.montant_fcfa ?? 0) });
    });
    (depensesQ.data ?? []).forEach((d) => l.push({ date: d.date_depense, type: "depense", libelle: d.libelle, montant: -d.montant }));

    // Solde courant calculé dans l'ordre chronologique, affichage du plus récent au plus ancien.
    l.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    let solde = 0;
    const avecSolde: Ligne[] = l.map((x, i) => {
      solde += x.montant;
      return { ...x, solde, cle: `${i}` };
    });
    return avecSolde.reverse();
  }, [paiements.data, analytiques.data, sortants.data, commerciaux.data, depensesQ.data, T]);

  const filtrees = useMemo(() => {
    const r = recherche.trim().toLowerCase();
    return lignes.filter((l) => (type === "tous" || l.type === type) && (!r || l.libelle.toLowerCase().includes(r) || l.reference?.toLowerCase().includes(r)));
  }, [lignes, recherche, type]);
  const entrees = filtrees.filter((l) => l.montant > 0).reduce((s, l) => s + l.montant, 0);
  const sorties = filtrees.filter((l) => l.montant < 0).reduce((s, l) => s + l.montant, 0);

  const groupes = useMemo(() => {
    const m = new Map<string, Ligne[]>();
    filtrees.forEach((l) => m.set(l.type, [...(m.get(l.type) ?? []), l]));
    return [...m.entries()].map(([t, ls]) => ({ type: t, lignes: ls, total: ls.reduce((s, l) => s + l.montant, 0) })).sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
  }, [filtrees]);

  const exporterPdf = async () => {
    setPdf(true);
    try {
      await partagerPdfTableau("grand-livre", {
        titre: "Grand livre",
        sousTitre: `${filtrees.length} mouvement(s)`,
        colonnes: ["Date", "Type", "Libellé", "Montant FCFA", "Solde courant"],
        lignes: filtrees.map((l) => [dateHeureFr(l.date), T(TYPES[l.type]?.libelle ?? l.type), l.libelle, l.montant, l.solde ?? ""]),
      });
    } catch (e) {
      alerte("Export impossible", e instanceof Error ? e.message : undefined);
    } finally {
      setPdf(false);
    }
  };
  const exporterCsv = () =>
    partagerCsv("grand-livre", [
      ["Date", "Type", "Libellé", "Montant FCFA", "Solde courant FCFA", "Référence"],
      ...filtrees.map((l) => [dateHeureFr(l.date), T(TYPES[l.type]?.libelle ?? l.type), l.libelle, l.montant, l.solde ?? "", l.reference ?? ""]),
    ]).catch(() => alerte("Export impossible"));

  const chargement = paiements.isLoading || analytiques.isLoading || sortants.isLoading || commerciaux.isLoading || depensesQ.isLoading;
  const recharger = () => { paiements.refetch(); analytiques.refetch(); sortants.refetch(); commerciaux.refetch(); depensesQ.refetch(); };

  const entete = (
    <View style={{ gap: 14, marginBottom: 6 }}>
      <EnteteCompta titre="Grand livre" sous="Journal chronologique de tous les mouvements d'argent — encaissements, reversements, commissions, dépenses." />
      <RangKpi>
        <CarteKpi libelle="Total entrées" valeur={`+${fmt(entrees)} FCFA`} couleurValeur="#10B981" />
        <CarteKpi libelle="Total sorties" valeur={`-${fmt(sorties)} FCFA`} couleurValeur={colors.error} />
        <CarteKpi libelle="Solde net" valeur={signe(entrees + sorties)} couleurValeur={entrees + sorties >= 0 ? "#10B981" : colors.error} />
      </RangKpi>
      <BarreRecherche valeur={recherche} onChange={setRecherche} placeholder="Rechercher…" />
      <Puces valeur={type} onChange={setType} options={[{ cle: "tous", libelle: "Tous les types" }, ...Object.entries(TYPES).map(([cle, m]) => ({ cle, libelle: m.libelle }))]} />
      <Puces<"chronologique" | "categorie"> valeur={vue} onChange={setVue} options={[{ cle: "chronologique", libelle: "Chronologique" }, { cle: "categorie", libelle: "Par catégorie" }]} />
      <View style={stylesCompta.entre}>
        <Text style={stylesCompta.nom}>{filtrees.length} {T("mouvement(s)")}</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <BoutonAction libelle="PDF" icone="picture-as-pdf" onPress={exporterPdf} occupe={pdf} desactive={filtrees.length === 0} />
          <BoutonAction libelle="CSV" icone="download" onPress={exporterCsv} desactive={filtrees.length === 0} />
        </View>
      </View>
    </View>
  );

  return (
    <EcranComptable titre="Grand livre" chargement={chargement} erreur={paiements.error ?? analytiques.error} onReessayer={recharger}>
      {vue === "chronologique" ? (
        <FlatList
          data={filtrees}
          keyExtractor={(l) => l.cle}
          ListHeaderComponent={entete}
          ListEmptyComponent={<Vide texte="Aucun mouvement trouvé." />}
          contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={paiements.isRefetching} onRefresh={recharger} tintColor={colors.white} />}
          initialNumToRender={20}
          renderItem={({ item: l }) => <LigneJournal l={l} />}
        />
      ) : (
        <FlatList
          data={groupes}
          keyExtractor={(g) => g.type}
          ListHeaderComponent={entete}
          ListEmptyComponent={<Vide texte="Aucun mouvement trouvé." />}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={paiements.isRefetching} onRefresh={recharger} tintColor={colors.white} />}
          renderItem={({ item: g }) => {
            const m = TYPES[g.type] ?? { libelle: g.type, couleur: colors.white };
            return (
              <View style={stylesCompta.carte}>
                <View style={stylesCompta.entre}>
                  <Text style={stylesCompta.nom}>{T(m.libelle)} <Text style={stylesCompta.detail}>({g.lignes.length})</Text></Text>
                  <Text style={[stylesCompta.montant, { color: m.couleur }]}>{signe(g.total)}</Text>
                </View>
                {g.lignes.map((l) => (
                  <View key={l.cle} style={stylesCompta.ligne}>
                    <Text style={[stylesCompta.ref, { width: 92 }]}>{dateHeureFr(l.date)}</Text>
                    <Text style={[stylesCompta.detail, { flex: 1, color: colors.white }]} numberOfLines={2}>{l.libelle}</Text>
                    <Text style={[styles.montantLigne, { color: m.couleur }]}>{signe(l.montant)}</Text>
                  </View>
                ))}
              </View>
            );
          }}
        />
      )}
    </EcranComptable>
  );
}

function LigneJournal({ l }: { l: Ligne }) {
  const { T } = useT();
  const m = TYPES[l.type] ?? { libelle: l.type, couleur: colors.white };
  return (
    <View style={stylesCompta.carte}>
      <View style={stylesCompta.entre}>
        <Text style={[stylesCompta.nom, { flex: 1 }]} numberOfLines={2}>{l.libelle}</Text>
        <Text style={[stylesCompta.montant, { color: m.couleur }]}>{signe(l.montant)}</Text>
      </View>
      <View style={stylesCompta.entre}>
        <Text style={stylesCompta.detail}>{T(m.libelle)} · {dateHeureFr(l.date)}</Text>
        <Text style={stylesCompta.ref}>{T("Solde")} {l.solde !== undefined ? `${l.solde < 0 ? "-" : ""}${fmt(l.solde)}` : "—"}</Text>
      </View>
      {l.reference ? <Text style={stylesCompta.ref} numberOfLines={1}>{l.reference}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  montantLigne: { fontFamily: fonts.syneBold, fontSize: 12 },
});
