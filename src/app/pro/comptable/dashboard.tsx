import { router } from "expo-router";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarteKpi, EcranComptable, EnteteCompta, RangKpi, stylesCompta } from "@/components/comptable/Commun";
import { Puces } from "@/components/pro/Commun";
import { AccesRapide, Barres, CarteSA, DEGRADE_HEROS } from "@/components/superadmin/Commun";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useDepensesFinance } from "@/hooks/comptable";
import { useAnalytiquesSA, useLogsSA, useSortantsSA } from "@/hooks/superadmin";
import { commissionsAVerser, dateFr, fmt, moisCle, moisGlissant, NIVEAU_LOG, ROUGE } from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Periode = "mois" | "trimestre" | "annee";
function debutPeriode(p: Periode): Date {
  const d = new Date();
  if (p === "mois") return new Date(d.getFullYear(), d.getMonth(), 1);
  if (p === "trimestre") return new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1);
  return new Date(d.getFullYear(), 0, 1);
}

const ACCES: { ecran: string; icone: IconName; libelle: string; desc: string; couleur: string }[] = [
  { ecran: "/pro/comptable/tresorerie", icone: "account-balance-wallet", libelle: "Trésorerie", desc: "Solde, engagements, comparatif mensuel", couleur: "#0EA5A4" },
  { ecran: "/pro/comptable/budget", icone: "pie-chart", libelle: "Budget & prévisions", desc: "Budget vs réel, projection annuelle", couleur: "#8B5CF6" },
  { ecran: "/pro/comptable/rapports", icone: "summarize", libelle: "Rapports & exports", desc: "Rapport mensuel, créances, par hôtel", couleur: "#D4A017" },
  { ecran: "/pro/comptable/paiements", icone: "payments", libelle: "Paiements & Abonnements", desc: "Transactions, reçus PDF, renouvellements", couleur: "#3B6FD9" },
  { ecran: "/pro/comptable/creances", icone: "request-quote", libelle: "Créances", desc: "Hôtels en retard de paiement", couleur: "#FF5A5F" },
  { ecran: "/pro/comptable/commerciaux", icone: "handshake", libelle: "Commissions commerciales", desc: "Suivi et marquage des versements", couleur: colors.otelixRed },
  { ecran: "/pro/comptable/depenses", icone: "receipt-long", libelle: "Dépenses", desc: "Charges de l'entreprise", couleur: "#D4A017" },
  { ecran: "/pro/comptable/journal", icone: "menu-book", libelle: "Grand livre", desc: "Tous les mouvements, en un journal", couleur: "#10B981" },
  { ecran: "/pro/comptable/recus", icone: "history", libelle: "Historique des reçus", desc: "Retélécharger un reçu déjà généré", couleur: "#8B5CF6" },
  { ecran: "/pro/comptable/logs", icone: "terminal", libelle: "Logs", desc: "Piste d'audit complète", couleur: "#3B6FD9" },
];

