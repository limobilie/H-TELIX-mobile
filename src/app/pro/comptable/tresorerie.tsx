import { router } from "expo-router";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarteVirtuelle } from "@/components/comptable/CarteVirtuelle";
import { BoutonAction, CarteKpi, EcranComptable, EnteteCompta, RangKpi, stylesCompta } from "@/components/comptable/Commun";
import { Barres, CarteSA, DEGRADE_HEROS } from "@/components/superadmin/Commun";
import { Icon } from "@/components/ui/Icon";
import { useDepensesFinance } from "@/hooks/comptable";
import { useAnalytiquesSA, usePaiementsSA, useSortantsSA } from "@/hooks/superadmin";
import { partagerCsv } from "@/lib/csv";
import { commissionsAVerser, fmt, moisCle, moisGlissant, ROUGE, TEAL } from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const signe = (n: number) => `${n >= 0 ? "+" : "-"}${fmt(n)}`;

/** Trésorerie — portage de web/app/comptable/(protege)/tresorerie. */
export default function ComptableTresorerie() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const paiements = usePaiementsSA();
  const sortants = useSortantsSA();
  const analytiques = useAnalytiquesSA();
  const depensesQ = useDepensesFinance();
  const [erreurCsv, setErreurCsv] = useState<string | null>(null);

  const c = useMemo(() => {
    const reservations = paiements.data?.reservations ?? [];
    const hotels = paiements.data?.hotels ?? [];
    const prix = new Map((paiements.data?.plansConfig ?? []).map((p) => [p.id, p.prix_mensuel]));
    const wallets = sortants.data?.wallets ?? [];
    const abonnements = analytiques.data?.abonnements ?? [];
    const depenses = depensesQ.data ?? [];

    const aReverser = reservations.filter((r) => r.montant_hotel && r.statut_paiement === "paye" && !r.reverse_a_hotel).reduce((s, r) => s + (r.montant_hotel ?? 0), 0);
    const aVerser = commissionsAVerser(sortants.data?.commissions ?? [], sortants.data?.paiementsCommissions ?? [], moisCle());
    const solde = wallets.reduce((s, w) => s + w.available_balance, 0);
    const nette = solde - (aReverser + aVerser);

    const mois = Array.from({ length: 12 }, (_, i) => moisGlissant(11 - i, true)).map((m) => ({
      ...m,
      revenus: abonnements.filter((a) => a.created_at.slice(0, 7) === m.cle).reduce((s, a) => s + (a.montant ?? 0), 0),
      depenses: depenses.filter((d) => d.date_depense.slice(0, 7) === m.cle).reduce((s, d) => s + d.montant, 0),
    }));
    const dernier = mois[mois.length - 1];
    const precedent = mois[mois.length - 2];
    const mom = precedent.revenus > 0 ? Math.round(((dernier.revenus - precedent.revenus) / precedent.revenus) * 100) : null;
    const anPasse = (() => {
      const d = new Date();
      d.setMonth(d.getMonth() - 12);
      const cle = d.toISOString().slice(0, 7);
      return abonnements.filter((a) => a.created_at.slice(0, 7) === cle).reduce((s, a) => s + (a.montant ?? 0), 0);
    })();
    const yoy = anPasse > 0 ? Math.round(((dernier.revenus - anPasse) / anPasse) * 100) : null;

    // Cumul net à partir de 0 au début de la fenêtre : tendance, pas un solde bancaire absolu.
    let cumul = 0;
    const flux = mois.map((m) => {
      const net = m.revenus - m.depenses;
      cumul += net;
      return { libelle: m.libelle, entrees: m.revenus, sorties: m.depenses, net, cumul };
    });

    const moyenne3 = mois.slice(-3).reduce((s, m) => s + m.depenses, 0) / 3;
    const reserve = moyenne3 > 0 ? nette / moyenne3 : null;
    const dans30 = new Date();
    dans30.setDate(dans30.getDate() + 30);
    const maintenant = new Date();
    const renouvellements = hotels
      .filter((h) => h.statut_abonnement === "actif" && h.date_expiration && new Date(h.date_expiration) <= dans30 && new Date(h.date_expiration) >= maintenant)
      .reduce((s, h) => s + (prix.get(h.plan?.toLowerCase()) ?? 0), 0);

    return {
      aReverser, aVerser, solde, nette, mois, mom, yoy, flux, reserve, renouvellements,
      depensesMois: dernier.depenses,
      resultatMois: dernier.revenus - dernier.depenses,
      previsionnel: solde + renouvellements - moyenne3,
    };
  }, [paiements.data, sortants.data, analytiques.data, depensesQ.data]);

  const exporter = async () => {
    setErreurCsv(null);
    try {
      await partagerCsv("flux-mensuel", [
        ["Mois", "Entrées FCFA", "Sorties FCFA", "Net FCFA", "Solde cumulé FCFA"],
        ...c.flux.map((m) => [m.libelle, m.entrees, -m.sorties, m.net, m.cumul]),
      ]);
    } catch {
      setErreurCsv(T("Export impossible."));
    }
  };

  const chargement = paiements.isLoading || sortants.isLoading || analytiques.isLoading || depensesQ.isLoading;
  const walletConfigure = sortants.data?.walletConfigure ?? true;

  return (
    <EcranComptable titre="Trésorerie" chargement={chargement} erreur={paiements.error ?? analytiques.error} onReessayer={() => { paiements.refetch(); analytiques.refetch(); }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl
            refreshing={paiements.isRefetching}
            onRefresh={() => { paiements.refetch(); sortants.refetch(); analytiques.refetch(); depensesQ.refetch(); }}
            tintColor={colors.white}
          />
        }
      >
        <EnteteCompta titre="Trésorerie" sous="Solde, engagements restants et évolution des revenus." />

        {!walletConfigure ? (
          <View style={styles.avert}>
            <Icon name="info-outline" size={18} color={colors.hospitalityGold} />
            <Text style={styles.avertTexte}>{T("Portefeuille Jèko non configuré — le solde ci-dessous ne reflète pas la trésorerie réelle.")}</Text>
          </View>
        ) : null}

        <CarteVirtuelle titulaire="OTELIX — Compte plateforme" solde={c.solde} libelleSolde="Solde disponible (Jèko)" reference="otelix-platform" />

        <RangKpi>
          <CarteKpi icone="account-balance-wallet" libelle="Solde disponible (Jèko)" valeur={`${fmt(c.solde)} FCFA`} fond={DEGRADE_HEROS[1]} />
          <CarteKpi icone="outgoing-mail" libelle="À reverser aux hôtels" valeur={`${fmt(c.aReverser)} FCFA`} sous="Réservations payées, pas encore reversées" />
          <CarteKpi icone="handshake" libelle="Commissions à verser (ce mois)" valeur={`${fmt(c.aVerser)} FCFA`} />
          <CarteKpi icone="savings" libelle="Trésorerie nette" valeur={`${c.nette < 0 ? "-" : ""}${fmt(c.nette)} FCFA`} sous="Solde disponible − engagements restants" />
        </RangKpi>

        <RangKpi>
          <CarteKpi libelle="Dépenses (ce mois)" valeur={`${fmt(c.depensesMois)} FCFA`} />
          <CarteKpi
            libelle="Résultat net (ce mois)"
            valeur={`${signe(c.resultatMois)} FCFA`}
            couleurValeur={c.resultatMois >= 0 ? "#10B981" : colors.error}
          />
          <Croissance libelle="Croissance mois sur mois" pct={c.mom} />
          <Croissance libelle="Croissance sur un an (même mois)" pct={c.yoy} />
          <CarteKpi
            libelle="Jauge de couverture"
            valeur={c.reserve === null ? "—" : `${c.reserve.toFixed(1)} ${T("mois")}`}
            sous="de réserve au rythme de dépenses actuel"
          />
          <CarteKpi
            libelle="Solde prévisionnel (30 jours)"
            valeur={`${c.previsionnel < 0 ? "-" : ""}${fmt(c.previsionnel)} FCFA`}
            couleurValeur={c.previsionnel >= 0 ? colors.white : colors.error}
            sous={T("+ {r} FCFA de renouvellements attendus", { r: fmt(c.renouvellements) })}
          />
        </RangKpi>

        <CarteSA
          titre="Revenus vs Dépenses (12 derniers mois)"
          action={<Text style={styles.lien} onPress={() => router.push("/pro/comptable/depenses" as never)}>{T("Gérer les dépenses")}</Text>}
        >
          <Barres
            categories={c.mois.map((m) => m.libelle)}
            series={[
              { cle: "revenus", libelle: "Revenus", couleur: TEAL, valeurs: c.mois.map((m) => m.revenus) },
              { cle: "depenses", libelle: "Dépenses", couleur: ROUGE, valeurs: c.mois.map((m) => m.depenses) },
            ]}
          />
        </CarteSA>

        <CarteSA titre="Tendance de trésorerie nette cumulée (12 mois)">
          <Tendance valeurs={c.flux.map((m) => m.cumul)} libelles={c.flux.map((m) => m.libelle)} />
        </CarteSA>

        <CarteSA titre="Flux mensuel détaillé" action={<BoutonAction libelle="Exporter CSV" icone="download" onPress={exporter} />}>
          {erreurCsv ? <Text style={stylesCompta.erreur}>{erreurCsv}</Text> : null}
          {c.flux.map((m, i) => (
            <View key={i} style={stylesCompta.ligne}>
              <Text style={[stylesCompta.nom, { width: 64 }]}>{m.libelle}</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[stylesCompta.detail, { color: "#10B981" }]}>+{fmt(m.entrees)} · <Text style={{ color: colors.error }}>-{fmt(m.sorties)}</Text></Text>
                <Text style={[stylesCompta.detail, { color: m.net >= 0 ? "#10B981" : colors.error }]}>{T("Net")} {signe(m.net)}</Text>
              </View>
              <Text style={[stylesCompta.montant, m.cumul < 0 && { color: colors.error }]}>{m.cumul < 0 ? "-" : ""}{fmt(m.cumul)} FCFA</Text>
            </View>
          ))}
        </CarteSA>
      </ScrollView>
    </EcranComptable>
  );
}

