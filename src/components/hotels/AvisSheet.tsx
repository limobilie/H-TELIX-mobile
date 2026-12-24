import { useT } from "@/providers/LangProvider";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { api, ApiError } from "@/lib/api";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";

const CRITERES = [
  { cle: "rating_proprete", label: "Propreté" },
  { cle: "rating_confort", label: "Confort" },
  { cle: "rating_service", label: "Service" },
  { cle: "rating_qualite_prix", label: "Qualité / prix" },
] as const;

type Cle = (typeof CRITERES)[number]["cle"];

/**
 * Avis sur un séjour terminé — POST /api/client/reviews (le serveur vérifie
 * que la réservation appartient au voyageur et qu'elle est en check_out).
 */
export function AvisSheet({
  visible,
  onClose,
  hotelId,
  hotelNom,
  reservationId,
}: {
  visible: boolean;
  onClose: () => void;
  hotelId: string;
  hotelNom: string;
  reservationId: string;
}) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState(0);
  const [criteres, setCriteres] = useState<Record<Cle, number>>({
    rating_proprete: 0,
    rating_confort: 0,
    rating_service: 0,
    rating_qualite_prix: 0,
  });
  const [titre, setTitre] = useState("");
  const [commentaire, setCommentaire] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);

  const envoyer = useMutation({
    mutationFn: () =>
      api("/api/client/reviews", {
        method: "POST",
        body: {
          hotel_id: hotelId,
          reservation_id: reservationId,
          rating_global: note,
          // Critère non noté : la note globale sert de valeur.
          ...Object.fromEntries(CRITERES.map((c) => [c.cle, criteres[c.cle] || note])),
          titre: titre.trim(),
          commentaire: commentaire.trim(),
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["avis-eligible", hotelId] });
      queryClient.invalidateQueries({ queryKey: ["client", "reviews"] });
      onClose();
      alerte("Merci !", "Votre avis a été publié.");
    },
    onError: (e) => setErreur(e instanceof ApiError ? e.message : "Envoi impossible. Réessayez."),
  });

  const valider = () => {
    setErreur(null);
    if (note < 1) return setErreur("Choisissez une note globale.");
    if (commentaire.trim().length < 3) return setErreur("Écrivez quelques mots sur votre séjour.");
    envoyer.mutate();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Donner mon avis" subtitle={hotelNom} icon="rate-review">
      <Text style={styles.label}><Tr>{"Note globale"}</Tr></Text>
      <Etoiles valeur={note} onChange={setNote} taille={34} />
      {CRITERES.map((c) => (
        <View key={c.cle} style={styles.critere}>
          <Text style={styles.critereLabel}>{c.label}</Text>
          <Etoiles valeur={criteres[c.cle]} onChange={(v) => setCriteres((prev) => ({ ...prev, [c.cle]: v }))} taille={22} />
        </View>
      ))}
      <Field label="Titre (facultatif)" value={titre} onChangeText={setTitre} maxLength={120} />
      <Field label="Votre commentaire" value={commentaire} onChangeText={setCommentaire} multiline maxLength={2000} style={{ minHeight: 90, textAlignVertical: "top" }} />
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
      <Button label="Publier mon avis" onPress={valider} loading={envoyer.isPending} />
    </Sheet>
  );
}

function Etoiles({ valeur, onChange, taille }: { valeur: number; onChange: (v: number) => void; taille: number }) {
  const { T } = useT();
  return (
    <View style={{ flexDirection: "row", gap: 4 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} hitSlop={4} accessibilityLabel={T(n > 1 ? "{n} étoiles" : "{n} étoile", { n })}>
          <Icon name={n <= valeur ? "star" : "star-border"} size={taille} color={n <= valeur ? colors.amber : colors.white50} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  critere: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  critereLabel: { color: colors.white85, fontFamily: fonts.inter, fontSize: 14 },
  erreur: { color: "#fca5a5", fontFamily: fonts.interMedium, fontSize: 13 },
});
