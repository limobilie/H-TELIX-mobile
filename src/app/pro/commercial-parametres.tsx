import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { OPERATEURS, useActionsCommercial, useTableauCommercial } from "@/hooks/commercial";
import { alerte } from "@/lib/alerte";
import { useAuth } from "@/providers/AuthProvider";
import { colors } from "@/theme";

type Retour = { type: "ok" | "erreur"; texte: string } | null;
const texteErreur = (e: unknown) => (e instanceof Error ? e.message : "Une erreur est survenue.");

/**
 * Paramètres du commercial (web/app/commercial/parametres) : numéro, email,
 * code PIN et opérateur mobile money — chaque changement sensible demande le
 * PIN actuel, vérifié par le serveur. Accès au support OTELIX.
 */
export default function ParametresCommercialScreen() {
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const tableau = useTableauCommercial();
  const actions = useActionsCommercial();
  const p = tableau.data?.profile;

  const [telephone, setTelephone] = useState<string | null>(null);
  const [pinTel, setPinTel] = useState("");
  const [retourTel, setRetourTel] = useState<Retour>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [pinEmail, setPinEmail] = useState("");
  const [retourEmail, setRetourEmail] = useState<Retour>(null);
  const [ancienPin, setAncienPin] = useState("");
  const [nouveauPin, setNouveauPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [retourPin, setRetourPin] = useState<Retour>(null);

  if (tableau.isLoading || !p) return <Loading />;
  const valeurTel = telephone ?? p.telephone ?? "";
  const valeurEmail = email ?? p.email ?? "";

  const majTelephone = () =>
    actions.telephone.mutate(
      { nouveauTelephone: valeurTel.trim(), pin: pinTel },
      {
        onSuccess: () => { setRetourTel({ type: "ok", texte: "Numéro mis à jour." }); setPinTel(""); },
        onError: (e) => setRetourTel({ type: "erreur", texte: texteErreur(e) }),
      },
    );

  const majEmail = () =>
    actions.email.mutate(
      // Le PIN n'est exigé que pour remplacer une adresse existante (route du site).
      { email: valeurEmail.trim(), pin: p.email ? pinEmail : undefined },
      {
        onSuccess: () => { setRetourEmail({ type: "ok", texte: "Email mis à jour." }); setPinEmail(""); },
        onError: (e) => setRetourEmail({ type: "erreur", texte: texteErreur(e) }),
      },
    );

  const majPin = () => {
    if (nouveauPin !== confirmation) { setRetourPin({ type: "erreur", texte: "Les deux codes PIN ne correspondent pas." }); return; }
    actions.pin.mutate(
      { ancienPin, nouveauPin },
      {
        onSuccess: () => { setRetourPin({ type: "ok", texte: "Code PIN mis à jour." }); setAncienPin(""); setNouveauPin(""); setConfirmation(""); },
        onError: (e) => setRetourPin({ type: "erreur", texte: texteErreur(e) }),
      },
    );
  };

  const deconnexion = () =>
    alerte("Se déconnecter ?", undefined, [
      { text: "Annuler", style: "cancel" },
      { text: "Se déconnecter", style: "destructive", onPress: async () => { await signOut(); router.replace("/"); } },
    ]);

  return (
    <View style={styles.root}>
      <ScreenHeader title="Paramètres" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        <Bloc titre="Numéro de téléphone" retour={retourTel}>
          <Field label="Nouveau numéro" value={valeurTel} onChangeText={setTelephone} keyboardType="phone-pad" />
          <Field label="Code PIN actuel (confirmation)" value={pinTel} onChangeText={setPinTel} secure keyboardType="number-pad" maxLength={4} />
          <Button label="Enregistrer" loading={actions.telephone.isPending} disabled={!valeurTel.trim() || pinTel.length !== 4} onPress={majTelephone} />
        </Bloc>

        <Bloc titre="Adresse email" sousTitre="Utilisée pour récupérer votre PIN en cas d'oubli." retour={retourEmail}>
          <Field label="Nouvelle adresse email" value={valeurEmail} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          {p.email ? <Field label="Code PIN actuel (confirmation)" value={pinEmail} onChangeText={setPinEmail} secure keyboardType="number-pad" maxLength={4} /> : null}
          <Button label="Enregistrer" loading={actions.email.isPending} disabled={!valeurEmail.trim() || (Boolean(p.email) && pinEmail.length !== 4)} onPress={majEmail} />
        </Bloc>

        <Bloc titre="Code PIN" retour={retourPin}>
          <Field label="Code PIN actuel" value={ancienPin} onChangeText={setAncienPin} secure keyboardType="number-pad" maxLength={4} />
          <Field label="Nouveau code PIN" value={nouveauPin} onChangeText={setNouveauPin} secure keyboardType="number-pad" maxLength={4} />
          <Field label="Confirmer le nouveau code PIN" value={confirmation} onChangeText={setConfirmation} secure keyboardType="number-pad" maxLength={4} />
          <Button label="Enregistrer" loading={actions.pin.isPending} disabled={ancienPin.length !== 4 || nouveauPin.length !== 4 || confirmation.length !== 4} onPress={majPin} />
        </Bloc>

        <Bloc titre="Opérateur mobile money" sousTitre="Reçoit vos commissions">
          {OPERATEURS.map((o) => (
            <Choice
              key={o.value}
              brut
              label={o.label}
              selected={p.operateur_paiement === o.value}
              disabled={actions.operateur.isPending}
              onPress={() => actions.operateur.mutate(o.value, { onError: (e) => alerte("Action impossible", texteErreur(e)) })}
            />
          ))}
        </Bloc>

        <Bloc titre="Assistance OTELIX" sousTitre="Un problème ? Contactez l'équipe OTELIX.">
          <Button label="Mes tickets d'assistance" icon="support-agent" variant="secondary" onPress={() => router.push("/pro/support" as never)} />
        </Bloc>

        <Button label="Déconnexion" icon="logout" variant="secondary" onPress={deconnexion} />
      </ScrollView>
    </View>
  );
}

function Bloc({ titre, sousTitre, retour, children }: { titre: string; sousTitre?: string; retour?: Retour; children: React.ReactNode }) {
  return (
    <View style={[stylesPro.carte, { gap: 10 }]}>
      <Text style={stylesPro.section}><Tr>{titre}</Tr></Text>
      {sousTitre ? <Text style={stylesPro.petit}><Tr>{sousTitre}</Tr></Text> : null}
      {children}
      {retour ? <Text style={{ color: retour.type === "ok" ? colors.success : "#fca5a5" }}><Tr>{retour.texte}</Tr></Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
});
