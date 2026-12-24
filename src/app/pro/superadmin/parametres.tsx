import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { DoubleAuthentification } from "@/components/superadmin/DoubleAuthentification";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Paramètres du compte Super Admin — portage de web/app/superadmin/parametres :
 * changement du mot de passe (mot de passe actuel vérifié) et déconnexion.
 */
export default function SuperadminParametres() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const { signOut } = useAuth();
  const [actuel, setActuel] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [retour, setRetour] = useState<{ ok: boolean; texte: string } | null>(null);

  const regles = [
    { ok: nouveau.length >= 8, libelle: "8 caractères minimum" },
    { ok: /[A-Z]/.test(nouveau), libelle: "Une majuscule" },
    { ok: /[0-9]/.test(nouveau), libelle: "Un chiffre" },
    { ok: nouveau.length > 0 && nouveau === confirmation, libelle: "Mots de passe identiques" },
  ];

  const modifier = async () => {
    setRetour(null);
    if (!actuel || !nouveau || !confirmation) return setRetour({ ok: false, texte: T("Remplissez tous les champs.") });
    if (nouveau.length < 8) return setRetour({ ok: false, texte: T("Minimum 8 caractères.") });
    if (nouveau !== confirmation) return setRetour({ ok: false, texte: T("Les mots de passe ne correspondent pas.") });
    setOccupe(true);
    try {
      const { data } = await supabase.auth.getUser();
      const email = data.user?.email;
      if (!email) return setRetour({ ok: false, texte: T("Session expirée.") });
      // Vérifie le mot de passe actuel avant de le changer (comme le web).
      const { error: erreurConnexion } = await supabase.auth.signInWithPassword({ email, password: actuel });
      if (erreurConnexion) return setRetour({ ok: false, texte: T("Mot de passe actuel incorrect.") });
      const { error } = await supabase.auth.updateUser({ password: nouveau });
      if (error) return setRetour({ ok: false, texte: error.message });
      setRetour({ ok: true, texte: T("Mot de passe modifié avec succès !") });
      setActuel("");
      setNouveau("");
      setConfirmation("");
    } finally {
      setOccupe(false);
    }
  };

  const deconnecter = () =>
    alerte("Se déconnecter", "Fermer votre session Super Admin ?", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Se déconnecter",
        style: "destructive",
        onPress: async () => {
          await signOut();
          router.replace("/connexion" as never);
        },
      },
    ]);

  return (
    <EcranSuperadmin titre="Paramètres" chargement={false} erreur={null} onReessayer={() => {}}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}>
        <View>
          <Text style={styles.h1}><Tr>{"Paramètres du compte"}</Tr></Text>
          <Text style={styles.sous}><Tr>{"Gérez votre compte Super Admin OTELIX"}</Tr></Text>
        </View>

        <Section titre="Changer le mot de passe" icone="lock-reset">
          <Field label={T("Mot de passe actuel")} secure value={actuel} onChangeText={setActuel} placeholder="••••••••" />
          <Field label={T("Nouveau mot de passe")} secure value={nouveau} onChangeText={setNouveau} placeholder={T("Minimum 8 caractères")} />
          <Field label={T("Confirmer le mot de passe")} secure value={confirmation} onChangeText={setConfirmation} placeholder={T("Répétez")} />
          <View style={styles.regles}>
            {regles.map((r) => (
              <View key={r.libelle} style={styles.regle}>
                <Icon name={r.ok ? "check-circle" : "radio-button-unchecked"} size={16} color={r.ok ? "#10B981" : colors.white50} />
                <Text style={[styles.regleTexte, r.ok && { color: "#10B981" }]}><Tr>{r.libelle}</Tr></Text>
              </View>
            ))}
          </View>
          {retour ? (
            <View style={[styles.retour, retour.ok ? styles.retourOk : styles.retourErreur]}>
              <Icon name={retour.ok ? "check-circle" : "error"} size={18} color={retour.ok ? "#10B981" : colors.error} />
              <Text style={[styles.retourTexte, { color: retour.ok ? "#6EE7B7" : "#FCA5A5" }]}>{retour.texte}</Text>
            </View>
          ) : null}
          <Button label={occupe ? "Modification…" : "Modifier le mot de passe"} icon="lock-reset" loading={occupe} onPress={modifier} />
        </Section>

        <SectionDoubleAuth />

        <Section titre="Zone de danger" icone="warning">
          <View style={styles.danger}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.dangerTitre]}><Tr>{"Se déconnecter"}</Tr></Text>
              <Text style={styles.sous}><Tr>{"Fermer votre session Super Admin"}</Tr></Text>
            </View>
          </View>
          <Button label="Se déconnecter" icon="logout" onPress={deconnecter} style={{ backgroundColor: colors.error }} />
        </Section>
      </ScrollView>
    </EcranSuperadmin>
  );
}

/**
 * Double authentification — portage de la section du web : état, activation
 * (écran de 2FA de l'appli au prochain chargement) et désactivation, qui exige
 * un code valide de l'application d'authentification.
 */
