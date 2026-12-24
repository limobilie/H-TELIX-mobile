import { useT } from "@/providers/LangProvider";
import { useState } from "react";
import { StyleSheet, Text, TextInput } from "react-native";
import { api, ApiError } from "@/lib/api";
import { colors, fonts } from "@/theme";
import { Button } from "../ui/Button";
import { Choice } from "../ui/Choice";
import { Sheet } from "../ui/Sheet";
import { Tr } from "@/components/ui/Tr";

/** Motifs de web/components/feed/ReportModal.tsx. */
const MOTIFS = [
  { value: "inapproprie", label: "Contenu inapproprié ou offensant" },
  { value: "trompeur", label: "Informations trompeuses ou mensongères" },
  { value: "spam", label: "Spam, publicité non autorisée" },
  { value: "droits_auteur", label: "Violation de droits d’auteur" },
  { value: "autre", label: "Autre motif" },
] as const;

/**
 * Signalement d'un contenu — port de ReportModal (POST /api/reports, ouvert
 * aux visiteurs non connectés, limité côté serveur).
 */
export function ReportSheet({
  visible,
  onClose,
  contentType,
  contentId,
  hotelId,
}: {
  visible: boolean;
  onClose: () => void;
  contentType: "video" | "comment" | "hotel";
  contentId: string;
  hotelId?: string | null;
}) {
  const { T } = useT();
  const [motif, setMotif] = useState<string>("inapproprie");
  const [details, setDetails] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState(false);

  const fermer = () => {
    setEnvoye(false);
    setErreur(null);
    setDetails("");
    onClose();
  };

  const envoyer = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      await api("/api/reports", {
        method: "POST",
        body: { content_type: contentType, content_id: contentId, hotel_id: hotelId || null, motif, details },
      });
      setEnvoye(true);
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : "Impossible d’envoyer le signalement.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={fermer} title="Signaler ce contenu" icon="flag">
      {envoye ? (
        <>
          <Text style={styles.ok}>
            <Tr>{"Signalement enregistré. Notre équipe de modération l’examinera dans les plus brefs délais."}</Tr></Text>
          <Button label="Fermer" onPress={fermer} variant="secondary" />
        </>
      ) : (
        <>
          <Text style={styles.label}><Tr>{"MOTIF DU SIGNALEMENT"}</Tr></Text>
          {MOTIFS.map((m) => (
            <Choice key={m.value} label={m.label} selected={motif === m.value} onPress={() => setMotif(m.value)} />
          ))}
          <Text style={styles.label}><Tr>{"PRÉCISIONS (FACULTATIF)"}</Tr></Text>
          <TextInput
            value={details}
            onChangeText={setDetails}
            multiline
            maxLength={1000}
            placeholder={T("Décrivez brièvement le problème constaté...")}
            placeholderTextColor={colors.white50}
            style={styles.input}
          />
          {erreur ? <Text style={styles.err}>{erreur}</Text> : null}
          <Button label="Envoyer le signalement" icon="flag" onPress={envoyer} loading={envoi} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 11, letterSpacing: 1 },
  input: {
    minHeight: 84,
    textAlignVertical: "top",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.white10,
    backgroundColor: colors.background,
    color: colors.white,
    fontFamily: fonts.inter,
    fontSize: 14,
  },
  err: { color: "#fca5a5", fontFamily: fonts.inter, fontSize: 13 },
  ok: { color: colors.white85, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20 },
});
