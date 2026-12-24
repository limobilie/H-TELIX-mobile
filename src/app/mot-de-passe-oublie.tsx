import { useT } from "@/providers/LangProvider";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { api, ApiError } from "@/lib/api";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

type Etape = "email" | "code" | "nouveau" | "succes";

const ERREUR = "Une erreur est survenue. Réessayez.";
const message = (e: unknown) => (e instanceof ApiError ? e.message : ERREUR);

/**
 * Mot de passe oublié — même parcours que web/components/auth/MotDePasseOublieForm :
 * code à 6 chiffres envoyé par email, vérification, puis nouveau mot de passe
 * (routes /api/auth/mot-de-passe-oublie/*).
 */
export default function MotDePasseOublieScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  // etape=code : le code vient d'être envoyé depuis les Paramètres (même parcours que le web).
  const params = useLocalSearchParams<{ email?: string; etape?: string }>();
  const [etape, setEtape] = useState<Etape>(params.etape === "code" && params.email ? "code" : "email");
  const [email, setEmail] = useState(params.email ?? "");
  const [code, setCode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [mdp, setMdp] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renvoye, setRenvoye] = useState(false);

  const envoyerCode = async (renvoi = false) => {
    setError(null);
    setRenvoye(false);
    if (!email.trim()) {
      setError("Veuillez saisir votre adresse e-mail.");
      return;
    }
    setLoading(true);
    try {
      await api("/api/auth/mot-de-passe-oublie/envoyer-code", { method: "POST", body: { email: email.trim() } });
      if (renvoi) setRenvoye(true);
      setEtape("code");
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  };

  const verifierCode = async () => {
    setError(null);
    if (!/^\d{6}$/.test(code)) {
      setError("Le code doit contenir 6 chiffres.");
      return;
    }
    setLoading(true);
    try {
      const r = await api<{ resetToken: string }>("/api/auth/mot-de-passe-oublie/verifier-code", {
        method: "POST",
        body: { email: email.trim(), code },
      });
      setResetToken(r.resetToken);
      setEtape("nouveau");
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  };

  const changerMdp = async () => {
    setError(null);
    if (mdp.length < 6) {
      setError("Le mot de passe doit contenir au moins 6 caractères.");
      return;
    }
    if (mdp !== confirmation) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setLoading(true);
    try {
      await api("/api/auth/mot-de-passe-oublie/nouveau-mot-de-passe", {
        method: "POST",
        body: { resetToken, nouveauMotDePasse: mdp },
      });
      setEtape("succes");
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={() => router.back()} style={styles.close} accessibilityLabel={T("Fermer")} hitSlop={10}>
          <Icon name="close" size={24} />
        </Pressable>

        <Image source={require("../../assets/images/otelix-logo.png")} style={styles.logo} contentFit="contain" />
        <Text style={styles.title}><Tr>{"Mot de passe oublié"}</Tr></Text>

        {etape === "email" ? (
          <>
            <Text style={styles.subtitle}><Tr>Saisissez l’adresse e-mail de votre compte : nous vous envoyons un code à 6 chiffres.</Tr></Text>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              onSubmitEditing={() => envoyerCode()}
              returnKeyType="send"
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button label="Recevoir le code" onPress={() => envoyerCode()} loading={loading} />
          </>
        ) : null}

        {etape === "code" ? (
          <>
            <Text style={styles.subtitle}><Tr>Entrez le code reçu à l’adresse</Tr> {email.trim()}.</Text>
            <Field
              label="Code de vérification"
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              onSubmitEditing={verifierCode}
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {renvoye ? <Text style={styles.ok}><Tr>{"Un nouveau code vous a été envoyé."}</Tr></Text> : null}
            <Button label="Vérifier le code" onPress={verifierCode} loading={loading} />
            <Pressable onPress={() => envoyerCode(true)} disabled={loading} style={{ alignSelf: "center" }}>
              <Text style={styles.link}><Tr>{"Renvoyer le code"}</Tr></Text>
            </Pressable>
          </>
        ) : null}

        {etape === "nouveau" ? (
          <>
            <Text style={styles.subtitle}><Tr>Choisissez votre nouveau mot de passe (6 caractères minimum).</Tr></Text>
            <Field label="Nouveau mot de passe" value={mdp} onChangeText={setMdp} secure autoComplete="new-password" textContentType="newPassword" />
            <Field label="Confirmer le mot de passe" value={confirmation} onChangeText={setConfirmation} secure autoComplete="new-password" onSubmitEditing={changerMdp} />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button label="Enregistrer" onPress={changerMdp} loading={loading} />
          </>
        ) : null}

        {etape === "succes" ? (
          <View style={{ gap: 16, alignItems: "center" }}>
            <Icon name="check-circle" size={56} color={colors.success} />
            <Text style={styles.subtitle}><Tr>{"Votre mot de passe a été modifié. Vous pouvez vous connecter."}</Tr></Text>
            <Button label="Se connecter" onPress={() => router.replace("/connexion")} style={{ alignSelf: "stretch" }} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, gap: 14 },
  close: { alignSelf: "flex-start" },
  logo: { width: 120, height: 56, alignSelf: "center", marginTop: 12 },
  title: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 26, textAlign: "center" },
  subtitle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 14, textAlign: "center", lineHeight: 20 },
  link: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  error: { color: "#fca5a5", fontFamily: fonts.interMedium, fontSize: 13, textAlign: "center" },
  ok: { color: colors.success, fontFamily: fonts.interMedium, fontSize: 13, textAlign: "center" },
});
