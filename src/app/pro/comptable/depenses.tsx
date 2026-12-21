import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoutonAction, CarteKpi, EcranComptable, EnteteCompta, RangKpi, stylesCompta, Vide } from "@/components/comptable/Commun";
import { BoutonIcone, FONDS_STATS } from "@/components/gestion/Commun";
import { CarteSA } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { ajouterDepenseFinance, supprimerDepenseFinance, useDepensesFinance } from "@/hooks/comptable";
import { alerte } from "@/lib/alerte";
import { ApiError } from "@/lib/api";
import { partagerCsv } from "@/lib/csv";
import { CATEGORIES_DEPENSE, COULEUR_CATEGORIE, dateFr, dateValide, fmt, LIBELLE_CATEGORIE } from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const aujourdhui = () => new Date().toISOString().slice(0, 10);
const FORMULAIRE_VIDE = () => ({ montant: "", libelle: "", categorie: "autre", dateDepense: aujourdhui() });

/** Dépenses de l'entreprise OTELIX — portage de web/app/comptable/(protege)/depenses. */
export default function ComptableDepenses() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useDepensesFinance();
  const [ouvert, setOuvert] = useState(false);
  const [form, setForm] = useState(FORMULAIRE_VIDE);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [suppression, setSuppression] = useState<string | null>(null);

  const depenses = useMemo(() => q.data ?? [], [q.data]);
  const moisActuel = new Date().toISOString().slice(0, 7);
  const totalMois = useMemo(() => depenses.filter((d) => d.date_depense.slice(0, 7) === moisActuel).reduce((s, d) => s + d.montant, 0), [depenses, moisActuel]);
  const total = useMemo(() => depenses.reduce((s, d) => s + d.montant, 0), [depenses]);
  const parCategorie = useMemo(
    () =>
      CATEGORIES_DEPENSE.map((c) => ({ id: c, total: depenses.filter((d) => d.categorie === c).reduce((s, d) => s + d.montant, 0) }))
        .filter((c) => c.total > 0)
        .sort((a, b) => b.total - a.total),
    [depenses],
  );
  const maxCategorie = Math.max(1, ...parCategorie.map((c) => c.total));

  const recharger = () => qc.invalidateQueries({ queryKey: ["superadmin", "depenses-otelix"] });

  const ajouter = async () => {
    const montant = Number(form.montant);
    if (!form.libelle.trim() || !Number.isFinite(montant) || montant <= 0) return setErreur(T("Libellé et montant requis."));
    if (!dateValide(form.dateDepense)) return setErreur(T("Date invalide (format AAAA-MM-JJ)."));
    setEnvoi(true);
    setErreur(null);
    try {
      await ajouterDepenseFinance({ montant, libelle: form.libelle.trim(), categorie: form.categorie, dateDepense: form.dateDepense });
      setForm(FORMULAIRE_VIDE());
      setOuvert(false);
      await recharger();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec."));
    } finally {
      setEnvoi(false);
    }
  };

  const supprimer = (id: string, libelle: string) =>
    alerte("Supprimer cette dépense ?", libelle, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          setSuppression(id);
          try {
            await supprimerDepenseFinance(id);
            await recharger();
          } catch (e) {
            alerte("Échec", e instanceof Error ? e.message : undefined);
          } finally {
            setSuppression(null);
          }
        },
      },
    ]);

  const exporter = () =>
    partagerCsv("depenses-otelix", [
      ["Libellé", "Catégorie", "Montant FCFA", "Date"],
      ...depenses.map((d) => [d.libelle, T(LIBELLE_CATEGORIE[d.categorie] ?? d.categorie), d.montant, dateFr(d.date_depense)]),
    ]).catch(() => alerte("Export impossible"));

  return (
    <EcranComptable titre="Dépenses" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <EnteteCompta titre="Dépenses" sous="Charges de l'entreprise OTELIX — nécessaires au calcul du résultat net." />
        <Button label="Ajouter une dépense" icon="add" onPress={() => { setErreur(null); setOuvert(true); }} />

        <RangKpi>
          <CarteKpi libelle="Dépenses ce mois-ci" valeur={`${fmt(totalMois)} FCFA`} fond={FONDS_STATS.rouge} />
          <CarteKpi libelle="Total enregistré" valeur={`${fmt(total)} FCFA`} />
        </RangKpi>

        {parCategorie.length > 0 ? (
          <CarteSA titre="Répartition par catégorie">
            {parCategorie.map((c) => (
              <View key={c.id} style={{ gap: 4 }}>
                <View style={stylesCompta.entre}>
                  <Text style={stylesCompta.detail}>{T(LIBELLE_CATEGORIE[c.id])}</Text>
                  <Text style={styles.valeurBarre}>{fmt(c.total)}</Text>
                </View>
                <View style={styles.fond}>
                  <View style={[styles.barre, { width: `${Math.max(4, (c.total / maxCategorie) * 100)}%`, backgroundColor: COULEUR_CATEGORIE[c.id] }]} />
                </View>
              </View>
            ))}
          </CarteSA>
        ) : null}

        <CarteSA
          titre={`${depenses.length} ${T("dépense(s)")}`}
          action={depenses.length > 0 ? <BoutonAction libelle="Exporter CSV" icone="download" onPress={exporter} /> : undefined}
        >
          {depenses.length === 0 ? (
            <Vide texte="Aucune dépense enregistrée." />
          ) : (
            depenses.map((d) => (
              <View key={d.id} style={stylesCompta.ligne}>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={stylesCompta.nom} numberOfLines={2}>{d.libelle}</Text>
                  <Text style={stylesCompta.detail}>{T(LIBELLE_CATEGORIE[d.categorie] ?? d.categorie)} · {dateFr(d.date_depense)}</Text>
                </View>
                <Text style={[stylesCompta.montant, { color: colors.error }]}>{fmt(d.montant)} FCFA</Text>
                <BoutonIcone icone="delete" libelle="Supprimer" couleur={colors.error} bordure="rgba(255,90,95,0.3)" occupe={suppression === d.id} onPress={() => supprimer(d.id, d.libelle)} />
              </View>
            ))
          )}
        </CarteSA>
      </ScrollView>

      <Sheet visible={ouvert} onClose={() => setOuvert(false)} title="Ajouter une dépense" icon="receipt-long">
        <View style={{ gap: 12 }}>
          <Field label="Libellé" value={form.libelle} onChangeText={(v) => setForm((p) => ({ ...p, libelle: v }))} placeholder="Ex: Hébergement Vercel — juillet" />
          <Field
            label="Montant (FCFA)"
            value={form.montant}
            onChangeText={(v) => setForm((p) => ({ ...p, montant: v.replace(/[^\d]/g, "") }))}
            keyboardType="number-pad"
          />
          <Field
            label="Date (AAAA-MM-JJ)"
            value={form.dateDepense}
            onChangeText={(v) => setForm((p) => ({ ...p, dateDepense: v }))}
            autoCapitalize="none"
            maxLength={10}
          />
          <Text style={styles.label}>{T("Catégorie")}</Text>
          {CATEGORIES_DEPENSE.map((c) => (
            <Choice key={c} label={LIBELLE_CATEGORIE[c]} selected={form.categorie === c} onPress={() => setForm((p) => ({ ...p, categorie: c }))} />
          ))}
          {erreur ? <Text style={stylesCompta.erreur}>{erreur}</Text> : null}
          <Button label="Enregistrer" onPress={ajouter} loading={envoi} disabled={!form.libelle || !form.montant} />
        </View>
      </Sheet>
    </EcranComptable>
  );
}

const styles = StyleSheet.create({
  fond: { height: 22, borderRadius: 8, backgroundColor: colors.white08, overflow: "hidden" },
  barre: { height: "100%", borderRadius: 8 },
  valeurBarre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  label: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
});
