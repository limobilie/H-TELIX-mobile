import { useT } from "@/providers/LangProvider";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { API_URL } from "@/lib/config";
import { codeParrainageValide } from "@/lib/liens";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

/**
 * Inscription voyageur — mêmes champs et mêmes règles que
 * web/app/inscription/client (la validation est faite par le serveur).
 */
export default function InscriptionScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { register, signIn } = useAuth();
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [motdepasse, setMotdepasse] = useState("");
  // Lien d'invitation /r/<code> : code de parrainage prérempli.
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const [parrainage, setParrainage] = useState(() => codeParrainageValide(ref) ?? "");
  const [cgu, setCgu] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valider = async () => {
    setError(null);
    if (!prenom.trim() || !nom.trim() || !email.trim() || !motdepasse) {
      setError("Veuillez remplir tous les champs obligatoires.");
      return;
    }
    if (motdepasse.length < 6) {
      setError("Le mot de passe doit comporter au moins 6 caractères.");
      return;
    }
    if (!cgu) {
      setError("Merci d'accepter les conditions générales.");
      return;
    }
    setLoading(true);
    try {
      await register({
        prenom: prenom.trim(),
        nom: nom.trim(),
        email: email.trim(),
        motdepasse,
        telephone: telephone.trim() || undefined,
        referralCode: parrainage.trim() || undefined,
        acceptedTerms: true,
      });
      // Compte créé : connexion directe.
      try {
        await signIn(email, motdepasse);
        if (router.canGoBack()) router.back();
        else router.replace("/");
      } catch {
        // Email à confirmer par exemple : on renvoie vers la connexion.
        router.replace("/connexion");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={{ alignSelf: "flex-start" }} accessibilityLabel={T("Fermer")} hitSlop={10}>
          <Icon name="close" size={24} />
        </Pressable>
        <Text style={styles.title}><Tr>{"Créer un compte"}</Tr></Text>
        <Text style={styles.subtitle}><Tr>{"Réservez, suivez vos hôtels préférés et cumulez des points."}</Tr></Text>

        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="Prénom *" value={prenom} onChangeText={setPrenom} autoComplete="given-name" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Nom *" value={nom} onChangeText={setNom} autoComplete="family-name" />
          </View>
        </View>
        <Field label="Email *" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Field label="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" placeholder="+225 07 00 00 00 00" />
        <Field label="Mot de passe *" value={motdepasse} onChangeText={setMotdepasse} secure autoComplete="new-password" textContentType="newPassword" />
        <Field label="Code de parrainage" value={parrainage} onChangeText={setParrainage} autoCapitalize="characters" />

        <Pressable onPress={() => setCgu((v) => !v)} style={styles.cgu}>
          <View style={[styles.check, cgu && styles.checkOn]}>{cgu ? <Icon name="check" size={16} /> : null}</View>
          <Text style={[styles.muted, { flex: 1 }]}>
            <Tr>J’accepte les</Tr>{" "}
            <Text style={styles.lien} onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/contrat-client`)}>
              <Tr>{"conditions générales"}</Tr></Text>{" "}
            {T("et la")}{" "}
            <Text style={styles.lien} onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/confidentialite`)}>
              <Tr>{"politique de confidentialité"}</Tr></Text>
            .
          </Text>
        </Pressable>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Créer mon compte" onPress={valider} loading={loading} />

        <View style={styles.footer}>
          <Text style={styles.muted}><Tr>{"Déjà inscrit ?"}</Tr></Text>
          <Pressable onPress={() => router.replace("/connexion")}>
            <Text style={styles.linkStrong}><Tr>{"Se connecter"}</Tr></Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, gap: 14 },
  title: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 28 },
  subtitle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 14, marginBottom: 4 },
  cgu: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: colors.white50, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  lien: { color: colors.white, textDecorationLine: "underline" },
  muted: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  error: { color: "#fca5a5", fontFamily: fonts.interMedium, fontSize: 13, textAlign: "center" },
  footer: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 8 },
  linkStrong: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 14 },
});
