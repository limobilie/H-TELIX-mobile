import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";

/**
 * Suppression définitive du compte (exigée par l'App Store et Google Play) :
 * POST /api/compte/supprimer, après saisie du mot de passe et du mot
 * SUPPRIMER — mêmes règles que le site (web/components/auth/SuppressionCompte).
 * Le serveur refuse les comptes professionnels, les créateurs et les comptes
 * avec un séjour à venir ou en cours, avec un message affiché ici.
 */
export function SuppressionCompteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  const [motdepasse, setMotdepasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const fermer = () => {
    if (enCours) return;
    setMotdepasse("");
    setConfirmation("");
    setErreur(null);
    onClose();
  };

  const supprimer = async () => {
    setErreur(null);
    setEnCours(true);
    try {
      await api("/api/compte/supprimer", { method: "POST", body: { motdepasse, confirmation } });
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : "La suppression n'a pas pu aboutir.");
      setEnCours(false);
      return;
    }
    // Compte supprimé côté serveur : session locale et cache vidés.
    await signOut().catch(() => {});
    queryClient.clear();
    setEnCours(false);
    onClose();
    router.replace("/");
    alerte("Compte supprimé", "Votre compte OTELIX a été supprimé.");
  };

  const pret = motdepasse.length > 0 && confirmation.trim().toUpperCase() === "SUPPRIMER";

  return (
    <Sheet visible={visible} onClose={fermer} title="Supprimer mon compte" subtitle="Action définitive" icon="delete-forever">
      <View style={{ gap: 6 }}>
        <Text style={styles.texte}><Tr>{"Seront effacés :"}</Tr></Text>
        <Text style={styles.puce}><Tr>{"• votre profil, vos photos et vos publications ;"}</Tr></Text>
        <Text style={styles.puce}><Tr>{"• vos abonnements, favoris, likes et commentaires ;"}</Tr></Text>
        <Text style={styles.puce}><Tr>{"• vos points bonus et cadeaux non utilisés."}</Tr></Text>
        <Text style={styles.note}>
          <Tr>{"Les hôtels conservent les fiches de vos séjours passés, sans lien avec votre compte, pour leurs obligations légales."}</Tr></Text>
      </View>
      <Field label="Mot de passe" secure value={motdepasse} onChangeText={setMotdepasse} autoCapitalize="none" autoComplete="current-password" />
      <Field label="Saisissez SUPPRIMER pour confirmer" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} />
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
      <Button label="Supprimer définitivement" icon="delete-forever" onPress={supprimer} loading={enCours} disabled={!pret} />
      <Button label="Annuler" variant="secondary" onPress={fermer} disabled={enCours} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  texte: { color: colors.white85, fontFamily: fonts.interMedium, fontSize: 14 },
  puce: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  note: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, lineHeight: 17, marginTop: 4 },
  erreur: { color: "#fca5a5", fontFamily: fonts.interMedium, fontSize: 13 },
});