/** Vue d'ensemble comptable — portage de web/app/comptable/(protege)/dashboard. */
export default function ComptableDashboard() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const a = useAnalytiquesSA();
  const logsQ = useLogsSA();
  const sortants = useSortantsSA();
  const depensesQ = useDepensesFinance();
  const [periode, setPeriode] = useState<Periode>("mois");
  const [maintenant] = useState(() => new Date());

  const calc = useMemo(() => {
    const hotels = a.data?.hotels ?? [];
    const reservations = a.data?.reservations ?? [];
    const abonnements = a.data?.abonnements ?? [];
    const prix = new Map((a.data?.plansConfig ?? []).map((p) => [p.id, p.prix_mensuel]));
    const commissions = sortants.data?.commissions ?? [];
    const paiementsCom = sortants.data?.paiementsCommissions ?? [];
    const wallets = sortants.data?.wallets ?? [];
    const depenses = depensesQ.data ?? [];

    const actifs = hotels.filter((h) => h.statut === "actif");
    const mrr = actifs.reduce((s, h) => s + (prix.get(h.plan?.toLowerCase()) ?? 0), 0);
    const debut = debutPeriode(periode);
    const dans = (iso: string) => new Date(iso) >= debut;
    const encaisse = reservations.filter((r) => r.statut_paiement === "paye" && dans(r.created_at)).reduce((s, r) => s + (r.montant_total ?? 0), 0);
    const depensesPeriode = depenses.filter((d) => dans(d.date_depense)).reduce((s, d) => s + d.montant, 0);
    const commissionsPeriode = commissions.filter((c) => dans(c.mois)).reduce((s, c) => s + c.montant_fcfa, 0);

    // Score de santé : 40 % recouvrement, 30 % revenus/dépenses, 30 % pénalité créances (formule du web).
    const avecAbo = hotels.filter((h) => h.statut_abonnement);
    const enRetard = avecAbo.filter((h) => h.statut_abonnement === "suspendu");
    const recouvrement = avecAbo.length > 0 ? 100 * (1 - enRetard.length / avecAbo.length) : 100;
    const ratio = Math.min(100, Math.round(((encaisse + mrr) / Math.max(depensesPeriode, 1)) * 50));
    const penalite = 100 - Math.min(100, enRetard.length * 10);
    const score = Math.round(recouvrement * 0.4 + ratio * 0.3 + penalite * 0.3);

    const expires = abonnements.filter((x) => x.statut === "suspendu" || (x.expires_at && new Date(x.expires_at) < maintenant));
    const bientot = abonnements.filter((x) => {
      if (!x.expires_at || x.statut !== "actif") return false;
      const j = Math.ceil((new Date(x.expires_at).getTime() - maintenant.getTime()) / 86400000);
      return j <= 7 && j > 0;
    });

    const mois6 = Array.from({ length: 6 }, (_, i) => moisGlissant(5 - i));
    const revenus = mois6.map((m) => abonnements.filter((x) => x.created_at.slice(0, 7) === m.cle).reduce((s, x) => s + (x.montant ?? 0), 0));

    const moisActuel = moisCle();
    const aReverser = reservations.filter((r) => r.montant_hotel && r.statut_paiement === "paye" && !r.reverse_a_hotel).reduce((s, r) => s + (r.montant_hotel ?? 0), 0);
    const aVerser = commissionsAVerser(commissions, paiementsCom, moisActuel);
    const solde = wallets.reduce((s, w) => s + w.available_balance, 0);
    const soldeInsuffisant = wallets.length > 0 && solde < aReverser + aVerser;

    let retardTotal = 0;
    let retardNb = 0;
    new Set(commissions.filter((c) => c.mois < moisActuel).map((c) => c.mois)).forEach((mois) => {
      const parCommercial = new Map<string, number>();
      commissions.filter((c) => c.mois === mois).forEach((c) => parCommercial.set(c.commercial_id, (parCommercial.get(c.commercial_id) ?? 0) + c.montant_fcfa));
      parCommercial.forEach((montant, id) => {
        if (!paiementsCom.some((p) => p.commercial_id === id && p.mois === mois)) {
          retardTotal += montant;
          retardNb++;
        }
      });
    });

    return {
      hotels, actifs, mrr, encaisse, commissionsPeriode, score, expires, bientot, mois6, revenus,
      soldeInsuffisant, retardTotal, retardNb,
    };
  }, [a.data, sortants.data, depensesQ.data, periode, maintenant]);

  const alertes = [
    ...(calc.soldeInsuffisant ? [{ icone: "account-balance-wallet" as IconName, texte: T("Solde Jèko insuffisant pour couvrir les engagements en cours (reversements + commissions).") }] : []),
    ...(calc.retardNb > 0
      ? [{ icone: "schedule" as IconName, texte: T("{count} commission(s) commerciale(s) impayée(s) depuis plus d'un mois — {montant} FCFA.", { count: calc.retardNb, montant: fmt(calc.retardTotal) }) }]
      : []),
  ];
  const couleurScore = calc.score >= 70 ? "#10B981" : calc.score >= 40 ? "#C2650F" : ROUGE;
  const libelleScore = calc.score >= 70 ? "Bonne santé" : calc.score >= 40 ? "À surveiller" : "Préoccupant";
  const nomHotel = (id: string) => calc.hotels.find((h) => h.id === id)?.nom;
  const logs = logsQ.data?.systemLogs ?? [];

  return (
    <EcranComptable titre="Vue d'ensemble" chargement={a.isLoading} erreur={a.error} onReessayer={() => a.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl
            refreshing={a.isRefetching}
            onRefresh={() => { a.refetch(); logsQ.refetch(); sortants.refetch(); depensesQ.refetch(); }}
            tintColor={colors.white}
          />
        }
      >
        <View style={{ gap: 6 }}>
          <View style={styles.actif}>
            <View style={styles.point} />
            <Text style={styles.actifTexte}>{T("Espace comptable actif")}</Text>
          </View>
          <EnteteCompta titre="Vue d'ensemble" sous="Chiffres clés de la plateforme OTELIX." />
        </View>

        <Puces<Periode>
          valeur={periode}
          onChange={setPeriode}
          options={[
            { cle: "mois", libelle: "Ce mois" },
            { cle: "trimestre", libelle: "Ce trimestre" },
            { cle: "annee", libelle: "Cette année" },
          ]}
        />

        <View style={styles.score}>
          <View style={stylesCompta.entre}>
            <Text style={styles.scoreLibelle}>{T("Score de santé financière")}</Text>
            <Text style={[styles.scoreEtat, { color: couleurScore }]}>{T(libelleScore)}</Text>
          </View>
          <Text style={styles.scoreValeur}>{calc.score}<Text style={styles.scoreSur}>/100</Text></Text>
          <View style={styles.jauge}><View style={[styles.jaugeRemplie, { width: `${calc.score}%`, backgroundColor: couleurScore }]} /></View>
        </View>

        <RangKpi>
          <CarteKpi icone="payments" libelle="Revenus OTELIX (MRR)" valeur={`${fmt(calc.mrr)} FCFA`} sous="Somme des abonnements hôtels actifs" fond={DEGRADE_HEROS[1]} />
          <CarteKpi icone="account-balance-wallet" libelle="Encaissé (période)" valeur={`${fmt(calc.encaisse)} FCFA`} />
          <CarteKpi icone="apartment" libelle="Hôtels actifs" valeur={`${calc.actifs.length}/${calc.hotels.length}`} />
          <CarteKpi icone="handshake" libelle="Commissions commerciales (période)" valeur={`${fmt(calc.commissionsPeriode)} FCFA`} />
        </RangKpi>

        {alertes.length > 0 ? (
          <View style={styles.alertes}>
            {alertes.map((x, i) => (
              <View key={i} style={[styles.alerte, i > 0 && styles.alerteSep]}>
                <Icon name={x.icone} size={20} color={colors.hospitalityGold} />
                <Text style={styles.alerteTexte}>{x.texte}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {calc.expires.length + calc.bientot.length > 0 ? (
          <CarteSA
            titre="Abonnements à surveiller"
            action={<Text style={styles.lien} onPress={() => router.push("/pro/comptable/creances" as never)}>{T("Voir les créances")}</Text>}
          >
            {calc.expires.slice(0, 5).map((x) => {
              const nom = nomHotel(x.hotel_id);
              if (!nom) return null;
              return (
                <View key={x.id} style={stylesCompta.ligne}>
                  <Icon name="block" size={18} color={colors.error} />
                  <Text style={[stylesCompta.nom, { flex: 1 }]} numberOfLines={1}>{nom}</Text>
                  <Text style={[stylesCompta.detail, { color: colors.error }]}>{T("Abonnement expiré")}</Text>
                </View>
              );
            })}
            {calc.bientot.slice(0, 5).map((x) => {
              const nom = nomHotel(x.hotel_id);
              if (!nom || !x.expires_at) return null;
              const j = Math.ceil((new Date(x.expires_at).getTime() - maintenant.getTime()) / 86400000);
              return (
                <View key={x.id} style={stylesCompta.ligne}>
                  <Icon name="schedule" size={18} color="#3B6FD9" />
                  <Text style={[stylesCompta.nom, { flex: 1 }]} numberOfLines={1}>{nom}</Text>
                  <Text style={[stylesCompta.detail, { color: "#5B8DEF" }]}>{T("Expire dans")} {j} {T(j > 1 ? "jours" : "jour")}</Text>
                </View>
              );
            })}
          </CarteSA>
        ) : null}

        <CarteSA titre="Évolution des revenus OTELIX">
          <Barres
            categories={calc.mois6.map((m) => m.libelle)}
            series={[{ cle: "revenus", libelle: "Revenus", couleur: ROUGE, valeurs: calc.revenus }]}
            afficherValeurs
          />
        </CarteSA>

        <CarteSA
          titre="Activité récente"
          action={<Text style={styles.lien} onPress={() => router.push("/pro/comptable/logs" as never)}>{T("Voir tout")}</Text>}
        >
          {logs.length === 0 ? (
            <Text style={stylesCompta.detail}>{T("Aucun évènement pour le moment.")}</Text>
          ) : (
            logs.slice(0, 8).map((l) => (
              <View key={l.id} style={[stylesCompta.ligne, { alignItems: "flex-start" }]}>
                <View style={[styles.puceNiveau, { backgroundColor: NIVEAU_LOG[l.level]?.couleur ?? colors.white20 }]} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={stylesCompta.nom} numberOfLines={1}>{l.action}</Text>
                  <Text style={stylesCompta.ref}>{dateFr(l.created_at)} · {l.actor_name}</Text>
                </View>
              </View>
            ))
          )}
        </CarteSA>

        <View style={{ gap: 10 }}>
          {ACCES.map((x) => (
            <AccesRapide key={x.ecran} icone={x.icone} libelle={x.libelle} desc={x.desc} couleur={x.couleur} onPress={() => router.push(x.ecran as never)} />
          ))}
        </View>
      </ScrollView>
    </EcranComptable>
  );
}

const styles = StyleSheet.create({
  actif: { flexDirection: "row", alignItems: "center", gap: 6 },
  point: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#10B981" },
  actifTexte: { color: "#10B981", fontFamily: fonts.interSemiBold, fontSize: 12 },
  score: { gap: 8, padding: 16, borderRadius: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  scoreLibelle: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12 },
  scoreEtat: { fontFamily: fonts.interSemiBold, fontSize: 12 },
  scoreValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 30 },
  scoreSur: { color: colors.white50, fontSize: 15 },
  jauge: { height: 8, borderRadius: 4, backgroundColor: colors.white10, overflow: "hidden" },
  jaugeRemplie: { height: "100%", borderRadius: 4 },
  alertes: { borderRadius: 16, borderWidth: 1, borderColor: "rgba(212,160,23,0.3)", backgroundColor: "rgba(212,160,23,0.06)" },
  alerte: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  alerteSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(212,160,23,0.2)" },
  alerteTexte: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 13 },
  lien: { color: "#0EA5A4", fontFamily: fonts.interSemiBold, fontSize: 12 },
  puceNiveau: { width: 7, height: 7, borderRadius: 4, marginTop: 6 },
});
