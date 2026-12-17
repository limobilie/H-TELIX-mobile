import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { API_URL } from "@/lib/config";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";

/** Connexion email + mot de passe (même route que app/connexion du web). */
export default function ConnexionScreen() {
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valider = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError("Veuillez saisir votre email et votre mot de passe.");
      return;
    }
    setLoading(true);
    try {
      await signIn(email, password);
      if (router.canGoBack()) router.back();
      else router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.close} accessibilityLabel="Fermer" hitSlop={10}>
          <Icon name="close" size={24} />
        </Pressable>

        <Image source={require("../../assets/images/otelix-logo.png")} style={styles.logo} contentFit="contain" />
        <Text style={styles.title}>Connexion</Text>
        <Text style={styles.subtitle}>Retrouvez vos séjours, vos favoris et vos abonnements.</Text>

        <View style={{ gap: 14, marginTop: 8 }}>
          <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
          <Field label="Mot de passe" value={password} onChangeText={setPassword} secure autoComplete="password" textContentType="password" onSubmitEditing={valider} returnKeyType="go" />
        </View>

        <Pressable onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/mot-de-passe-oublie`)} style={{ alignSelf: "flex-end" }}>
          <Text style={styles.link}>Mot de passe oublié ?</Text>
        </Pressable>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button label="Se connecter" onPress={valider} loading={loading} />

        <View style={styles.footer}>
          <Text style={styles.muted}>Pas encore de compte ?</Text>
          <Pressable onPress={() => router.replace("/inscription")}>
            <Text style={styles.linkStrong}>Créer un compte</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, gap: 14 },
  close: { alignSelf: "flex-start" },
  logo: { width: 120, height: 56, alignSelf: "center", marginTop: 12 },
  title: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 28, textAlign: "center" },
  subtitle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 14, textAlign: "center" },
  link: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  linkStrong: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 14 },
  error: { color: "#fca5a5", fontFamily: fonts.interMedium, fontSize: 13, textAlign: "center" },
  footer: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 8 },
  muted: { color: colors.white60, fontFamily: fonts.inter, fontSize: 14 },
});
