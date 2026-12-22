import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/components/ui/Icon";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** Décale un mois AAAA-MM de `n` mois. */
export function decalerMois(mois: string, n: number): string {
  const [a, m] = mois.split("-").map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Sélecteur de mois (input type="month" du web) : flèches précédent / suivant,
 * et un appui sur le mois déplie la grille des 12 mois de l'année.
 */
export function SelecteurMois({ mois, onChange }: { mois: string; onChange: (m: string) => void }) {
  const { T } = useT();
  const [a, m] = mois.split("-").map(Number);
  const [ouvert, setOuvert] = useState(false);
  const [annee, setAnnee] = useState(a);
  const libelle = new Date(a, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  return (
    <View style={{ gap: 8 }}>
      <View style={styles.rang}>
        <Pressable onPress={() => onChange(decalerMois(mois, -1))} accessibilityLabel={T("Mois précédent")} style={styles.fleche} hitSlop={6}>
          <Icon name="chevron-left" size={22} color={colors.white} />
        </Pressable>
        <Pressable onPress={() => { setAnnee(a); setOuvert((o) => !o); }} accessibilityRole="button" style={styles.centre}>
          <Text style={styles.libelle}>{libelle}</Text>
          <Icon name={ouvert ? "expand-less" : "expand-more"} size={18} color={colors.white60} />
        </Pressable>
        <Pressable onPress={() => onChange(decalerMois(mois, 1))} accessibilityLabel={T("Mois suivant")} style={styles.fleche} hitSlop={6}>
          <Icon name="chevron-right" size={22} color={colors.white} />
        </Pressable>
      </View>
      {ouvert ? (
        <View style={styles.panneau}>
          <View style={styles.anneeRang}>
            <Pressable onPress={() => setAnnee((x) => x - 1)} style={styles.fleche} hitSlop={6} accessibilityLabel={T("Année précédente")}>
              <Icon name="chevron-left" size={20} color={colors.white} />
            </Pressable>
            <Text style={styles.annee}>{annee}</Text>
            <Pressable onPress={() => setAnnee((x) => x + 1)} style={styles.fleche} hitSlop={6} accessibilityLabel={T("Année suivante")}>
              <Icon name="chevron-right" size={20} color={colors.white} />
            </Pressable>
          </View>
          <View style={styles.grille}>
            {Array.from({ length: 12 }, (_, i) => {
              const cle = `${annee}-${String(i + 1).padStart(2, "0")}`;
              const choisi = cle === mois;
              return (
                <Pressable key={cle} onPress={() => { onChange(cle); setOuvert(false); }} style={[styles.moisCase, choisi && styles.choisi]}>
                  <Text style={[styles.moisTexte, choisi && { color: colors.white, fontFamily: fonts.interBold }]}>
                    {new Date(annee, i, 1).toLocaleDateString("fr-FR", { month: "short" })}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rang: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", borderRadius: 12, borderWidth: 1, borderColor: colors.white15, paddingHorizontal: 4, paddingVertical: 4 },
  fleche: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.white08 },
  centre: { flexDirection: "row", alignItems: "center", gap: 4, minWidth: 130, justifyContent: "center" },
  libelle: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14, textTransform: "capitalize" },
  panneau: { gap: 8, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(16,18,26,0.95)" },
  anneeRang: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  annee: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  moisCase: { width: "23%", paddingVertical: 10, borderRadius: 10, alignItems: "center", backgroundColor: colors.white08 },
  choisi: { backgroundColor: colors.otelixRed },
  moisTexte: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 12, textTransform: "capitalize" },
});
