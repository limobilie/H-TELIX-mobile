import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { STATUTS_SUPPORT, useTicketsSupportStaff } from "@/hooks/commercial";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** Support — Hôtels & Commerciaux : portage de web/app/superadmin/support. */
export default function SuperadminSupport() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useTicketsSupportStaff();
  const [statut, setStatut] = useState("ouvert");
  const [type, setType] = useState("Tous");
  const tickets = useMemo(() => q.data ?? [], [q.data]);
  const filtres = tickets.filter((t) => (statut === "Tous" || t.statut === statut) && (type === "Tous" || t.auteur_type === type));

  return (
    <EcranSuperadmin titre="Support" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <View>
          <Text style={styles.h1}><Tr>{"Support — Hôtels & Commerciaux"}</Tr></Text>
          <Text style={styles.sous}><Tr>{"Tickets ouverts par les hôtels et commerciaux, à traiter."}</Tr></Text>
        </View>
        <View style={styles.kpis}>
          <Kpi libelle="Non lus" valeur={tickets.filter((t) => t.nonLu).length} fond="#8a0006" />
          <Kpi libelle="Ouverts" valeur={tickets.filter((t) => t.statut === "ouvert").length} fond="#23468f" />
          <Kpi libelle="En cours" valeur={tickets.filter((t) => t.statut === "en_cours").length} fond="#8a5a00" />
          <Kpi libelle="Total" valeur={tickets.length} fond="#12141D" />
        </View>
        <Puces
          valeur={statut}
          onChange={setStatut}
          options={[
            { cle: "Tous", libelle: "Tous" },
            ...(["ouvert", "en_cours", "resolu", "ferme"] as const).map((s) => ({
              cle: s,
              libelle: STATUTS_SUPPORT[s].libelle,
              nombre: tickets.filter((t) => t.statut === s).length,
            })),
          ]}
        />
        <Puces
          valeur={type}
          onChange={setType}
          options={[
            { cle: "Tous", libelle: "Tous" },
            { cle: "hotel", libelle: "Hôtel" },
            { cle: "commercial", libelle: "Commercial" },
          ]}
        />
        <Text style={styles.compteur}>{filtres.length} {T("ticket(s)")}</Text>
        {filtres.length === 0 ? (
          <View style={styles.vide}>
            <Icon name="support-agent" size={40} color={colors.white20} />
            <Text style={styles.sous}><Tr>{"Aucun ticket ne correspond aux filtres."}</Tr></Text>
          </View>
        ) : (
          filtres.map((t) => {
            const m = STATUTS_SUPPORT[t.statut] ?? STATUTS_SUPPORT.ouvert;
            return (
              <Pressable key={t.id} onPress={() => router.push(`/pro/superadmin/ticket/${t.id}` as never)} style={styles.carte}>
                <View style={styles.entre}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                    {t.nonLu ? <View style={styles.point} accessibilityLabel={T("Non lu")} /> : null}
                    <Text style={[styles.sujet, !t.nonLu && { color: colors.white70 }]} numberOfLines={1}>{t.sujet}</Text>
                  </View>
                  <View style={[styles.pastille, { backgroundColor: `${m.couleur}22` }]}>
                    <Text style={[styles.pastilleTexte, { color: m.couleur }]}>{T(m.libelle)}</Text>
                  </View>
                </View>
                <Text style={styles.sous} numberOfLines={1}>
                  {t.auteurNom ?? "—"} · {t.auteur_type === "hotel" ? T("Hôtel") : T("Commercial")}
                </Text>
                {t.dernierMessage ? <Text style={styles.petit} numberOfLines={1}>{t.dernierMessage}</Text> : null}
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </EcranSuperadmin>
  );
}

function Kpi({ libelle, valeur, fond }: { libelle: string; valeur: number; fond: string }) {
  return (
    <View style={[styles.kpi, { backgroundColor: fond }]}>
      <Text style={styles.kpiValeur}>{valeur}</Text>
      <Text style={styles.kpiLibelle}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { flexGrow: 1, flexBasis: "45%", padding: 14, borderRadius: 18, gap: 4 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 28 },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  compteur: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 12 },
  vide: { alignItems: "center", gap: 8, padding: 32, borderRadius: 18, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  carte: { gap: 4, padding: 14, borderRadius: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  point: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.otelixRed },
  sujet: { flexShrink: 1, color: colors.white, fontFamily: fonts.interBold, fontSize: 14 },
  pastille: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 11 },
});
