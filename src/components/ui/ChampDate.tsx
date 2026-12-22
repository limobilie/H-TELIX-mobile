import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/components/ui/Icon";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Sélecteur de date (équivalent de <input type="date"> du web) : un champ qui
 * déplie un calendrier sous lui. Valeur au format AAAA-MM-JJ (chaîne vide si
 * aucune date). Calendrier en JS pur, sans module natif, et sans fenêtre
 * modale : il fonctionne aussi à l'intérieur d'une feuille (Sheet).
 */

const JOURS = ["L", "M", "M", "J", "V", "S", "D"];
const pad = (n: number) => String(n).padStart(2, "0");
export const isoLocal = (a: number, m: number, j: number) => `${a}-${pad(m + 1)}-${pad(j)}`;
export function aujourdhuiIso(): string {
  const d = new Date();
  return isoLocal(d.getFullYear(), d.getMonth(), d.getDate());
}
const lire = (v: string): { a: number; m: number } | null => {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return r ? { a: Number(r[1]), m: Number(r[2]) - 1 } : null;
};

export function libelleDate(v: string): string {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!r) return "";
  return new Date(Number(r[1]), Number(r[2]) - 1, Number(r[3])).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
}

export function ChampDate({
  label, valeur, onChange, min, max, effacable = false, placeholder = "Choisir une date",
}: {
  label: string;
  valeur: string;
  onChange: (v: string) => void;
  /** Bornes incluses, AAAA-MM-JJ. */
  min?: string;
  max?: string;
  /** Affiche « Effacer » (date facultative). */
  effacable?: boolean;
  placeholder?: string;
}) {
  const { T, Tauto } = useT();
  const [ouvert, setOuvert] = useState(false);
  const depart = lire(valeur) ?? lire(min ?? "") ?? lire(aujourdhuiIso())!;
  const [vue, setVue] = useState(depart);

  const ouvrir = () => {
    if (!ouvert) setVue(lire(valeur) ?? depart);
    setOuvert((o) => !o);
  };
  const decaler = (n: number) => setVue((v) => {
    const d = new Date(v.a, v.m + n, 1);
    return { a: d.getFullYear(), m: d.getMonth() };
  });

  const premier = (new Date(vue.a, vue.m, 1).getDay() + 6) % 7; // lundi = 0
  const nbJours = new Date(vue.a, vue.m + 1, 0).getDate();
  const cases: (number | null)[] = [...Array(premier).fill(null), ...Array.from({ length: nbJours }, (_, i) => i + 1)];
  while (cases.length % 7) cases.push(null);
  const auj = aujourdhuiIso();
  const titreMois = new Date(vue.a, vue.m, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{Tauto(label)}</Text>
      <Pressable onPress={ouvrir} accessibilityRole="button" style={[styles.champ, ouvert && { borderColor: colors.otelixRed }]}>
        <Icon name="event" size={18} color={colors.white60} />
        <Text style={[styles.valeur, !valeur && { color: colors.white50 }]} numberOfLines={1}>
          {valeur ? libelleDate(valeur) : T(placeholder)}
        </Text>
        <Icon name={ouvert ? "expand-less" : "expand-more"} size={20} color={colors.white60} />
      </Pressable>
      {ouvert ? (
        <View style={styles.calendrier}>
          <View style={styles.entete}>
            <Pressable onPress={() => decaler(-12)} hitSlop={6} style={styles.fleche} accessibilityLabel={T("Année précédente")}>
              <Icon name="keyboard-double-arrow-left" size={18} color={colors.white} />
            </Pressable>
            <Pressable onPress={() => decaler(-1)} hitSlop={6} style={styles.fleche} accessibilityLabel={T("Mois précédent")}>
              <Icon name="chevron-left" size={20} color={colors.white} />
            </Pressable>
            <Text style={styles.mois}>{titreMois}</Text>
            <Pressable onPress={() => decaler(1)} hitSlop={6} style={styles.fleche} accessibilityLabel={T("Mois suivant")}>
              <Icon name="chevron-right" size={20} color={colors.white} />
            </Pressable>
            <Pressable onPress={() => decaler(12)} hitSlop={6} style={styles.fleche} accessibilityLabel={T("Année suivante")}>
              <Icon name="keyboard-double-arrow-right" size={18} color={colors.white} />
            </Pressable>
          </View>
          <View style={styles.grille}>
            {JOURS.map((j, i) => (
              <Text key={i} style={[styles.case, styles.jourSemaine]}>{j}</Text>
            ))}
            {cases.map((j, i) => {
              if (j === null) return <View key={i} style={styles.case} />;
              const iso = isoLocal(vue.a, vue.m, j);
              const hors = (min && iso < min) || (max && iso > max);
              const choisi = iso === valeur;
              return (
                <Pressable
                  key={i}
                  disabled={Boolean(hors)}
                  onPress={() => { onChange(iso); setOuvert(false); }}
                  style={[styles.case, styles.jour, choisi && styles.choisi, !choisi && iso === auj && styles.aujourdhui]}
                  accessibilityLabel={libelleDate(iso)}
                >
                  <Text style={[styles.jourTexte, hors && { color: colors.white20 }, choisi && { color: colors.white, fontFamily: fonts.interBold }]}>{j}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.pied}>
            <Pressable
              onPress={() => {
                if ((min && auj < min) || (max && auj > max)) return;
                onChange(auj);
                setOuvert(false);
              }}
              hitSlop={6}
            >
              <Text style={styles.lien}>{T("Aujourd'hui")}</Text>
            </Pressable>
            {effacable && valeur ? (
              <Pressable onPress={() => { onChange(""); setOuvert(false); }} hitSlop={6}>
                <Text style={[styles.lien, { color: colors.white60 }]}>{T("Effacer")}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  champ: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 13, borderRadius: 14, borderWidth: 1, borderColor: colors.white15, backgroundColor: colors.white08 },
  valeur: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 14, textTransform: "capitalize" },
  calendrier: { gap: 8, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(16,18,26,0.95)" },
  entete: { flexDirection: "row", alignItems: "center", gap: 4 },
  fleche: { width: 32, height: 32, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: colors.white08 },
  mois: { flex: 1, textAlign: "center", color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14, textTransform: "capitalize" },
  grille: { flexDirection: "row", flexWrap: "wrap" },
  case: { width: `${100 / 7}%`, aspectRatio: 1.15, alignItems: "center", justifyContent: "center" },
  jourSemaine: { color: colors.white50, fontFamily: fonts.interSemiBold, fontSize: 11, textAlign: "center", textAlignVertical: "center" },
  jour: { borderRadius: 10 },
  jourTexte: { color: colors.white, fontFamily: fonts.inter, fontSize: 13 },
  choisi: { backgroundColor: colors.otelixRed },
  aujourdhui: { borderWidth: 1, borderColor: colors.white20 },
  pied: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 },
  lien: { color: colors.otelixRed, fontFamily: fonts.interSemiBold, fontSize: 13 },
});
