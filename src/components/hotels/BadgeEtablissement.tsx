import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "@/components/ui/Icon";
import { getTypeBadgeInfo } from "@/lib/etablissements-taxonomy";
import { fonts } from "@/theme";

/** Nom d'icône Material Symbols du site → nom MaterialIcons de l'appli (repli si absent). */
export function iconeMaterial(nom: string | null | undefined, repli: IconName = "check-circle"): IconName {
  const n = (nom || "").replace(/_/g, "-");
  return (n in MaterialIcons.glyphMap ? n : repli) as IconName;
}

/** Type d'établissement (pastille « glass ») — port de web/components/ui/EtablissementBadge. */
export function BadgeEtablissement({ type, categorie }: { type: string | null | undefined; categorie?: string | null }) {
  const info = getTypeBadgeInfo(type, categorie, "fr");
  return (
    <View style={[styles.badge, { backgroundColor: info.bgBadge, borderColor: info.border, shadowColor: info.color }]}>
      <View style={[styles.point, { backgroundColor: info.color, shadowColor: info.color }]} />
      <Icon name={iconeMaterial(info.icon, "hotel")} size={12} color="#FFFFFF" />
      <Text style={styles.texte} numberOfLines={1}>{info.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, alignSelf: "flex-start", shadowOpacity: 0.15, shadowRadius: 5 },
  point: { width: 6, height: 6, borderRadius: 3, shadowOpacity: 1, shadowRadius: 3 },
  texte: { color: "#FFFFFF", fontFamily: fonts.interBold, fontSize: 10.5, letterSpacing: 0.2 },
});
