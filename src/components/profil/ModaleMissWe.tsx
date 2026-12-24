import { useT } from "@/providers/LangProvider";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { apresFermeture } from "@/lib/apresFermeture";
import { fonts } from "@/theme";

const OR = "#d4af37";
const OR_CLAIR = "#fcf6ba";
const VERT_FONCE = "#002a18";

/**
 * Choix du logo Miss Wê en modale centrée — même modale que le profil web
 * (web/app/voyageurs/[id]/page.tsx) : « Site officiel » (misswe.ci) ou
 * « Votez pour une Miss » (vote intégré à OTELIX).
 */
export function ModaleMissWe({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { T } = useT();
  const ouvrirSite = () => {
    onClose();
    Linking.openURL("https://www.misswe.ci/").catch(() => {});
  };
  const voter = () => {
    onClose();
    apresFermeture(() => router.push("/miss-vote"));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.fond} onPress={onClose}>
        {/* Toucher la carte ne ferme pas la modale */}
        <Pressable onPress={() => {}} style={styles.carteOmbre}>
          <LinearGradient colors={["#005a32", "#004225", VERT_FONCE]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.carte}>
            <Pressable onPress={onClose} hitSlop={8} style={styles.fermer} accessibilityLabel={T("Fermer")}>
              <Icon name="close" size={22} color={OR_CLAIR} />
            </Pressable>
            <View style={styles.entete}>
              <Image source={require("../../../assets/images/misswe-logo.jpg")} style={styles.logo} contentFit="cover" />
              <Text style={styles.titre}><Tr>{"Miss Wê"}</Tr></Text>
              <Text style={styles.sousTitre}><Tr>{"Que souhaitez-vous faire ?"}</Tr></Text>
            </View>
            <View style={styles.choix}>
              <Choix icone="language" libelle="Site officiel" fin="open-in-new" onPress={ouvrirSite} />
              <Choix icone="how-to-vote" libelle="Votez pour une Miss" fin="chevron-right" onPress={voter} principal />
            </View>
          </LinearGradient>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Choix({ icone, libelle, fin, onPress, principal }: { icone: IconName; libelle: string; fin: IconName; onPress: () => void; principal?: boolean }) {
  const couleur = principal ? VERT_FONCE : OR_CLAIR;
  const contenu = (
    <>
      <Icon name={icone} size={24} color={principal ? VERT_FONCE : OR} />
      <Text style={[styles.choixTexte, { color: couleur }]}><Tr>{libelle}</Tr></Text>
      <Icon name={fin} size={20} color={principal ? "rgba(0,42,24,0.7)" : "rgba(212,175,55,0.7)"} />
    </>
  );
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [pressed && { transform: [{ scale: 0.98 }] }]}>
      {principal ? (
        <LinearGradient colors={["#bf953f", OR]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.choixLigne}>
          {contenu}
        </LinearGradient>
      ) : (
        <View style={[styles.choixLigne, styles.choixSecondaire]}>{contenu}</View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", alignItems: "center", justifyContent: "center", padding: 16 },
  carteOmbre: { width: "100%", maxWidth: 384, borderRadius: 24, shadowColor: "#000", shadowOpacity: 0.6, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 16 },
  carte: { borderRadius: 24, borderWidth: 1, borderColor: "rgba(191,149,63,0.7)", overflow: "hidden" },
  fermer: { position: "absolute", top: 12, right: 12, width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", zIndex: 1 },
  entete: { alignItems: "center", paddingHorizontal: 24, paddingTop: 28, paddingBottom: 20 },
  logo: { width: 72, height: 72, borderRadius: 16, borderWidth: 1, borderColor: "rgba(191,149,63,0.6)" },
  titre: { marginTop: 12, fontFamily: fonts.syneBold, fontSize: 18, color: OR_CLAIR },
  sousTitre: { marginTop: 2, fontFamily: fonts.inter, fontSize: 12, color: "rgba(255,255,255,0.6)" },
  choix: { gap: 12, paddingHorizontal: 20, paddingBottom: 24 },
  choixLigne: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 16, borderRadius: 16 },
  choixSecondaire: { backgroundColor: "rgba(255,255,255,0.1)", borderWidth: 1, borderColor: "rgba(191,149,63,0.4)" },
  choixTexte: { flex: 1, fontFamily: fonts.syneBold, fontSize: 16 },
});
