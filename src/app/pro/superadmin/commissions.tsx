import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import type { Commission } from "@/hooks/pro-etablissement";
import { marquerReversementEffectueSA, useCommissionsPlateformeSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { partagerCsv } from "@/lib/csv";
import { dateHeure } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

// STATUS_BADGES de web/app/admin/commissions.
const STATUTS: Record<string, { libelle: string; couleur: string }> = {
  en_attente: { libelle: "En attente", couleur: "#F59E0B" },
  confirme: { libelle: "Confirmé", couleur: colors.success },
  en_route: { libelle: "En route", couleur: "#3B82F6" },
  a_bord: { libelle: "À bord", couleur: "#8B5CF6" },
  termine: { libelle: "Terminé", couleur: colors.white50 },
  annule: { libelle: "Annulé", couleur: "#F43F5E" },
};
const OR = "#EBA525";
const PAS = 10;
const f = (n: number | null | undefined) => `${(n ?? 0).toLocaleString("fr-FR")} F`;
type Service = "tous" | "taxi" | "reservation" | "conciergerie";
type Statut = "tous" | "confirme" | "en_route" | "termine" | "en_attente" | "annule";

/**
 * Registre des commissions OTELIX, vue plateforme (web/app/superadmin/commissions,
 * qui réutilise web/app/admin/commissions) : toutes les commissions, export CSV
 * et confirmation des reversements envoyés aux hôtels.
 */
export default function SuperadminCommissions() {
  const insets = useSafeAreaInsets();
  const { T, Tauto } = useT();
  const qc = useQueryClient();
  const q = useCommissionsPlateformeSA();
  const [recherche, setRecherche] = useState("");
  const [service, setService] = useState<Service>("tous");
  const [statut, setStatut] = useState<Statut>("tous");
  const [limite, setLimite] = useState(PAS);
  const [detail, setDetail] = useState<Commission | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const stats = q.data?.stats;
  const filtrees = useMemo(() => {
    const r = recherche.trim().toLowerCase();
    return (q.data?.commissions ?? []).filter((c) => {
      if (service !== "tous" && c.service !== service) return false;
      if (statut !== "tous" && c.statut !== statut) return false;
      if (!r) return true;
      return [c.clientNom, c.fournisseurNom, c.details, c.id].some((v) => (v ?? "").toLowerCase().includes(r));
    });
  }, [q.data, recherche, service, statut]);
  const visibles = useMemo(() => filtrees.slice(0, limite), [filtrees, limite]);

  const exporter = async () => {
    if (!filtrees.length) return;
    try {
      await partagerCsv(
        `OTELIX-Commissions-${new Date().toISOString().slice(0, 10)}.csv`,
        [
          [
            "ID Transaction", "Date", "Service", "Client", "Fournisseur / Chauffeur", "Détails", "Montant Brut (FCFA)", "Part Fournisseur (FCFA)",
            "Barème", "Commission Totale (FCFA)", "Part OTELIX (FCFA)", "Frais transaction & reversement (FCFA)", "Statut",
          ],
          ...filtrees.map((c) => [
            c.id, new Date(c.date).toLocaleString("fr-FR"), c.serviceLabel, c.clientNom, c.fournisseurNom, c.details, c.montantBrut, c.partFournisseur,
            c.tauxCommission, c.commissionOtelix, c.commissionOtelixPart ?? c.commissionOtelix, c.fraisTransactionPart ?? 0, c.statut,
          ]),
        ],
        ",",
      );
    } catch {
      alerte("Export impossible");
    }
  };

  const confirmerReversement = async (c: Commission) => {
    setEnvoi(true);
    try {
      await marquerReversementEffectueSA(c.id);
      setDetail({ ...c, statutReversement: "effectue" });
      qc.invalidateQueries({ queryKey: ["superadmin", "commissions-plateforme"] });
    } catch (e) {
      alerte("Erreur", e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <EcranSuperadmin titre="Commissions" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={visibles}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        refreshing={q.isRefetching}
        onRefresh={() => { q.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Text style={styles.surtitre}>{T("Monétisation & Revenus Plateforme")} · {T("5 % Mobile Money · 3 % + 2 000 F virement")}</Text>
            <Text style={styles.h1}>{T("Registre des")} <Text style={{ color: colors.otelixRed }}>{T("Commissions OTELIX")}</Text></Text>
            <Text style={stylesPro.petit}>
              <Tr>{"Suivi en temps réel de toutes les commissions perçues par OTELIX sur les courses de taxis, chauffeurs privés, réservations et services. Réservations : 5 % en Mobile Money (frais de transaction et reversement inclus), 3 % + 2 000 FCFA en virement bancaire."}</Tr>
            </Text>
            <Button label={T("Exporter CSV")} icon="file-download" variant="secondary" onPress={exporter} disabled={!filtrees.length} />
            <View style={styles.principal}>
              <Text style={styles.principalLibelle}><Tr>{"Commissions OTELIX"}</Tr></Text>
              <Text style={styles.principalValeur} numberOfLines={1} adjustsFontSizeToFit>{(stats?.totalCommissionsAllTime ?? 0).toLocaleString("fr-FR")} FCFA</Text>
              <Text style={stylesPro.petit}>
                {T("Part OTELIX")} : {f(stats?.totalCommissionsOtelixTaux)} · {T("Frais transaction & reversement")} : {f(stats?.totalFraisTransaction)}
              </Text>
              <Text style={[stylesPro.petit, { color: colors.success }]}>+{(stats?.commissionsCeMois ?? 0).toLocaleString("fr-FR")} FCFA {T("ce mois-ci")}</Text>
            </View>
            <View style={styles.kpis}>
              <Kpi libelle="Volume Brut Encaissé" valeur={f(stats?.totalVolumeAffaires)} detail={`${stats?.totalTransactions ?? 0} ${T("transactions enregistrées")}`} />
              <Kpi libelle="Part Partenaires" valeur={f(stats?.totalPartFournisseurs)} couleur={colors.success} detail={T("Revenus nets pour les prestataires")} />
            </View>
            <View style={styles.kpis}>
              <Kpi libelle="Commissions Taxis (5%)" valeur={f(stats?.commissionsTaxi)} detail={T("Courses VIP & transferts")} />
              <Kpi libelle="Conciergerie (5%)" valeur={f(stats?.commissionsConciergerie)} detail={T("Room service & services")} />
            </View>
            <Field label={T("Rechercher par client, chauffeur, ID ou trajet...")} value={recherche} onChangeText={(t) => { setRecherche(t); setLimite(PAS); }} autoCapitalize="none" />
            <Puces
              valeur={service}
              onChange={(v) => { setService(v); setLimite(PAS); }}
              options={[
                { cle: "tous" as const, libelle: "Tous les services" },
                { cle: "taxi" as const, libelle: "🚖 Chauffeur / Taxi VIP" },
                { cle: "reservation" as const, libelle: "🏨 Réservations Chambres" },
                { cle: "conciergerie" as const, libelle: "🛎️ Conciergerie & Room Service" },
              ]}
            />
            <Puces
              valeur={statut}
              onChange={(v) => { setStatut(v); setLimite(PAS); }}
              options={[
                { cle: "tous" as const, libelle: "Tous les statuts" },
                { cle: "confirme" as const, libelle: "Confirmé" },
                { cle: "en_route" as const, libelle: "En route" },
                { cle: "termine" as const, libelle: "Terminé" },
                { cle: "en_attente" as const, libelle: "En attente" },
                { cle: "annule" as const, libelle: "Annulé" },
              ]}
            />
            <Text style={stylesPro.section}>{T("Historique des Prélèvements")} ({filtrees.length})</Text>
          </View>
        }
        ListEmptyComponent={
          <View style={{ alignItems: "center", gap: 4, paddingVertical: 20 }}>
            <Text style={stylesPro.titre}><Tr>{"Aucune commission trouvée"}</Tr></Text>
            <Text style={stylesPro.petit}><Tr>{"Aucune transaction ne correspond à vos critères de recherche."}</Tr></Text>
          </View>
        }
        ListFooterComponent={
          filtrees.length > PAS ? (
            <Pressable onPress={() => setLimite((l) => (l >= filtrees.length ? PAS : l + PAS))} style={styles.plus}>
              <Text style={styles.plusTexte}>
                {limite >= filtrees.length ? T("Afficher moins") : `${T("Voir plus de transactions")} (+${Math.min(PAS, filtrees.length - limite)})`}
              </Text>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item: c }) => {
          const s = STATUTS[c.statut] ?? STATUTS.confirme;
          return (
            <Pressable accessibilityRole="button" onPress={() => setDetail(c)} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
              <View style={stylesPro.ligne}>
                <Text style={styles.service}>{Tauto(c.serviceLabel)}</Text>
                <Pastille libelle={s.libelle} couleur={s.couleur} />
              </View>
              <Text style={stylesPro.titre}>{c.clientNom}</Text>
              {c.clientTel ? <Text style={stylesPro.petit}>{c.clientTel}</Text> : null}
              <Text style={stylesPro.petit} numberOfLines={1}>{c.fournisseurNom} · {c.details}</Text>
              <View style={stylesPro.ligne}>
                <Text style={stylesPro.petit}>{dateHeure(c.date)} · #{c.sourceId.slice(0, 8).toUpperCase()}</Text>
                <Text style={styles.commission}>+{f(c.commissionOtelix)}</Text>
              </View>
              <Text style={stylesPro.petit}>
                {f(c.montantBrut)} · {T("Part Partenaire")} {f(c.partFournisseur)} · {c.tauxCommission}
              </Text>
            </Pressable>
          );
        }}
      />

      <Sheet
        visible={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={T("Décomposition de la Commission 5%")}
        subtitle={detail ? `${Tauto(detail.serviceLabel)} · Transaction #${detail.sourceId}` : undefined}
      >
        {detail ? (
          <View style={{ gap: 10 }}>
            <Ligne libelle={T("Montant Total Encaissé (Client)")} valeur={`${detail.montantBrut.toLocaleString("fr-FR")} FCFA`} />
            <Ligne libelle={`${T("Part Prestataire")} (${detail.fournisseurNom})`} valeur={`${detail.partFournisseur.toLocaleString("fr-FR")} FCFA`} couleur={colors.success} />
            <Ligne libelle={`${T("Commission Totale Prélevée")} (${detail.tauxCommission})`} valeur={`+${detail.commissionOtelix.toLocaleString("fr-FR")} FCFA`} couleur={OR} />
            <View style={styles.sousDetail}>
              <Ligne libelle={T("Part Plateforme OTELIX")} valeur={`+${(detail.commissionOtelixPart ?? detail.commissionOtelix).toLocaleString("fr-FR")} FCFA`} />
              <Ligne libelle={T("Frais de transaction & reversement")} valeur={`+${(detail.fraisTransactionPart ?? 0).toLocaleString("fr-FR")} FCFA`} />
            </View>
            <View style={styles.personnes}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={stylesPro.petit}><Tr>{"Client"}</Tr></Text>
                <Text style={stylesPro.titre}>{detail.clientNom}</Text>
                {detail.clientTel ? <Text style={stylesPro.petit}>{detail.clientTel}</Text> : null}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={stylesPro.petit}><Tr>{"Prestataire"}</Tr></Text>
                <Text style={stylesPro.titre}>{detail.fournisseurNom}</Text>
                <Text style={stylesPro.petit}>{detail.details}</Text>
              </View>
            </View>
            {detail.statutReversement ? (
              <View style={styles.reversement}>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.titre}><Tr>{"Reversement hôtel par OTELIX"}</Tr></Text>
                  <Pastille
                    libelle={detail.statutReversement === "effectue" ? "Reversement effectué" : "À reverser par OTELIX"}
                    couleur={detail.statutReversement === "effectue" ? colors.success : "#F59E0B"}
                  />
                </View>
                <Ligne libelle={T("Net reversé à l'hôtel")} valeur={`${detail.partFournisseur.toLocaleString("fr-FR")} FCFA`} />
                <Ligne
                  libelle={T("Canal de reversement")}
                  valeur={
                    detail.fournisseurModeVersement === "mobile_money"
                      ? `Mobile Money (${(detail.fournisseurOperateur || "Wave / Orange").toUpperCase()})`
                      : `${T("Virement bancaire")} (${detail.fournisseurBanque || "CIV"})`
                  }
                />
                {detail.fournisseurTel ? <Ligne libelle={T("Numéro Mobile Money")} valeur={detail.fournisseurTel} /> : null}
                {detail.fournisseurRib ? <Ligne libelle={T("Numéro de Compte / RIB")} valeur={detail.fournisseurRib} /> : null}
                {detail.statutReversement !== "effectue" ? (
                  <Button
                    label={envoi ? T("Enregistrement...") : T("Confirmer que le reversement a été envoyé")}
                    icon="check-circle"
                    loading={envoi}
                    onPress={() => confirmerReversement(detail)}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </EcranSuperadmin>
  );
}

function Kpi({ libelle, valeur, detail, couleur }: { libelle: string; valeur: string; detail?: string; couleur?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={stylesPro.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      {detail ? <Text style={stylesPro.petit} numberOfLines={1}>{detail}</Text> : null}
    </View>
  );
}

function Ligne({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={stylesPro.ligne}>
      <Text style={[stylesPro.detail, { flex: 1 }, couleur ? { color: couleur } : null]}>{libelle}</Text>
      <Text style={[styles.montant, couleur ? { color: couleur } : null]}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  surtitre: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 10, letterSpacing: 0.8, textTransform: "uppercase" },
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  principal: { padding: 16, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(229,0,10,0.35)", gap: 4 },
  principalLibelle: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 11, letterSpacing: 1, textTransform: "uppercase" },
  principalValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 28 },
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 2 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 17 },
  service: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  commission: { color: OR, fontFamily: fonts.interBold, fontSize: 15 },
  montant: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13, flexShrink: 1, textAlign: "right" },
  sousDetail: { gap: 6, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: "rgba(235,165,37,0.4)" },
  personnes: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 14, backgroundColor: colors.card },
  reversement: { gap: 8, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.white10 },
  plus: { alignItems: "center", paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.white15 },
  plusTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
});
