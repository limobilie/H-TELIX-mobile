import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Message } from "@/components/ui/States";
import { useStatsVoyage } from "@/hooks/queries";
import { capitaliser, nombre } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

type Periode = "week" | "month" | "year";

const PERIODES: { id: Periode; label: string; detail: string }[] = [
  { id: "week", label: "Semaine", detail: "Sur les 7 derniers jours" },
  { id: "month", label: "Mois", detail: "Sur les 30 derniers jours" },
  { id: "year", label: "Année", detail: "Sur les 12 derniers mois" },
];

/**
 * Statistiques de voyage — port de web/app/client/depenses : dépenses
 * réelles, nuits et séjours terminés, villes visitées (GET /api/client/analytics).
 */
export default function DepensesScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [periode, setPeriode] = useState<Periode>("year");
  const stats = useStatsVoyage(periode);

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Statistiques" />
        <Message icon="insights" title="Statistiques de voyage" text="Connectez-vous pour voir vos dépenses et vos séjours." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }

  const d = stats.data;
  const villes = d?.villesVisitees ?? [];
  const nuits = d?.nuitsPassees ?? 0;
  const sejours = d?.sejoursTermines ?? 0;
  const detail = PERIODES.find((p) => p.id === periode)!.detail;

  return (
    <View style={styles.page}>
      <ScreenHeader title="Statistiques" />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={stats.isRefetching} onRefresh={() => { stats.refetch(); }} tintColor={colors.white} />}
      >
        <Text style={styles.sub}><Tr>{"Activité réelle et consommation de vos séjours"}</Tr></Text>

        <View style={styles.periodes}>
          {PERIODES.map((p) => {
            const actif = p.id === periode;
            return (
              <Pressable
                key={p.id}
                onPress={() => setPeriode(p.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: actif }}
                style={[styles.periode, actif && styles.periodeOn]}
              >
                <Text style={[styles.periodeText, actif && { color: colors.white }]}>{p.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {stats.isLoading ? (
          <ActivityIndicator color={colors.white} style={{ marginTop: 24 }} />
        ) : stats.isError ? (
          <Message icon="error-outline" title="Statistiques indisponibles" actionLabel="Réessayer" onAction={() => stats.refetch()} />
        ) : (
          <>
            <Tuile icon="payments" teinte="#10B981" titre="Dépenses réelles" valeur={nombre(d?.totalDepenses ?? 0)} unite="FCFA" detail={detail} />
            <Tuile
              icon="bedtime"
              teinte="#3B82F6"
              titre="Nuits & séjours"
              valeur={nombre(nuits)}
              unite={nuits <= 1 ? "nuit" : "nuits"}
              detail={`${sejours} ${sejours <= 1 ? "séjour complété" : "séjours complétés"}`}
            />
            <Tuile
              icon="location-on"
              teinte="#F43F5E"
              titre="Villes & escales"
              valeur={nombre(villes.length)}
              unite={villes.length <= 1 ? "ville" : "villes"}
              detail={villes.map((v) => capitaliser(v.ville)).join(", ") || "—"}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Tuile({ icon, teinte, titre, valeur, unite, detail }: { icon: IconName; teinte: string; titre: string; valeur: string; unite: string; detail: string }) {
  return (
    <View style={styles.tuile}>
      <View style={styles.tuileHead}>
        <Text style={styles.tuileTitre}><Tr>{titre}</Tr></Text>
        <View style={[styles.tuileIcon, { backgroundColor: `${teinte}26` }]}>
          <Icon name={icon} size={18} color={teinte} />
        </View>
      </View>
      <Text style={styles.valeur}>
        {valeur} <Text style={styles.unite}>{unite}</Text>
      </Text>
      <Text style={styles.detail} numberOfLines={2}><Tr>{detail}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  sub: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  periodes: { flexDirection: "row", padding: 4, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  periode: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 9 },
  periodeOn: { backgroundColor: colors.otelixRed },
  periodeText: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 13 },
  tuile: { borderRadius: 18, padding: 16, gap: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  tuileHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  tuileTitre: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  tuileIcon: { width: 32, height: 32, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  valeur: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 28 },
  unite: { color: colors.white50, fontFamily: fonts.interSemiBold, fontSize: 14 },
  detail: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
});
