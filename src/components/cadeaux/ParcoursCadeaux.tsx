import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { ENCRE, ROUGE_DEGRADE } from "./commun";

/**
 * En-tête Cadeaux — port de web/components/gamification/GiftJourney.tsx :
 * gains déjà crédités (somme réelle des transactions positives), œil pour
 * masquer les montants, aide, puis invitation à réserver.
 */
export function ParcoursCadeaux({
  gagneFcfa,
  masquer,
  onBasculerMasquer,
}: {
  gagneFcfa: number;
  masquer: boolean;
  onBasculerMasquer: () => void;
}) {
  const { Tauto } = useT();
  const [aide, setAide] = useState(false);

  return (
    <View style={styles.carte}>
      <View style={styles.haut}>
        <Pressable onPress={() => router.back()} style={styles.rond} accessibilityLabel={Tauto("Retour")} hitSlop={6}>
          <Icon name="arrow-back" size={20} color={ENCRE} />
        </Pressable>
        <View style={{ alignItems: "center", flex: 1 }}>
          <Text style={styles.surtitre}><Tr>{"Gains déjà crédités"}</Tr></Text>
          <View style={styles.montantLigne}>
            <Text style={styles.montant} adjustsFontSizeToFit numberOfLines={1}>
              {masquer ? "••••" : gagneFcfa.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
              <Text style={styles.devise}> FCFA</Text>
            </Text>
            <Pressable
              onPress={onBasculerMasquer}
              style={[styles.rond, styles.oeil]}
              accessibilityLabel={Tauto(masquer ? "Afficher le montant" : "Masquer le montant")}
              hitSlop={6}
            >
              <Icon name={masquer ? "visibility-off" : "visibility"} size={17} color="rgba(0,0,0,0.6)" />
            </Pressable>
          </View>
        </View>
        <Pressable onPress={() => setAide((v) => !v)} style={styles.rond} accessibilityLabel={Tauto("Comment gagner des cadeaux ?")} hitSlop={6}>
          <Icon name="help" size={20} color={ENCRE} />
        </Pressable>
      </View>

      {aide ? (
        <Text style={styles.aide}>
          <Tr>{"Les cadeaux arrivent uniquement avec vos réservations : chaque réservation confirmée sur OTELIX vous rapporte un cadeau crédité automatiquement et un grattage du point rouge. Plus vous réservez, plus vous gagnez. Vos gains sont déductibles de vos prochaines réservations."}</Tr>
        </Text>
      ) : null}

      <Pressable onPress={() => router.push("/hotels")}>
        <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.invitation}>
          <View style={styles.logoRond}>
            <Image source={require("../../../assets/images/otelix-logo.png")} style={{ width: 38, height: 26 }} contentFit="contain" />
          </View>
          <Text style={styles.invitationTxt}>
            <Text style={{ fontFamily: fonts.interBold, color: colors.white }}><Tr>{"Réservez avec OTELIX"}</Tr></Text>{" "}
            <Tr>{"pour gagner des cadeaux"}</Tr>
          </Text>
          <Icon name="chevron-right" size={22} color="rgba(255,255,255,0.8)" />
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { borderRadius: 22, backgroundColor: colors.white, overflow: "hidden" },
  haut: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: 14, paddingTop: 14, gap: 8 },
  rond: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.05)", alignItems: "center", justifyContent: "center" },
  oeil: { width: 30, height: 30, borderRadius: 15 },
  surtitre: { color: "rgba(0,0,0,0.5)", fontFamily: fonts.interSemiBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 2 },
  montantLigne: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  montant: { color: ENCRE, fontFamily: fonts.syneExtraBold, fontSize: 34, flexShrink: 1 },
  devise: { fontSize: 18 },
  aide: { marginHorizontal: 14, marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.04)", borderWidth: 1, borderColor: "rgba(0,0,0,0.06)", color: "rgba(0,0,0,0.65)", fontFamily: fonts.inter, fontSize: 12, lineHeight: 18 },
  invitation: { margin: 14, flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 18 },
  logoRond: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.black, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", overflow: "hidden" },
  invitationTxt: { flex: 1, color: "rgba(255,255,255,0.9)", fontFamily: fonts.inter, fontSize: 14, lineHeight: 19 },
});
