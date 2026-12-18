import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { useBonus, usePointRouge } from "@/hooks/queries";
import { useNouveauxCadeaux } from "@/hooks/useNouveauxCadeaux";
import { api, ApiError } from "@/lib/api";
import { fcfa, nombre } from "@/lib/format";
import { MIN_POINTS, pointsAvantConversion, pointsEnFcfa } from "@/lib/points";
import type { BonusTransaction } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";

/** Libellé lisible : retire les balises internes ([SCRATCH_DOT]…) et le « : +N pts ». */
function libelle(t: BonusTransaction): string {
  const propre = (t.label || "")
    .replace(/\[[A-Z_0-9-]+\]/g, "")
    .replace(/:\s*\+\d+\s*pts/gi, "")
    .trim();
  return propre || "Opération points OTELIX";
}

/**
 * Cadeaux & points — port de web/app/client/cadeaux : solde réel
 * (profiles.bonus_points), grattage du « point rouge » (un par réservation
 * confirmée, tirage côté serveur) et historique des gains.
 */
export default function CadeauxScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const bonus = useBonus();
  const dot = usePointRouge();
  const [gain, setGain] = useState<number | null>(null);
  const { marquerVus } = useNouveauxCadeaux();

  // Écran ouvert : les cadeaux actuels ne sont plus « nouveaux » (badge Profil).
  const dernierGain = (bonus.data?.transactions ?? []).reduce<string | null>((max, t) => (t.createdAt && (!max || t.createdAt > max) ? t.createdAt : max), null);
  useFocusEffect(
    useCallback(() => {
      if (session) marquerVus(dernierGain).catch(() => {});
    }, [session, dernierGain, marquerVus]),
  );

  const gratter = useMutation({
    mutationFn: () => api<{ pointsWon: number; newTotalPoints: number | null; available: number }>("/api/client/bonus/dot", { method: "POST" }),
    onSuccess: (r) => {
      setGain(r.pointsWon);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["client"] });
    },
    onError: (e) => alerte("Grattage impossible", e instanceof ApiError ? e.message : "Réessayez dans un instant."),
  });

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Cadeaux" />
        <Message icon="redeem" title="Vos cadeaux" text="Connectez-vous pour voir vos points et vos cadeaux." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }
  if (bonus.isLoading) return <Loading />;

  const points = bonus.data?.currentPoints ?? 0;
  const utilisable = pointsEnFcfa(points);
  const manque = pointsAvantConversion(points);
  const grattages = dot.data?.available ?? 0;
  // Gains présentés comme cadeaux : positifs et liés à une réservation confirmée.
  const historique = (bonus.data?.transactions ?? []).filter((t) => t.cadeauValide !== false && Number(t.points) !== 0);

  return (
    <View style={styles.page}>
      <ScreenHeader title="Cadeaux" />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl
            refreshing={bonus.isRefetching || dot.isRefetching}
            onRefresh={() => { bonus.refetch(); dot.refetch(); }}
            tintColor={colors.white}
          />
        }
      >
        <LinearGradient colors={["#FF3B3B", colors.otelixRed, colors.otelixRedDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.solde}>
          <Text style={styles.soldeLabel}><Tr>{"Solde points OTELIX"}</Tr></Text>
          <Text style={styles.soldePoints}>{nombre(points)} pts</Text>
          <Text style={styles.soldeFcfa}>{fcfa(utilisable)} utilisables</Text>
          <Text style={styles.soldeNote}>
            {manque > 0
              ? `Convertible dès ${MIN_POINTS} points : encore ${nombre(manque)} pts.`
              : "1 000 points = 500 FCFA, déductibles de vos réservations."}
          </Text>
        </LinearGradient>

        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={styles.dot} />
            <Text style={styles.cardTitle}><Tr>{"Point rouge OTELIX"}</Tr></Text>
          </View>
          <Text style={styles.muted}>Chaque réservation confirmée vous donne un grattage : de 0 à 10 points, crédités aussitôt.</Text>
          {gain !== null ? (
            <View style={styles.gain}>
              <Text style={styles.gainValue}>{gain > 0 ? `+${gain} pts` : "0 pt"}</Text>
              <Text style={styles.muted}>{gain > 0 ? "Points ajoutés à votre solde." : "Pas de chance cette fois."}</Text>
            </View>
          ) : null}
          {grattages > 0 ? (
            <Button
              label={`Gratter (${grattages} disponible${grattages > 1 ? "s" : ""})`}
              icon="auto-awesome"
              onPress={() => { setGain(null); gratter.mutate(); }}
              loading={gratter.isPending}
            />
          ) : (
            <View style={{ gap: 10 }}>
              <Text style={styles.muted}><Tr>{"Aucun grattage disponible pour le moment."}</Tr></Text>
              <Button label="Réserver un séjour" variant="secondary" icon="arrow-forward" onPress={() => router.push("/hotels")} />
            </View>
          )}
        </View>

        <Text style={styles.section}><Tr>{"Historique"}</Tr></Text>
        {historique.length === 0 ? (
          <Text style={styles.muted}><Tr>{"Vos gains de points apparaîtront ici."}</Tr></Text>
        ) : (
          historique.map((t) => (
            <View key={t.id} style={styles.ligne}>
              <View style={[styles.ligneIcon, t.points < 0 && { backgroundColor: colors.white10 }]}>
                <Icon name={t.points < 0 ? "remove" : "redeem"} size={18} color={t.points < 0 ? colors.white70 : colors.white} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.ligneLabel} numberOfLines={2}>{libelle(t)}</Text>
                <Text style={styles.ligneDate}>{t.date}</Text>
              </View>
              <Text style={[styles.lignePts, t.points < 0 && { color: colors.white70 }]}>
                {t.points > 0 ? "+" : ""}{nombre(t.points)} pts
              </Text>
            </View>
          ))
        )}

        <Pressable onPress={() => router.push("/depenses")} style={styles.lien}>
          <Icon name="insights" size={18} color={colors.white70} />
          <Text style={styles.lienText}><Tr>{"Voir mes statistiques de voyage"}</Tr></Text>
          <Icon name="chevron-right" size={18} color={colors.white50} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  solde: { borderRadius: 20, padding: 20, gap: 4 },
  soldeLabel: { color: colors.white85, fontFamily: fonts.interSemiBold, fontSize: 13 },
  soldePoints: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 34 },
  soldeFcfa: { color: colors.white, fontFamily: fonts.interBold, fontSize: 15 },
  soldeNote: { color: colors.white85, fontFamily: fonts.inter, fontSize: 12, marginTop: 6 },
  card: { borderRadius: 18, padding: 16, gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.otelixRed },
  cardTitle: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  muted: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  gain: { alignItems: "center", paddingVertical: 10, gap: 4, borderRadius: 14, backgroundColor: "rgba(229,0,10,0.12)" },
  gainValue: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 28 },
  section: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18, marginTop: 4 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  ligneIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center" },
  ligneLabel: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  ligneDate: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11, marginTop: 2 },
  lignePts: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  lien: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.white10 },
  lienText: { flex: 1, color: colors.white85, fontFamily: fonts.interMedium, fontSize: 14 },
});
