import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { api, ApiError } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Mode = "wave" | "orange_money" | "mtn" | "moov" | "djamo" | "virement";
/** Mêmes moyens de paiement que web/app/createur/inscription. */
const MODES: { id: Mode; label: string }[] = [
  { id: "wave", label: "Wave" },
  { id: "orange_money", label: "Orange Money" },
  { id: "mtn", label: "MTN MoMo" },
  { id: "moov", label: "Moov Money" },
  { id: "djamo", label: "Djamo" },
  { id: "virement", label: "RIB / Virement" },
];

/**
 * Inscription au Compte Créateur — port de web/app/createur/inscription :
 * identité, moyen de paiement des gains (Mobile Money ou RIB), mot de passe et
 * acceptation des CGU créateur et du règlement (pages du site). Création par
 * POST /api/auth/inscription-createur (même action serveur que le web), compte
 * actif tout de suite, puis connexion et ouverture de l'espace créateur.
 */
export default function InscriptionCreateurScreen() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const { session, signIn } = useAuth();
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [mode, setMode] = useState<Mode>("wave");
  const [numero, setNumero] = useState("");
  const [banque, setBanque] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [accepte, setAccepte] = useState(false);
  const [erreur, setErreur] = useState("");

  const inscription = useMutation({
    mutationFn: async () => {
      const r = await api<{ success: boolean; error?: string; creatorCode?: string }>("/api/auth/inscription-createur", {
        method: "POST",
        body: {
          prenom: prenom.trim(),
          nom: nom.trim(),
          email: email.trim(),
          telephone: telephone.trim(),
          motdepasse: motDePasse,
          modePaiement: mode,
          numeroPaiement: numero.trim(),
          banqueNom: mode === "virement" ? banque.trim() : undefined,
          acceptedTerms: accepte,
        },
      });
      if (!r.success) throw new Error(r.error ?? "L'inscription a échoué.");
      // Compte actif dès l'inscription : session ouverte tout de suite, comme sur le web.
      await signIn(email.trim(), motDePasse).catch(() => {});
      return r;
    },
    onSuccess: () => router.replace("/createur"),
    onError: (e) => setErreur(e instanceof ApiError || e instanceof Error ? e.message : T("L'inscription a échoué.")),
  });

  const valider = () => {
    setErreur("");
    if (!prenom.trim() || !nom.trim() || !email.trim() || !telephone.trim() || !motDePasse || !numero.trim()) {
      return setErreur(T("Veuillez remplir tous les champs obligatoires."));
    }
    if (mode === "virement" && (!banque.trim() || numero.replace(/[\s-]/g, "").length < 10)) {
      return setErreur(T("Veuillez renseigner le nom de votre banque et un numéro de compte (RIB) valide."));
    }
    if (motDePasse.length < 6) return setErreur(T("Le mot de passe doit comporter au moins 6 caractères."));
    if (motDePasse !== confirmation) return setErreur(T("Les mots de passe ne correspondent pas."));
    if (!accepte) return setErreur(T("Veuillez accepter les Conditions générales d'utilisation du Compte Créateur pour continuer."));
    inscription.mutate();
  };

  const ouvrir = (chemin: string) => WebBrowser.openBrowserAsync(`${API_URL}${chemin}`).catch(() => {});
  const libelleMode = MODES.find((m) => m.id === mode)?.label ?? "";

  if (session) {
    // Le Compte Créateur est un compte à part (adresse e-mail dédiée), comme sur le web.
    return (
      <View style={styles.page}>
        <ScreenHeader title="Devenir créateur" />
        <Message
          icon="video-library"
          title="Compte Créateur"
          text="Le Compte Créateur se crée avec une adresse e-mail qui n'a pas encore de compte OTELIX. Déconnectez-vous pour en créer un."
          actionLabel="Retour"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <ScreenHeader title="Devenir créateur" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}><Tr>{"Publiez des vidéos, parrainez des hôtels et soyez rémunéré. Votre compte est actif dès l'inscription."}</Tr></Text>

        <Text style={styles.section}><Tr>{"Vos informations"}</Tr></Text>
        <Field label="Prénom" value={prenom} onChangeText={setPrenom} autoComplete="given-name" />
        <Field label="Nom" value={nom} onChangeText={setNom} autoComplete="family-name" />
        <Field label="Adresse Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Field label="Téléphone (WhatsApp)" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" placeholder="07 00 00 00 00" />

        <Text style={styles.section}><Tr>{"Paiement de vos gains"}</Tr></Text>
        <View style={styles.modes}>
          {MODES.map((m) => (
            <View key={m.id} style={{ width: "48%" }}>
              <Choice brut label={m.label} icon={m.id === "virement" ? "account-balance" : "smartphone"} selected={mode === m.id} onPress={() => setMode(m.id)} />
            </View>
          ))}
        </View>
        <Field
          label={mode === "virement" ? T("Numéro de compte / RIB Bancaire") : `${T("Numéro de téléphone Mobile Money")} (${libelleMode})`}
          value={numero}
          onChangeText={setNumero}
          keyboardType={mode === "virement" ? "default" : "phone-pad"}
          autoCapitalize="characters"
          placeholder={mode === "virement" ? "CI00 0000 0000 0000 0000 00" : "07 00 00 00 00"}
        />
        {mode === "virement" ? (
          <>
            <Field label="Nom de la banque" value={banque} onChangeText={setBanque} placeholder={T("Ex. SGCI, NSIA Banque, Ecobank…")} />
            <Text style={styles.aide}><Tr>{"Le compte doit être à votre nom (prénom et nom ci-dessus)."}</Tr></Text>
          </>
        ) : null}

        <Text style={styles.section}><Tr>{"Mot de passe"}</Tr></Text>
        <Field label="Mot de passe" value={motDePasse} onChangeText={setMotDePasse} secure autoComplete="new-password" />
        <Field label="Confirmer le mot de passe" value={confirmation} onChangeText={setConfirmation} secure autoComplete="new-password" />

        <Pressable onPress={() => setAccepte((a) => !a)} style={styles.cgu} accessibilityRole="checkbox" accessibilityState={{ checked: accepte }}>
          <Icon name={accepte ? "check-box" : "check-box-outline-blank"} size={22} color={accepte ? colors.otelixRed : colors.white60} />
          <Text style={styles.cguTexte}>
            <Tr>{"Je certifie avoir au moins 18 ans et j'accepte les"}</Tr>{" "}
            <Text style={styles.lien} onPress={() => ouvrir("/createur/conditions")}><Tr>{"Conditions générales d'utilisation du Compte Créateur OTELIX"}</Tr></Text>{" "}
            <Tr>{"et le"}</Tr>{" "}
            <Text style={styles.lien} onPress={() => ouvrir("/createur/reglement")}><Tr>{"règlement du programme de gains"}</Tr></Text>.
          </Text>
        </Pressable>

        {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
        <Button label="Créer mon Compte Créateur" icon="video-library" loading={inscription.isPending} onPress={valider} />
        <Button label="J'ai déjà un compte" variant="secondary" onPress={() => router.replace("/connexion")} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  intro: { color: colors.white70, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20 },
  section: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16, marginTop: 8 },
  modes: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between" },
  aide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  cgu: { flexDirection: "row", gap: 10, alignItems: "flex-start", marginTop: 8 },
  cguTexte: { flex: 1, color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  lien: { color: colors.white, textDecorationLine: "underline", fontFamily: fonts.interMedium },
  erreur: { color: "#FF4D55", fontFamily: fonts.interMedium, fontSize: 13 },
});
