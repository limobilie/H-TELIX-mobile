import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Écran porteur d'un gestionnaire partagé (superadmin, responsable
 * commercial…) : gère chargement, erreur et accès propres à l'espace.
 */
export type EnveloppeGestion = (p: {
  titre: string;
  chargement: boolean;
  erreur: unknown;
  onReessayer: () => void;
  children: ReactNode;
}) => ReactNode;

// Fonds des cartes de statistiques (STAT_* de web/lib/ui/statCardGradients).
export const FONDS_STATS = { noir: "#1a1d26", rouge: "#a3000a", emeraude: "#0b7a57", bleu: "#2c55ad" } as const;

export type StatGestion = { libelle: string; valeur: number | string; icone: IconName; fond: string; sous?: string };

export function StatsDefilantes({ stats }: { stats: StatGestion[] }) {
  const { T } = useT();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {stats.map((s) => (
        <View key={s.libelle} style={[stylesGestion.stat, { backgroundColor: s.fond }]}>
          <View style={stylesGestion.entre}>
            <View style={stylesGestion.rondStat}><Icon name={s.icone} size={16} color={colors.white} /></View>
            <Text style={stylesGestion.statLibelle} numberOfLines={1}>{T(s.libelle)}</Text>
          </View>
          <Text style={stylesGestion.statValeur} numberOfLines={1} adjustsFontSizeToFit>{s.valeur}</Text>
          {s.sous ? <Text style={stylesGestion.statLibelle} numberOfLines={2}>{T(s.sous)}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}

export function BoutonIcone({
  icone, onPress, couleur = colors.white, bordure = colors.white15, occupe = false, libelle,
}: { icone: IconName; onPress: () => void; couleur?: string; bordure?: string; occupe?: boolean; libelle: string }) {
  const { T } = useT();
  return (
    <Pressable onPress={onPress} disabled={occupe} accessibilityRole="button" accessibilityLabel={T(libelle)} style={[stylesGestion.bouton, { borderColor: bordure }]}>
      {occupe ? <ActivityIndicator size="small" color={couleur} /> : <Icon name={icone} size={17} color={couleur} />}
    </Pressable>
  );
}

export const stylesGestion = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  petit: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  rang: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  stat: { width: 150, gap: 6, padding: 14, borderRadius: 16 },
  rondStat: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  statValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26 },
  statLibelle: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11, flexShrink: 1 },
  carte: { gap: 10, padding: 12, borderRadius: 16, borderWidth: 2, backgroundColor: "rgba(16,18,26,0.85)" },
  pastille: { alignSelf: "flex-start", fontFamily: fonts.interSemiBold, fontSize: 10, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  puce: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.white08 },
  puceTexte: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  puceValeur: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 11 },
  actions: { flexDirection: "row", gap: 8 },
  bouton: { width: 38, height: 34, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  apercu: { width: "100%", height: 130, borderRadius: 12, backgroundColor: colors.white08 },
});
