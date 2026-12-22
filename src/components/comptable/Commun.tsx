import { router } from "expo-router";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useTempsReelFinance } from "@/hooks/comptable";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Écran de l'espace comptable. Mêmes états que le superadmin (chargement,
 * erreur, accès refusé) ; la double authentification n'apparaît que pour un
 * superadmin qui consulte ces écrans (le serveur ne l'exige pas du comptable).
 * Les données se rechargent en temps réel (Supabase Realtime), comme sur le web.
 */
export function EcranComptable(p: ComponentProps<typeof EcranSuperadmin>) {
  useTempsReelFinance();
  return <EcranSuperadmin {...p} />;
}

/** Fiche financière d'un hôtel (web/app/comptable/(protege)/hotels/[id]). */
export function ouvrirHotelComptable(id: string) {
  router.push(`/pro/comptable/hotel/${id}` as never);
}

export function RangKpi({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
      {children}
    </ScrollView>
  );
}

/** Carte chiffre clé (KpiCard du web) : fond coloré ou « verre sombre ». */
export function CarteKpi({
  libelle, valeur, sous, icone, fond, couleurValeur = colors.white, large = false,
}: { libelle: string; valeur: string; sous?: string; icone?: IconName; fond?: string; couleurValeur?: string; large?: boolean }) {
  const { T } = useT();
  return (
    <View style={[s.kpi, large && { width: "100%" }, fond ? { backgroundColor: fond, borderColor: "transparent" } : null]}>
      {icone ? (
        <View style={s.kpiEntete}>
          <View style={s.kpiRond}><Icon name={icone} size={16} color={colors.white} /></View>
          <Text style={s.kpiLibelle} numberOfLines={2}>{T(libelle)}</Text>
        </View>
      ) : (
        <Text style={s.kpiLibelle} numberOfLines={2}>{T(libelle)}</Text>
      )}
      <Text style={[s.kpiValeur, { color: couleurValeur }]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      {sous ? <Text style={s.kpiSous} numberOfLines={3}>{T(sous)}</Text> : null}
    </View>
  );
}

export function BarreRecherche({ valeur, onChange, placeholder }: { valeur: string; onChange: (v: string) => void; placeholder: string }) {
  const { T } = useT();
  return (
    <View style={s.recherche}>
      <Icon name="search" size={18} color={colors.white50} />
      <TextInput
        value={valeur}
        onChangeText={onChange}
        placeholder={T(placeholder)}
        placeholderTextColor={colors.white50}
        style={s.rechercheTexte}
        autoCorrect={false}
      />
    </View>
  );
}

/** Petit bouton à contour (exports, actions de ligne). */
export function BoutonAction({
  libelle, icone, onPress, occupe = false, desactive = false, couleur = colors.white70,
}: { libelle: string; icone?: IconName; onPress: () => void; occupe?: boolean; desactive?: boolean; couleur?: string }) {
  const { T } = useT();
  return (
    <Pressable
      onPress={onPress}
      disabled={occupe || desactive}
      accessibilityRole="button"
      style={({ pressed }) => [s.bouton, { borderColor: couleur === colors.white70 ? colors.white15 : couleur, opacity: desactive ? 0.4 : pressed || occupe ? 0.6 : 1 }]}
    >
      {occupe ? <ActivityIndicator size="small" color={couleur} /> : icone ? <Icon name={icone} size={15} color={couleur} /> : null}
      <Text style={[s.boutonTexte, { color: couleur }]} numberOfLines={1}>{T(libelle)}</Text>
    </Pressable>
  );
}

export function Vide({ texte }: { texte: string }) {
  return <Text style={s.vide}><Tr>{texte}</Tr></Text>;
}

export function EnteteCompta({ titre, sous }: { titre: string; sous?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.h1}><Tr>{titre}</Tr></Text>
      {sous ? <Text style={s.sous}><Tr>{sous}</Tr></Text> : null}
    </View>
  );
}

/** Pastille de statut pleine (fond teinté). */
export function PastilleCompta({ libelle, couleur }: { libelle: string; couleur: string }) {
  const { T } = useT();
  return (
    <View style={[s.pastille, { backgroundColor: `${couleur}22` }]}>
      <Text style={[s.pastilleTexte, { color: couleur }]} numberOfLines={1}>{T(libelle)}</Text>
    </View>
  );
}

export const stylesCompta = StyleSheet.create({
  carte: { gap: 8, padding: 14, borderRadius: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  rang: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  montant: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  ref: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  erreur: { color: colors.error, fontFamily: fonts.inter, fontSize: 12 },
  section: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
});

const s = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  kpi: { width: 170, gap: 6, padding: 14, borderRadius: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  kpiEntete: { flexDirection: "row", alignItems: "center", gap: 8 },
  kpiRond: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  kpiLibelle: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11, flexShrink: 1 },
  kpiValeur: { fontFamily: fonts.syneBold, fontSize: 20 },
  kpiSous: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  recherche: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.white08, borderWidth: 1, borderColor: colors.white10 },
  rechercheTexte: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 14, paddingVertical: 10 },
  bouton: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  boutonTexte: { fontFamily: fonts.interSemiBold, fontSize: 12 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", paddingVertical: 24 },
  pastille: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 10 },
});
