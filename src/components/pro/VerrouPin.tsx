import { useT } from "@/providers/LangProvider";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { deverrouillerCommercial } from "@/hooks/commercial";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";

const TOUCHES = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];

/**
 * Session verrouillée (UnlockScreen de web/app/commercial/dashboard) :
 * clavier intégré, le PIN est vérifié par la même route que la connexion.
 */
export function VerrouPin({ prenom, telephone }: { prenom?: string; telephone: string }) {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { signInCommercial } = useAuth();
  const [pin, setPin] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [verif, setVerif] = useState(false);

  const essayer = async (code: string) => {
    setVerif(true);
    try {
      await signInCommercial(telephone, code);
      deverrouillerCommercial();
    } catch {
      setErreur("Code PIN incorrect.");
      setPin("");
    } finally {
      setVerif(false);
    }
  };

  const appuyer = (t: string) => {
    if (verif) return;
    setErreur(null);
    if (t === "⌫") { setPin((p) => p.slice(0, -1)); return; }
    if (!t || pin.length >= 4) return;
    const suite = pin + t;
    setPin(suite);
    if (suite.length === 4) essayer(suite);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.cadenas}><Icon name="lock" size={26} color={colors.otelixRed} /></View>
      <Text style={styles.titre}><Tr>{"Session verrouillée"}</Tr></Text>
      <Text style={styles.texte}>
        {prenom ? <><Tr>{"Bon retour,"}</Tr> {prenom}. </> : null}
        <Tr>{"Entrez votre code PIN pour continuer."}</Tr>
      </Text>
      <View style={styles.points}>
        {[0, 1, 2, 3].map((i) => <View key={i} style={[styles.point, i < pin.length && styles.pointPlein]} />)}
      </View>
      <Text style={styles.erreur}>{erreur ? <Tr>{erreur}</Tr> : verif ? <Tr>{"Vérification…"}</Tr> : " "}</Text>
      <View style={styles.clavier}>
        {TOUCHES.map((t, i) => (
          <Pressable
            key={i}
            disabled={!t || verif}
            onPress={() => appuyer(t)}
            accessibilityLabel={t === "⌫" ? T("Effacer") : t}
            style={({ pressed }) => [styles.touche, !t && { backgroundColor: "transparent" }, pressed && { opacity: 0.6 }]}
          >
            {t === "⌫" ? <Icon name="backspace" size={24} color={colors.white70} /> : <Text style={styles.chiffre}>{t}</Text>}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, alignItems: "center", paddingHorizontal: 24 },
  cadenas: { width: 56, height: 56, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(229,0,10,0.12)", marginBottom: 18 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  texte: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", marginTop: 6, marginBottom: 28 },
  points: { flexDirection: "row", gap: 16 },
  point: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.white15 },
  pointPlein: { backgroundColor: colors.otelixRed },
  erreur: { color: "#fca5a5", fontFamily: fonts.interMedium, fontSize: 13, height: 22, marginTop: 10 },
  clavier: { flexDirection: "row", flexWrap: "wrap", width: 270, gap: 15, justifyContent: "center", marginTop: 12 },
  touche: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  chiffre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26 },
});