function Croissance({ libelle, pct }: { libelle: string; pct: number | null }) {
  if (pct === null) return <CarteKpi libelle={libelle} valeur="—" sous="Pas assez de données historiques" />;
  return <CarteKpi libelle={libelle} valeur={`${pct >= 0 ? "+" : ""}${pct}%`} couleurValeur={pct >= 0 ? "#10B981" : colors.error} />;
}

/** Tendance (TrendChart du web) : barres positives/négatives autour d'un axe zéro. */
function Tendance({ valeurs, libelles }: { valeurs: number[]; libelles: string[] }) {
  const max = Math.max(1, ...valeurs.map((v) => Math.abs(v)));
  const H = 60;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", height: H * 2 + 2, gap: 4 }}>
        {valeurs.map((v, i) => (
          <View key={i} style={{ flex: 1, height: "100%", justifyContent: "center" }}>
            <View style={{ height: H, justifyContent: "flex-end" }}>
              {v > 0 ? <View style={{ height: Math.max(2, (v / max) * H), backgroundColor: TEAL, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} /> : null}
            </View>
            <View style={{ height: 2, backgroundColor: colors.white15 }} />
            <View style={{ height: H }}>
              {v < 0 ? <View style={{ height: Math.max(2, (-v / max) * H), backgroundColor: ROUGE, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 }} /> : null}
            </View>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {libelles.map((l, i) => (
          <Text key={i} style={styles.axe} numberOfLines={1}>{l}</Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  avert: { flexDirection: "row", gap: 10, padding: 14, borderRadius: 14, backgroundColor: "rgba(212,160,23,0.1)", borderWidth: 1, borderColor: "rgba(212,160,23,0.25)" },
  avertTexte: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 12 },
  lien: { color: TEAL, fontFamily: fonts.interSemiBold, fontSize: 12 },
  axe: { flex: 1, color: colors.white50, fontFamily: fonts.inter, fontSize: 8, textAlign: "center" },
});
