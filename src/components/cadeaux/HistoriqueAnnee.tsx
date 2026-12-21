import { LinearGradient } from "expo-linear-gradient";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { formatFcfa, pointsValeurFcfa } from "@/lib/points";
import type { BonusTransaction } from "@/lib/types";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { ENCRE, ROUGE, ROUGE_DEGRADE, libellePropre } from "./commun";

/**
 * Cadeaux reçus sur une année — port de
 * web/components/gamification/GiftsYearHistory.tsx (version « embedded »,
 * dans la carte de solde). Le choix de l'année remplace la liste déroulante.
 */
export function HistoriqueAnnee({ transactions, masquer }: { transactions: BonusTransaction[]; masquer: boolean }) {
  const { Tauto } = useT();

  const cadeaux = useMemo(
    () =>
      transactions
        .filter((t) => Number(t.points) > 0 && t.createdAt)
        .map((t) => ({ ...t, jour: new Date(t.createdAt), points: Number(t.points) }))
        .sort((a, b) => b.jour.getTime() - a.jour.getTime()),
    [transactions],
  );

  // Années où un cadeau a été reçu, plus l'année en cours.
  const annees = useMemo(() => {
    const set = new Set<number>(cadeaux.map((c) => c.jour.getFullYear()));
    set.add(new Date().getFullYear());
    return Array.from(set).sort((a, b) => b - a);
  }, [cadeaux]);

  const [annee, setAnnee] = useState(() => new Date().getFullYear());
  const [tout, setTout] = useState(false);
  const choisir = (a: number) => {
    setAnnee(a);
    setTout(false);
  };

  const ceuxDeLAnnee = cadeaux.filter((c) => c.jour.getFullYear() === annee);
  const points = ceuxDeLAnnee.reduce((s, c) => s + c.points, 0);
  const affiches = tout ? ceuxDeLAnnee : ceuxDeLAnnee.slice(0, 5);
  const m = (v: string) => (masquer ? "••••" : v);

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.tete}>
        <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.pastille}>
          <Icon name="calendar-month" size={18} />
        </LinearGradient>
        <Text style={styles.titre} numberOfLines={1}><Tr>{"Cadeaux reçus sur l'année"}</Tr></Text>
      </View>

      {annees.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {annees.map((a) => (
            <Pressable key={a} onPress={() => choisir(a)} style={[styles.annee, a === annee && styles.anneeActive]} accessibilityLabel={`${Tauto("Choisir l'année")} ${a}`}>
              <Text style={[styles.anneeTxt, a === annee && { color: colors.white }]}>{a}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.totaux}>
        <View style={styles.total}>
          <Text style={styles.totalLib}><Tr>{"Cadeaux"}</Tr></Text>
          <Text style={styles.totalVal}>{ceuxDeLAnnee.length}</Text>
        </View>
        <View style={styles.total}>
          <Text style={styles.totalLib}><Tr>{"Points"}</Tr></Text>
          <Text style={styles.totalVal}>{m(points.toLocaleString("fr-FR"))}</Text>
        </View>
        <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.total}>
          <Text style={[styles.totalLib, { color: "rgba(255,255,255,0.8)" }]}><Tr>{"Valeur"}</Tr></Text>
          <Text style={[styles.totalVal, { color: colors.white }]} adjustsFontSizeToFit numberOfLines={1}>
            {m(formatFcfa(pointsValeurFcfa(points)))} <Text style={{ fontSize: 10 }}>FCFA</Text>
          </Text>
        </LinearGradient>
      </View>

      {ceuxDeLAnnee.length === 0 ? (
        <Text style={styles.vide}>{Tauto("Aucun cadeau reçu en")} {annee}.</Text>
      ) : (
        <View>
          {affiches.map((c, i) => (
            <View key={c.id || i} style={[styles.ligne, i > 0 && styles.separateur]}>
              <View style={styles.ligneIcone}><Icon name="redeem" size={16} color={ROUGE} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.ligneLib} numberOfLines={1}>{libellePropre(c.label)}</Text>
                <Text style={styles.ligneDate}>{c.jour.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.lignePts}>+{m(c.points.toLocaleString("fr-FR"))} pts</Text>
                <Text style={styles.ligneDate}>{m(formatFcfa(pointsValeurFcfa(c.points)))} FCFA</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {ceuxDeLAnnee.length > 5 ? (
        <Pressable onPress={() => setTout((v) => !v)} style={styles.voir}>
          <Icon name={tout ? "expand-less" : "expand-more"} size={18} color={ENCRE} />
          <Text style={styles.voirTxt}>{tout ? Tauto("Voir moins") : `${Tauto("Voir tout")} (${ceuxDeLAnnee.length})`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tete: { flexDirection: "row", alignItems: "center", gap: 8 },
  pastille: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  titre: { flex: 1, color: ENCRE, fontFamily: fonts.syneBold, fontSize: 14 },
  annee: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.04)", borderWidth: 1, borderColor: "rgba(0,0,0,0.1)" },
  anneeActive: { backgroundColor: ENCRE, borderColor: ENCRE },
  anneeTxt: { color: ENCRE, fontFamily: fonts.interBold, fontSize: 13 },
  totaux: { flexDirection: "row", gap: 8 },
  total: { flex: 1, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.04)", padding: 10, alignItems: "center" },
  totalLib: { color: "rgba(0,0,0,0.5)", fontFamily: fonts.interSemiBold, fontSize: 9, textTransform: "uppercase", letterSpacing: 0.8 },
  totalVal: { color: ENCRE, fontFamily: fonts.interBold, fontSize: 17, marginTop: 2 },
  vide: { color: "rgba(0,0,0,0.5)", fontFamily: fonts.inter, fontSize: 12, textAlign: "center", paddingVertical: 10 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  separateur: { borderTopWidth: 1, borderTopColor: "rgba(0,0,0,0.06)" },
  ligneIcone: { width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(229,0,10,0.1)", alignItems: "center", justifyContent: "center" },
  ligneLib: { color: ENCRE, fontFamily: fonts.interSemiBold, fontSize: 13 },
  ligneDate: { color: "rgba(0,0,0,0.45)", fontFamily: fonts.inter, fontSize: 10, marginTop: 1 },
  lignePts: { color: ROUGE, fontFamily: fonts.interBold, fontSize: 13 },
  voir: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 8, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.04)" },
  voirTxt: { color: ENCRE, fontFamily: fonts.interBold, fontSize: 12 },
});
