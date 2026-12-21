import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarteKpi, EcranComptable, EnteteCompta, RangKpi, stylesCompta } from "@/components/comptable/Commun";
import { SelecteurMois } from "@/components/comptable/SelecteurMois";
import { Barres, CarteSA } from "@/components/superadmin/Commun";
import { Icon } from "@/components/ui/Icon";
import { enregistrerBudgetFinance, useBudgetsFinance, useDepensesFinance } from "@/hooks/comptable";
import { ApiError } from "@/lib/api";
import { CATEGORIES_DEPENSE, fmt, LIBELLE_CATEGORIE, moisGlissant, ROUGE, TEAL } from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const moisActuel = () => moisGlissant(0).cle;

/** Budget & prévisions — portage de web/app/comptable/(protege)/budget. */
export default function ComptableBudget() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const budgetsQ = useBudgetsFinance();
  const depensesQ = useDepensesFinance();
  const [mois, setMois] = useState(moisActuel);
  const [saisie, setSaisie] = useState<Record<string, string>>({});
  const [moisInitialise, setMoisInitialise] = useState("");
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const budgets = useMemo(() => budgetsQ.data ?? [], [budgetsQ.data]);
  const depenses = useMemo(() => depensesQ.data ?? [], [depensesQ.data]);

  // Pré-remplit la saisie avec les budgets du mois choisi (comme le web).
  if (budgetsQ.data && moisInitialise !== mois) {
    setMoisInitialise(mois);
    const init: Record<string, string> = {};
    CATEGORIES_DEPENSE.forEach((c) => {
      const b = budgets.find((x) => x.categorie === c && x.mois.slice(0, 7) === mois);
      init[c] = b ? String(b.montant_prevu) : "";
    });
    setSaisie(init);
  }

  const comparaison = useMemo(
    () =>
      CATEGORIES_DEPENSE.map((c) => ({
        categorie: c,
        prevu: budgets.find((b) => b.categorie === c && b.mois.slice(0, 7) === mois)?.montant_prevu ?? 0,
        reel: depenses.filter((d) => d.categorie === c && d.date_depense.slice(0, 7) === mois).reduce((s, d) => s + d.montant, 0),
      })).filter((c) => c.prevu > 0 || c.reel > 0),
    [budgets, depenses, mois],
  );

  // Projection : moyenne mensuelle des 6 derniers mois × mois restants + réalisé de l'année.
  const projection = useMemo(() => {
    const cles = Array.from({ length: 6 }, (_, i) => moisGlissant(5 - i).cle);
    const total6 = cles.reduce((s, k) => s + depenses.filter((d) => d.date_depense.slice(0, 7) === k).reduce((t, d) => t + d.montant, 0), 0);
    const moyenne = total6 / 6;
    const annee = new Date().getFullYear();
    const restants = 12 - (new Date().getMonth() + 1);
    const realise = depenses.filter((d) => new Date(d.date_depense).getFullYear() === annee).reduce((s, d) => s + d.montant, 0);
    return { moyenne, realise, annuelle: realise + moyenne * restants };
  }, [depenses]);

  const enregistrer = async (categorie: string) => {
    const montant = Number((saisie[categorie] ?? "").replace(/\s/g, ""));
    if (!Number.isFinite(montant) || montant < 0 || saisie[categorie] === "") return;
    setEnCours(categorie);
    setErreur(null);
    try {
      await enregistrerBudgetFinance(categorie, `${mois}-01`, montant);
      await qc.invalidateQueries({ queryKey: ["superadmin", "budgets-otelix"] });
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec de l'enregistrement."));
    } finally {
      setEnCours(null);
    }
  };

  return (
    <EcranComptable titre="Budget & prévisions" chargement={budgetsQ.isLoading || depensesQ.isLoading} erreur={budgetsQ.error ?? depensesQ.error} onReessayer={() => { budgetsQ.refetch(); depensesQ.refetch(); }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={budgetsQ.isRefetching} onRefresh={() => { budgetsQ.refetch(); depensesQ.refetch(); }} tintColor={colors.white} />}
      >
        <EnteteCompta titre="Budget & prévisions" sous="Budget mensuel par catégorie, comparé aux dépenses réelles, et projection de fin d'année." />

        <RangKpi>
          <CarteKpi libelle="Dépenses réalisées (année)" valeur={`${fmt(projection.realise)} FCFA`} />
          <CarteKpi libelle="Moyenne mensuelle (6 mois)" valeur={`${fmt(projection.moyenne)} FCFA`} />
          <CarteKpi libelle="Projection fin d'année" valeur={`${fmt(projection.annuelle)} FCFA`} couleurValeur={colors.hospitalityGold} />
        </RangKpi>

        <CarteSA titre="Saisir le budget du mois">
          <SelecteurMois mois={mois} onChange={setMois} />
          {erreur ? <Text style={stylesCompta.erreur}>{erreur}</Text> : null}
          {CATEGORIES_DEPENSE.map((c) => (
            <View key={c} style={styles.ligne}>
              <Text style={styles.categorie} numberOfLines={1}>{T(LIBELLE_CATEGORIE[c])}</Text>
              <TextInput
                value={saisie[c] ?? ""}
                onChangeText={(v) => setSaisie((p) => ({ ...p, [c]: v.replace(/[^\d]/g, "") }))}
                placeholder="0"
                placeholderTextColor={colors.white50}
                keyboardType="number-pad"
                style={styles.champ}
              />
              <Pressable
                onPress={() => enregistrer(c)}
                disabled={enCours === c}
                accessibilityRole="button"
                accessibilityLabel={T("Enregistrer")}
                style={[styles.valider, { opacity: enCours === c ? 0.5 : 1 }]}
              >
                {enCours === c ? <ActivityIndicator size="small" color={colors.white} /> : <Icon name="check" size={18} color={colors.white} />}
              </Pressable>
            </View>
          ))}
        </CarteSA>

        {comparaison.length > 0 ? (
          <CarteSA titre={T("Budget vs Réel — {mois}", { mois })}>
            <Barres
              categories={comparaison.map((c) => T(LIBELLE_CATEGORIE[c.categorie]))}
              series={[
                { cle: "prevu", libelle: "Budget prévu", couleur: TEAL, valeurs: comparaison.map((c) => c.prevu) },
                { cle: "reel", libelle: "Réel", couleur: ROUGE, valeurs: comparaison.map((c) => c.reel) },
              ]}
            />
            {comparaison.map((c) => (
              <View key={c.categorie} style={stylesCompta.ligne}>
                <Text style={[stylesCompta.nom, { flex: 1 }]} numberOfLines={1}>{T(LIBELLE_CATEGORIE[c.categorie])}</Text>
                <Text style={[stylesCompta.detail, { color: TEAL }]}>{fmt(c.prevu)}</Text>
                <Text style={[stylesCompta.detail, { color: c.reel > c.prevu ? colors.error : colors.white }]}>{fmt(c.reel)} FCFA</Text>
              </View>
            ))}
          </CarteSA>
        ) : null}
      </ScrollView>
    </EcranComptable>
  );
}

const styles = StyleSheet.create({
  ligne: { flexDirection: "row", alignItems: "center", gap: 8 },
  categorie: { width: 130, color: colors.white70, fontFamily: fonts.inter, fontSize: 12 },
  champ: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 14, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, borderWidth: 1, borderColor: colors.white15, backgroundColor: colors.white08 },
  valider: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center" },
});
