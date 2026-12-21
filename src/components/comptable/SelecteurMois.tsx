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

/** Sélecteur de mois (input type="month" du web) : flèches précédent / suivant. */
export function SelecteurMois({ mois, onChange }: { mois: string; onChange: (m: string) => void }) {
  const { T } = useT();
  const [a, m] = mois.split("-").map(Number);
  const libelle = new Date(a, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return (
    <View style={styles.rang}>
      <Pressable onPress={() => onChange(decalerMois(mois, -1))} accessibilityLabel={T("Mois précédent")} style={styles.fleche} hitSlop={6}>
        <Icon name="chevron-left" size={22} color={colors.white} />
      </Pressable>
      <Text style={styles.libelle}>{libelle}</Text>
      <Pressable onPress={() => onChange(decalerMois(mois, 1))} accessibilityLabel={T("Mois suivant")} style={styles.fleche} hitSlop={6}>
        <Icon name="chevron-right" size={22} color={colors.white} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  rang: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", borderRadius: 12, borderWidth: 1, borderColor: colors.white15, paddingHorizontal: 4, paddingVertical: 4 },
  fleche: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.white08 },
  libelle: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14, minWidth: 120, textAlign: "center", textTransform: "capitalize" },
});
