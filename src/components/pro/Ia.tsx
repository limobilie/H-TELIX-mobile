import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { colors, fonts } from "@/theme";

/** Éléments communs des écrans « IA & Analytics » (web/app/ia). */

export const OR = colors.hospitalityGold;
export const VERT = "#10B981";
export const BLEU = "#60A5FA";

/** « suite_junior » → « Suite junior ». */
export function libelleType(type: string): string {
  const t = type.replace(/_/g, " ").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "Standard";
}

/** Chiffre clé : icône, valeur, libellé (traduit). */
export function CarteChiffre({ icone, couleur, valeur, libelle, detail }: { icone: IconName; couleur: string; valeur: string; libelle: string; detail?: string }) {
  return (
    <View style={styles.carte}>
      <Icon name={icone} size={20} color={couleur} />
      <Text style={[styles.valeur, { color: couleur }]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={styles.libelle}><Tr>{libelle}</Tr></Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    </View>
  );
}

export function GrilleChiffres({ children }: { children: React.ReactNode }) {
  return <View style={styles.grille}>{children}</View>;
}

/** Histogramme simple : une barre par valeur, hauteur relative au maximum. */
export function Barres({ titre, points, couleur, max }: { titre: string; points: { libelle: string; valeur: number; texte: string }[]; couleur: string; max?: number }) {
  const plafond = Math.max(max ?? 0, ...points.map((p) => p.valeur), 1);
  return (
    <View style={styles.bloc}>
      <Text style={styles.titreBloc}><Tr>{titre}</Tr></Text>
      <View style={styles.barres}>
        {points.map((p) => (
          <View key={p.libelle} style={styles.colonne}>
            <Text style={styles.texteBarre} numberOfLines={1}>{p.texte}</Text>
            <View style={styles.piste}>
              <View style={[styles.barre, { height: `${Math.max(2, Math.round((p.valeur / plafond) * 100))}%`, backgroundColor: couleur }]} />
            </View>
            <Text style={styles.texteBarre}>{p.libelle}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Réglage par paliers (le web utilise des curseurs). */
export function Reglage({ libelle, valeur, onMoins, onPlus }: { libelle: string; valeur: string; onMoins: () => void; onPlus: () => void }) {
  return (
    <View style={styles.reglage}>
      <Text style={[styles.libelle, { flex: 1 }]}><Tr>{libelle}</Tr></Text>
      <Pressable onPress={onMoins} style={styles.pas} accessibilityRole="button" accessibilityLabel={`${libelle} -`} hitSlop={6}>
        <Icon name="remove" size={18} color={colors.white} />
      </Pressable>
      <Text style={styles.valeurReglage}>{valeur}</Text>
      <Pressable onPress={onPlus} style={styles.pas} accessibilityRole="button" accessibilityLabel={`${libelle} +`} hitSlop={6}>
        <Icon name="add" size={18} color={colors.white} />
      </Pressable>
    </View>
  );
}

export const stylesIa = StyleSheet.create({
  bloc: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.white10 },
  titreBloc: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11, lineHeight: 16 },
});

const styles = StyleSheet.create({
  ...stylesIa,
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  carte: { width: "48%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 4, borderWidth: 1, borderColor: colors.white10 },
  valeur: { fontFamily: fonts.syneBold, fontSize: 20, marginTop: 4 },
  libelle: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  detail: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  barres: { flexDirection: "row", alignItems: "flex-end", gap: 6, height: 170 },
  colonne: { flex: 1, alignItems: "center", gap: 4, height: "100%" },
  piste: { flex: 1, width: "100%", justifyContent: "flex-end" },
  barre: { width: "100%", borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  texteBarre: { color: colors.white50, fontFamily: fonts.inter, fontSize: 10 },
  reglage: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  pas: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.white08, borderWidth: 1, borderColor: colors.white10 },
  valeurReglage: { minWidth: 96, textAlign: "center", color: OR, fontFamily: fonts.interBold, fontSize: 14 },
});
