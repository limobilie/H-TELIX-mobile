import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { supabase } from "@/lib/supabase";
import { colors, fonts } from "@/theme";

type Mode = "chargement" | "code" | "activation" | "erreur";

/**
 * Double authentification du superadmin dans l'appli — portage de
 * web/app/connexion/2fa/page.tsx (Supabase Auth MFA, TOTP). Une fois le code
 * vérifié, la session de l'appli passe au niveau aal2 et les routes
 * /api/superadmin/* l'acceptent : onValide relance alors le chargement.
 */
export function DoubleAuthentification({ onValide }: { onValide: () => void }) {
  const [mode, setMode] = useState<Mode>("chargement");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    let annule = false;
    (async () => {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (annule) return;
      if (aal?.currentLevel === "aal2") { onValide(); return; }
      const { data: f, error } = await supabase.auth.mfa.listFactors();
      if (annule) return;
      if (error) { setMsg(error.message); setMode("erreur"); return; }
      const verifie = f?.totp?.find((x) => x.status === "verified");
      if (verifie) { setFactorId(verifie.id); setMode("code"); return; }
      // Facteurs commencés mais jamais confirmés : retirés avant d'en créer un nouveau (comme le web).
      for (const x of f?.all || []) {
        if (x.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: x.id });
      }
      const { data: e, error: ee } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `OTELIX superadmin ${new Date().toISOString().slice(0, 10)}`,
      });
      if (annule) return;
      if (ee || !e) { setMsg(ee?.message || "Activation impossible."); setMode("erreur"); return; }
      setFactorId(e.id);
      setQr(e.totp.qr_code);
      setSecret(e.totp.secret);
      setMode("activation");
    })();
    return () => { annule = true; };
  }, [onValide]);

  const valider = async () => {
    if (!factorId || !/^\d{6}$/.test(code.trim())) {
      setMsg("Saisissez le code à 6 chiffres affiché dans votre application.");
      return;
    }
    setOccupe(true);
    setMsg(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setOccupe(false);
    if (error) {
      setMsg("Code incorrect ou expiré. Réessayez avec le code affiché maintenant.");
      setCode("");
      return;
    }
    onValide();
  };

  return (
    <View style={styles.page}>
      <View style={styles.carte}>
        <View style={styles.entete}>
          <Icon name="shield" size={40} color={colors.otelixRed} />
          <Text style={styles.titre}><Tr>{"Double authentification"}</Tr></Text>
          <Text style={styles.sous}><Tr>{"Back-office OTELIX — accès superadmin"}</Tr></Text>
        </View>

        {mode === "chargement" ? <ActivityIndicator color={colors.otelixRed} /> : null}

        {mode === "activation" ? (
          <View style={{ gap: 10 }}>
            <Text style={styles.texte}>
              <Tr>{"Scannez ce code avec votre application d'authentification (Google Authenticator, Authy…), ou saisissez la clé ci-dessous."}</Tr>
            </Text>
            {qr ? (
              <View style={styles.qr}>
                <Image source={{ uri: qr }} style={{ width: 180, height: 180 }} contentFit="contain" />
              </View>
            ) : null}
            {secret ? (
              <View style={styles.secret}>
                <Text selectable style={styles.secretTexte}>{secret}</Text>
                <Button
                  label={copie ? "Copiée" : "Copier"}
                  icon={copie ? "check" : "content-copy"}
                  variant="secondary"
                  onPress={() => { Clipboard.setStringAsync(secret).then(() => setCopie(true)).catch(() => {}); }}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {mode === "code" || mode === "activation" ? (
          <View style={{ gap: 10 }}>
            {mode === "code" ? (
              <Text style={styles.texte}><Tr>{"Saisissez le code à 6 chiffres de votre application d'authentification."}</Tr></Text>
            ) : null}
            <TextInput
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              placeholderTextColor={colors.white20}
              style={styles.champ}
              onSubmitEditing={valider}
            />
            <Button label="Valider" onPress={valider} loading={occupe} />
          </View>
        ) : null}

        {msg ? <Text style={styles.erreur}>{msg}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: "center", padding: 16, backgroundColor: colors.background },
  carte: { borderRadius: 24, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(255,255,255,0.05)", padding: 20, gap: 16 },
  entete: { alignItems: "center", gap: 4 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  sous: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  qr: { alignSelf: "center", padding: 10, borderRadius: 16, backgroundColor: colors.white },
  secret: { gap: 8 },
  secretTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13, letterSpacing: 1, textAlign: "center" },
  champ: {
    color: colors.white,
    fontFamily: fonts.interBold,
    fontSize: 24,
    letterSpacing: 8,
    textAlign: "center",
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.white15,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  erreur: { color: "#f87171", fontFamily: fonts.inter, fontSize: 13, textAlign: "center" },
});
