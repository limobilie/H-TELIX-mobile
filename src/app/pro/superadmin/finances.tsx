import { useT } from "@/providers/LangProvider";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { EcranSuperadmin, fcfa } from "@/components/superadmin/Commun";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useFinancesSA } from "@/hooks/superadmin";
import { colors, fonts } from "@/theme";

const OR = "#EBA525";
type Onglet = "transactions" | "audit";

/**
 * Console financière — portage de web/app/superadmin/finances
 * (GET /api/finances/superadmin) : volumes collectés, commission 5 %,
 * transactions avec splits et journal d'audit.
 */
export default function SuperadminFinances() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const q = useFinancesSA();
  const [onglet, setOnglet] = useState<Onglet>("transactions");
  const s = q.data?.stats ?? {};

  return (
    <EcranSuperadmin titre="Finances" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <View style={{ gap: 6 }}>
          <View style={styles.badge}>
            <Icon name="shield" size={13} color="#f87171" />
            <Text style={styles.badgeTexte}><Tr>Super Admin Console · PRD-04</Tr></Text>
          </View>
          <Text style={styles.h1}>
            <Tr>{"Console Financière &"}</Tr> <Text style={{ color: OR }}><Tr>Audit Trail</Tr></Text>
          </Text>
          <Text style={styles.sous}>
            <Tr>{"Supervision globale des volumes collectés, des marges 5% OTELIX, des splits multi-services et journal infalsifiable."}</Tr>
          </Text>
        </View>

        <View style={styles.encaisse}>
          <View style={styles.encaisseRond}><Icon name="account-balance" size={24} color={OR} /></View>
          <View>
            <Text style={styles.petit}><Tr>{"Commission 5% Encaissée"}</Tr></Text>
            <Text style={[styles.valeur, { color: OR }]}>{fcfa(s.commissionsOtelix5Pct ?? 0)}</Text>
          </View>
        </View>

        <View style={styles.kpis}>
          <Kpi libelle="Volume Total Collecté (GMV)" valeur={fcfa(s.volumeTotalCollecte ?? 0)} />
          <Kpi libelle="Marge Brute OTELIX (5%)" valeur={fcfa(s.commissionsOtelix5Pct ?? 0)} couleur={OR} />
          <Kpi libelle="Transactions Traitées" valeur={String(s.nbTransactionsTotal ?? 0)} />
          <Kpi libelle="Lignes de Split Générées" valeur={String(s.nbSplitsGeneres ?? 0)} couleur="#d8b4fe" />
        </View>

        <Puces<Onglet>
          valeur={onglet}
          onChange={setOnglet}
          options={[
            { cle: "transactions", libelle: "Transactions & Splits", nombre: q.data?.transactions.length },
            { cle: "audit", libelle: "Journal d'Audit Infalsifiable", nombre: q.data?.auditLogs.length },
          ]}
        />

        {onglet === "transactions" ? (
          (q.data?.transactions ?? []).length === 0 ? (
            <Text style={styles.vide}><Tr>{"Aucune transaction."}</Tr></Text>
          ) : (
            (q.data?.transactions ?? []).map((tx) => (
              <View key={tx.id} style={styles.carte}>
                <View style={styles.ligneEntre}>
                  <Text style={styles.ref}>{tx.transaction_ref}</Text>
                  <View style={styles.statut}><Text style={styles.statutTexte}>{tx.statut_reversement}</Text></View>
                </View>
                <Text style={styles.nom}>{tx.hotel?.nom || T("Établissement")}</Text>
                <Ligne libelle="Base Fournisseur" valeur={fcfa(tx.montant_initial_total ?? 0)} />
                <Ligne libelle="Commission (5%)" valeur={`+${fcfa(tx.commission_otelix_5pct ?? 0)}`} couleur={OR} />
                <Ligne libelle="Total Payé Client" valeur={fcfa(tx.montant_final_paye ?? 0)} couleur="#34d399" />
                {tx.geniuspay_reference ? <Ligne libelle="Passerelle" valeur={tx.geniuspay_reference} /> : null}
              </View>
            ))
          )
        ) : (q.data?.auditLogs ?? []).length === 0 ? (
          <Text style={styles.vide}><Tr>{"Aucun événement."}</Tr></Text>
        ) : (
          (q.data?.auditLogs ?? []).map((log) => (
            <View key={log.id} style={styles.carte}>
              <View style={styles.ligneEntre}>
                <Text style={styles.nom}>{log.action}</Text>
                <View style={styles.acteur}><Text style={styles.acteurTexte}>{log.actor_type}</Text></View>
              </View>
              <Text style={styles.petit}>{new Date(log.created_at).toLocaleString("fr-FR")}</Text>
              <Text style={styles.etat}>
                {log.ancien_etat ?? "—"} ➔ <Text style={{ color: "#34d399", fontFamily: fonts.interBold }}>{log.nouvel_etat ?? "—"}</Text>
              </Text>
              {log.motif ? <Text style={styles.detail}>{log.motif}</Text> : null}
            </View>
          ))
        )}
      </ScrollView>
    </EcranSuperadmin>
  );
}

function Kpi({ libelle, valeur, couleur = colors.white }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiLibelle}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.kpiValeur, { color: couleur }]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
    </View>
  );
}

function Ligne({ libelle, valeur, couleur = colors.white70 }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={styles.ligneEntre}>
      <Text style={styles.detail}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.valeurLigne, { color: couleur }]} numberOfLines={1}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: "rgba(239,68,68,0.3)", backgroundColor: "rgba(239,68,68,0.1)" },
  badgeTexte: { color: "#f87171", fontFamily: fonts.syneBold, fontSize: 10, letterSpacing: 0.5, textTransform: "uppercase" },
  h1: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 24 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  encaisse: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 18, backgroundColor: "#12141F", borderWidth: 1, borderColor: colors.white10 },
  encaisseRond: { width: 48, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(235,165,37,0.12)", borderWidth: 1, borderColor: "rgba(235,165,37,0.3)" },
  valeur: { fontFamily: fonts.syneExtraBold, fontSize: 20 },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { flexGrow: 1, flexBasis: "45%", padding: 14, gap: 6, borderRadius: 16, backgroundColor: "#12141F", borderWidth: 1, borderColor: colors.white08 },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 10, textTransform: "uppercase" },
  kpiValeur: { fontFamily: fonts.syneExtraBold, fontSize: 20 },
  carte: { padding: 14, gap: 6, borderRadius: 16, backgroundColor: "#12141F", borderWidth: 1, borderColor: colors.white08 },
  ligneEntre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  ref: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12, letterSpacing: 0.3 },
  nom: { flexShrink: 1, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  statut: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: "rgba(16,185,129,0.1)", borderWidth: 1, borderColor: "rgba(16,185,129,0.2)" },
  statutTexte: { color: "#34d399", fontFamily: fonts.interSemiBold, fontSize: 10 },
  acteur: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: "rgba(168,85,247,0.12)" },
  acteurTexte: { color: "#d8b4fe", fontFamily: fonts.interSemiBold, fontSize: 10 },
  etat: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  valeurLigne: { flexShrink: 1, fontFamily: fonts.interSemiBold, fontSize: 13 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", marginTop: 24 },
});
