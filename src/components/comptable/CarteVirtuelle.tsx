import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, Text, View } from "react-native";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const OPERATEUR: Record<string, string> = { wave: "Wave", orange: "Orange Money", moov: "Moov Money", mtn: "MTN Money" };

/** Carte virtuelle OTELIX (OtelixVirtualCard du web, variante platine ou or). */
export function CarteVirtuelle({
  titulaire, solde, libelleSolde, reference, operateur, variante = "platine",
}: { titulaire: string; solde: number; libelleSolde: string; reference: string; operateur?: string | null; variante?: "platine" | "or" }) {
  const { T } = useT();
  const masque = reference.length >= 4 ? `•••• •••• •••• ${reference.slice(-4).toUpperCase()}` : "•••• •••• •••• ••••";
  return (
    <LinearGradient
      colors={variante === "or" ? ["#1a1c26", "#12141f", "#0a0b10"] : ["#232635", "#12141f", "#0a0b10"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.carte, { borderColor: variante === "or" ? "rgba(212,160,23,0.25)" : colors.white15 }]}
    >
      <View style={styles.entete}>
        <View style={styles.marque}>
          <View style={styles.logo}><View style={styles.logoRond}><View style={styles.logoCentre} /></View></View>
          <Text style={styles.marqueTexte}>OTELIX</Text>
        </View>
        <View style={styles.puce} />
      </View>
      <View>
        <Text style={styles.petit}>{T(libelleSolde)}</Text>
        <Text style={styles.solde} numberOfLines={1} adjustsFontSizeToFit>
          {Math.round(solde).toLocaleString("fr-FR")} <Text style={styles.devise}>FCFA</Text>
        </Text>
      </View>
      <Text style={styles.numero}>{masque}</Text>
      <View style={styles.pied}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.petit}>{T("Titulaire")}</Text>
          <Text style={styles.valeur} numberOfLines={1}>{titulaire}</Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={styles.petit}>{T("Moyen")}</Text>
          <Text style={styles.valeur}>{operateur ? OPERATEUR[operateur] ?? operateur : "—"}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  carte: { width: "100%", aspectRatio: 1.586, borderRadius: 24, padding: 20, justifyContent: "space-between", borderWidth: 1, overflow: "hidden" },
  entete: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  marque: { flexDirection: "row", alignItems: "center", gap: 8 },
  logo: { width: 26, height: 26, borderRadius: 7, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center" },
  logoRond: { width: 19, height: 19, borderRadius: 10, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  logoCentre: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.otelixRed },
  marqueTexte: { color: colors.otelixRed, fontFamily: fonts.syneBold, fontSize: 14, letterSpacing: 1 },
  puce: { width: 36, height: 28, borderRadius: 6, backgroundColor: "rgba(212,160,23,0.8)", borderWidth: 1, borderColor: colors.white20 },
  petit: { color: colors.white50, fontFamily: fonts.interSemiBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 1 },
  solde: { color: colors.hospitalityGold, fontFamily: fonts.syneExtraBold, fontSize: 28 },
  devise: { color: colors.white70, fontSize: 14 },
  numero: { color: colors.white70, fontFamily: fonts.inter, fontSize: 14, letterSpacing: 3 },
  pied: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  valeur: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
});