function SectionDoubleAuth() {
  const { T } = useT();
  const [etat, setEtat] = useState<"chargement" | "active" | "inactive" | "activation" | "erreur">("chargement");
  const [obligatoire, setObligatoire] = useState(false);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [retour, setRetour] = useState<{ ok: boolean; texte: string } | null>(null);

  const [version, setVersion] = useState(0);
  // Activation réussie (session aal2) : relit l'état.
  const apresActivation = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let actif = true;
    (async () => {
      const [{ data, error }, regle] = await Promise.all([
        supabase.auth.mfa.listFactors(),
        api<{ obligatoire: boolean }>("/api/superadmin/mfa").catch(() => null),
      ]);
      if (!actif) return;
      setObligatoire(regle?.obligatoire === true);
      if (error) { setEtat("erreur"); setRetour({ ok: false, texte: error.message }); return; }
      const verifie = data?.totp?.find((f) => f.status === "verified");
      setFactorId(verifie?.id ?? null);
      setEtat(verifie ? "active" : "inactive");
    })();
    return () => { actif = false; };
  }, [version]);

  const executer = async () => {
    if (!factorId) return;
    setOccupe(true);
    try {
      const { error: errCode } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      if (errCode) { setCode(""); return setRetour({ ok: false, texte: T("Code incorrect ou expiré. Réessayez avec le code affiché maintenant.") }); }
      const { data } = await supabase.auth.mfa.listFactors();
      for (const f of data?.all ?? []) {
        const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
        if (error) return setRetour({ ok: false, texte: error.message });
      }
      await supabase.auth.refreshSession();
      setFactorId(null);
      setCode("");
      setEtat("inactive");
      setRetour({ ok: true, texte: T("Double authentification désactivée.") });
    } finally {
      setOccupe(false);
    }
  };

  const desactiver = () => {
    setRetour(null);
    if (!/^\d{6}$/.test(code)) return setRetour({ ok: false, texte: T("Saisissez le code à 6 chiffres affiché dans votre application.") });
    alerte("Désactiver la double authentification ?", "Le back-office ne sera plus protégé que par votre mot de passe.", [
      { text: "Annuler", style: "cancel" },
      { text: "Désactiver", style: "destructive", onPress: () => { executer(); } },
    ]);
  };

  return (
    <Section titre="Double authentification" icone="shield">
      {etat === "chargement" ? <ActivityIndicator color={colors.white} /> : null}
      {etat === "inactive" ? (
        <>
          <Text style={styles.sous}><Tr>{"Désactivée : le back-office est protégé uniquement par votre mot de passe."}</Tr></Text>
          <Button label="Activer" icon="shield" onPress={() => { setRetour(null); setEtat("activation"); }} />
        </>
      ) : null}
      {etat === "activation" ? <DoubleAuthentification onValide={apresActivation} /> : null}
      {etat === "active" ? (
        <>
          <View style={styles.regle}>
            <Icon name="verified-user" size={18} color="#10B981" />
            <Text style={[styles.regleTexte, { color: "#10B981", flex: 1 }]}><Tr>{"Activée : un code de votre application est demandé à chaque connexion."}</Tr></Text>
          </View>
          {obligatoire ? (
            <Text style={styles.sous}><Tr>{"Elle est obligatoire pour les superadmins sur cette installation : elle ne peut pas être désactivée."}</Tr></Text>
          ) : (
            <View style={[styles.danger, { flexDirection: "column", alignItems: "stretch", gap: 10 }]}>
              <Text style={styles.sous}><Tr>{"Pour la désactiver, saisissez le code à 6 chiffres affiché maintenant dans votre application d'authentification."}</Tr></Text>
              <TextInput
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                placeholder="123456"
                placeholderTextColor={colors.white50}
                style={styles.code}
              />
              <Button label={occupe ? "Désactivation…" : "Désactiver la double authentification"} icon="remove-moderator" loading={occupe}
                disabled={code.length !== 6} onPress={desactiver} style={{ backgroundColor: colors.error }} />
            </View>
          )}
        </>
      ) : null}
      {retour ? (
        <View style={[styles.retour, retour.ok ? styles.retourOk : styles.retourErreur]}>
          <Icon name={retour.ok ? "check-circle" : "error"} size={18} color={retour.ok ? "#10B981" : colors.error} />
          <Text style={[styles.retourTexte, { color: retour.ok ? "#6EE7B7" : "#FCA5A5" }]}>{retour.texte}</Text>
        </View>
      ) : null}
    </Section>
  );
}

function Section({ titre, icone, children }: { titre: string; icone: IconName; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionEntete}>
        <Icon name={icone} size={22} color="#3B6FD9" />
        <Text style={styles.sectionTitre}><Tr>{titre}</Tr></Text>
      </View>
      <View style={{ gap: 14 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, marginTop: 2 },
  section: { gap: 14, padding: 16, borderRadius: 18, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  sectionEntete: { flexDirection: "row", alignItems: "center", gap: 10 },
  sectionTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 17 },
  regles: { flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.white08 },
  regle: { flexBasis: "46%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  regleTexte: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  retour: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 12, borderWidth: 1 },
  retourOk: { backgroundColor: "rgba(16,185,129,0.1)", borderColor: "rgba(16,185,129,0.25)" },
  retourErreur: { backgroundColor: "rgba(186,26,26,0.1)", borderColor: "rgba(186,26,26,0.25)" },
  retourTexte: { flex: 1, fontFamily: fonts.interMedium, fontSize: 13 },
  code: { color: colors.white, fontFamily: fonts.interBold, fontSize: 22, letterSpacing: 6, textAlign: "center", paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.white08 },
  danger: { flexDirection: "row", alignItems: "center", padding: 12, borderRadius: 12, backgroundColor: "rgba(186,26,26,0.06)", borderWidth: 1, borderColor: "rgba(186,26,26,0.25)" },
  dangerTitre: { color: colors.error, fontFamily: fonts.interSemiBold, fontSize: 14 },
});
