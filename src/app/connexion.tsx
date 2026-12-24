import { useT } from "@/providers/LangProvider";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import * as WebBrowser from "expo-web-browser";
import { API_URL } from "@/lib/config";
import { accueilPro } from "@/lib/espaces";
import { deverrouillerCommercial } from "@/hooks/commercial";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

/**
 * Connexion email + mot de passe (même route que app/connexion du web), ou
 * téléphone + PIN pour les commerciaux (comme /commercial/connexion). Un
 * compte professionnel arrive ensuite sur son espace (écran /pro).
 */
export default function ConnexionScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { signIn, signInCommercial } = useAuth();
  const [commercial, setCommercial] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valider = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError(commercial ? "Veuillez saisir votre téléphone et votre code PIN." : "Veuillez saisir votre email et votre mot de passe.");
      return;
    }
    if (commercial && !/^\d{4}$/.test(password.trim())) {
      setError("Le code PIN contient 4 chiffres.");
      return;
    }
    setLoading(true);
    try {
      let role: string;
      if (commercial) {
        await signInCommercial(email, password);
        // PIN tout juste saisi : pas de second verrou à l'ouverture du tableau de bord.
        deverrouillerCommercial();
        role = "commercial";
      } else {
        role = await signIn(email, password);
      }
      const accueil = accueilPro(role);
      if (accueil) router.replace(accueil as never);
      else if (router.canGoBack()) router.back();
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
        <Pressable onPress={() => router.back()} style={styles.close} accessibilityLabel={T("Fermer")} hitSlop={10}>
          <Icon name="close" size={24} />
        </Pressable>

        <Image source={require("../../assets/images/otelix-logo.png")} style={styles.logo} contentFit="contain" />
        <Text style={styles.title}><Tr>{"Connexion"}</Tr></Text>
        <Text style={styles.subtitle}><Tr>{"Retrouvez vos séjours, vos favoris et vos abonnements."}</Tr></Text>

        {commercial ? (
          <View style={{ gap: 14, marginTop: 8 }}>
            <Field label="Téléphone, email ou code commercial" value={email} onChangeText={setEmail} keyboardType="phone-pad" autoCapitalize="none" autoComplete="tel" textContentType="telephoneNumber" />
            <Field label="Code PIN (4 chiffres)" value={password} onChangeText={setPassword} secure keyboardType="number-pad" maxLength={4} onSubmitEditing={valider} returnKeyType="go" />
          </View>
        ) : (
          <View style={{ gap: 14, marginTop: 8 }}>
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
            <Field label="Mot de passe" value={password} onChangeText={setPassword} secure autoComplete="password" textContentType="password" onSubmitEditing={valider} returnKeyType="go" />
          </View>
        )}

        {commercial ? (
          <Pressable onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/commercial/mot-de-passe-oublie`).catch(() => {})} style={{ alignSelf: "flex-end" }}>
            <Text style={styles.link}><Tr>{"Code PIN oublié ?"}</Tr></Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => router.push({ pathname: "/mot-de-passe-oublie", params: email.trim() ? { email: email.trim() } : {} })} style={{ alignSelf: "flex-end" }}>
            <Text style={styles.link}><Tr>{"Mot de passe oublié ?"}</Tr></Text>
          </Pressable>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button label="Se connecter" onPress={valider} loading={loading} />

        <Pressable
          onPress={() => { setCommercial((c) => !c); setPassword(""); setError(null); }}
          style={{ alignSelf: "center" }}
          accessibilityRole="button"
        >
          <Text style={styles.link}>
            <Tr>{commercial ? "Se connecter avec un email et un mot de passe" : "Commercial OTELIX ? Connexion par téléphone et PIN"}</Tr>
          </Text>
        </Pressable>

        <View style={styles.footer}>
          <Text style={styles.muted}><Tr>{"Pas encore de compte ?"}</Tr></Text>
          <Pressable onPress={() => router.replace("/inscription")}>
            <Text style={styles.linkStrong}><Tr>{"Créer un compte"}</Tr></Text>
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
