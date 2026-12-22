import { LinearGradient } from "expo-linear-gradient";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Tr } from "@/components/ui/Tr";
import { colors, fonts } from "@/theme";

const OR = "#C9A84C";
const COMPETENCES = ["Next.js", "React", "TypeScript", "Supabase", "UI/UX", "Node.js"];

/** Crédits — même carte que la page du site web/app/leonie. */
export default function LeonieScreen() {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.page}>
      <ScreenHeader title="Crédits" />
      <ScrollView contentContainerStyle={[styles.contenu, { paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.carte}>
          <LinearGradient colors={[OR, "#C0392B"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatar}>
            <Text style={styles.initiales}>GL</Text>
          </LinearGradient>
          <Text style={styles.nom}><Tr>Gondo Monnou Léonie</Tr></Text>
          <Text style={styles.role}><Tr>Développeuse Full-Stack</Tr></Text>
          <View style={styles.separateur} />
          <Text style={styles.desc}>
            <Tr>Conceptrice et développeuse de cette plateforme.</Tr>
            {"\n"}
            <Tr>Passionnée par la création d&apos;expériences digitales</Tr>{" "}
            <Text style={styles.fort}><Tr>élégantes</Tr></Text> <Tr>et</Tr>{" "}
            <Text style={styles.fort}><Tr>performantes</Tr></Text> <Tr>pour l&apos;hôtellerie moderne.</Tr>
          </Text>
          <View style={styles.competences}>
            {COMPETENCES.map((c) => (
              <View key={c} style={styles.competence}>
                <Text style={styles.competenceTxt}>{c}</Text>
              </View>
            ))}
          </View>
          <View style={styles.separateur} />
          <Text style={styles.pied}>
            <Tr>Fait avec</Tr> <Text style={styles.amour}><Tr>amour</Tr></Text> 🇨🇮
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#0A0A14" },
  contenu: { flexGrow: 1, justifyContent: "center", padding: 20 },
  carte: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 36,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1,
    borderColor: "rgba(201,168,76,0.25)",
  },
  avatar: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center", marginBottom: 20 },
  initiales: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 32 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24, textAlign: "center", marginBottom: 4 },
  role: { color: OR, fontFamily: fonts.interSemiBold, fontSize: 13, letterSpacing: 3, textTransform: "uppercase", textAlign: "center", marginBottom: 24 },
  separateur: { width: 60, height: 2, borderRadius: 1, backgroundColor: OR, opacity: 0.7, marginBottom: 22 },
  desc: { color: "rgba(255,255,255,0.5)", fontFamily: fonts.inter, fontSize: 15, lineHeight: 26, textAlign: "center", marginBottom: 26 },
  fort: { color: "rgba(255,255,255,0.8)", fontFamily: fonts.interSemiBold },
  competences: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginBottom: 26 },
  competence: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, backgroundColor: "rgba(201,168,76,0.08)", borderWidth: 1, borderColor: "rgba(201,168,76,0.15)" },
  competenceTxt: { color: "rgba(201,168,76,0.85)", fontFamily: fonts.interMedium, fontSize: 12, letterSpacing: 0.5 },
  pied: { color: "rgba(255,255,255,0.3)", fontFamily: fonts.inter, fontSize: 12, letterSpacing: 1 },
  amour: { color: "#C0392B", fontFamily: fonts.interBold },
});
