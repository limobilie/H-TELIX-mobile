import { useQuery, useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { ouvrirSessionDepuisLien, type ParamsLienAuth } from "@/lib/lienAuth";
import { supabase } from "@/lib/supabase";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Nouveau mot de passe — port de web/app/auth/reset-password : le lien
 * « mot de passe oublié » (ou d'invitation) reçu par e-mail ouvre la session,
 * puis le voyageur choisit son mot de passe (supabase.auth.updateUser).
 */
export default function NouveauMotDePasseScreen() {
  const params = useLocalSearchParams<ParamsLienAuth>();
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState("");

  const lien = useQuery({
    queryKey: ["lien-auth", "recovery", params.access_token ?? params.token_hash ?? ""],
    retry: false,
    gcTime: 0,
    queryFn: () => ouvrirSessionDepuisLien(params, ["recovery", "invite", "email"]),
  });

  const enregistrer = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.updateUser({ password: motDePasse });
      if (error) throw error;
    },
    onError: () => setErreur(T("Impossible de définir le mot de passe. Réessayez ou redemandez un lien.")),
  });

  const valider = () => {
    setErreur("");
    if (motDePasse.length < 6) return setErreur(T("Le mot de passe doit contenir au moins 6 caractères."));
    if (motDePasse !== confirmation) return setErreur(T("Les mots de passe ne correspondent pas."));
    enregistrer.mutate();
  };

  if (lien.isLoading) return <Loading />;
  if (!lien.data) {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <Message
          icon="link-off"
          title="Lien invalide ou expiré"
          text="Redemandez un lien de réinitialisation."
          actionLabel="Mot de passe oublié"
          onAction={() => router.replace("/mot-de-passe-oublie")}
        />
      </View>
    );
  }
  if (enregistrer.isSuccess) {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <Message icon="check-circle" title="Mot de passe enregistré" text="Vous êtes connecté." actionLabel="Continuer" onAction={() => router.replace("/")} />
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <ScreenHeader title="Nouveau mot de passe" />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.texte}><Tr>{"Choisissez votre nouveau mot de passe (6 caractères minimum)."}</Tr></Text>
        <Field label="Nouveau mot de passe" value={motDePasse} onChangeText={setMotDePasse} secure autoComplete="new-password" />
        <Field label="Confirmation" value={confirmation} onChangeText={setConfirmation} secure autoComplete="new-password" />
        {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
        <Button label="Enregistrer" loading={enregistrer.isPending} onPress={valider} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20 },
  erreur: { color: "#FF4D55", fontFamily: fonts.interMedium, fontSize: 13 },
});
