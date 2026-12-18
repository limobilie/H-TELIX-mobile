import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import type { IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { api, ApiError } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

export type GenreDemande = "probleme" | "service";

type Option = { type: string; label: string; icon: IconName; priorite: "basse" | "moyenne" | "haute" };

/** Mêmes catégories que le portail chambre du web (SIGNALEMENT_TYPES), lues par l'écran Conciergerie & support de l'hôtel. */
const PROBLEMES: Option[] = [
  { type: "climatisation", label: "Climatisation", icon: "ac-unit", priorite: "haute" },
  { type: "plomberie", label: "Plomberie / eau", icon: "plumbing", priorite: "haute" },
  { type: "électricité", label: "Électricité", icon: "lightbulb", priorite: "haute" },
  { type: "serrure", label: "Serrure / porte", icon: "lock", priorite: "haute" },
  { type: "tv", label: "TV / Télécommande", icon: "tv", priorite: "moyenne" },
  { type: "wifi", label: "WiFi", icon: "wifi", priorite: "moyenne" },
  { type: "autre", label: "Autre problème", icon: "build", priorite: "moyenne" },
];

const SERVICES: Option[] = [
  { type: "ménage", label: "Ménage de la chambre", icon: "cleaning-services", priorite: "basse" },
  { type: "réveil", label: "Réveil téléphonique", icon: "alarm", priorite: "haute" },
  { type: "spa", label: "Spa & bien-être", icon: "spa", priorite: "moyenne" },
  { type: "pressing", label: "Pressing", icon: "local-laundry-service", priorite: "moyenne" },
  { type: "bagagerie", label: "Bagagerie", icon: "luggage", priorite: "moyenne" },
  { type: "conciergerie", label: "Autre demande", icon: "support-agent", priorite: "moyenne" },
];

/**
 * Demande à l'hôtel pendant le séjour — signaler un problème dans la chambre ou
 * demander un service. POST /api/client/concierge { reservationId } : l'hôtel
 * et la chambre sont lus par le serveur dans le séjour du compte. Le ticket
 * arrive dans « Conciergerie & support » de l'hôtel, comme depuis le portail
 * chambre du web.
 */
export function DemandeHotelSheet({
  genre,
  reservationId,
  onClose,
}: {
  genre: GenreDemande | null;
  reservationId: string;
  onClose: () => void;
}) {
  const { T } = useT();
  const [choix, setChoix] = useState<Option | null>(null);
  const [description, setDescription] = useState("");
  const [heure, setHeure] = useState("");
  const [envoye, setEnvoye] = useState(false);

  const options = genre === "service" ? SERVICES : PROBLEMES;

  const envoi = useMutation({
    mutationFn: () =>
      api("/api/client/concierge", {
        method: "POST",
        body: {
          reservationId,
          type: choix!.type,
          description: description.trim() || choix!.label,
          priorite: choix!.priorite,
          heureSouhaitee: heure.trim() || undefined,
        },
      }),
    onSuccess: () => setEnvoye(true),
  });

  const fermer = () => {
    setChoix(null);
    setDescription("");
    setHeure("");
    setEnvoye(false);
    envoi.reset();
    onClose();
  };

  return (
    <Sheet
      visible={genre !== null}
      onClose={fermer}
      title={genre === "service" ? "Demander un service" : "Signaler un problème"}
      subtitle="Transmis directement à l'équipe de l'hôtel"
      icon={genre === "service" ? "room-service" : "build"}
    >
      {envoye ? (
        <View style={{ gap: 12, alignItems: "center", paddingVertical: 8 }}>
          <Text style={styles.ok}>{T("Votre demande a été transmise à l'équipe de l'établissement.")}</Text>
          <Button label="Fermer" onPress={fermer} style={{ alignSelf: "stretch" }} />
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {options.map((o) => (
            <Choice key={o.type} label={o.label} icon={o.icon} selected={choix?.type === o.type} onPress={() => setChoix(o)} />
          ))}
          {choix ? (
            <>
              <Field
                label={genre === "service" ? "Précisions (facultatif)" : "Décrivez le problème"}
                value={description}
                onChangeText={(v) => setDescription(v.slice(0, 1000))}
                multiline
                style={{ minHeight: 80, textAlignVertical: "top" }}
              />
              {genre === "service" ? <Field label="Heure souhaitée (facultatif)" value={heure} onChangeText={setHeure} placeholder="ex. 07h30" /> : null}
            </>
          ) : null}
          {envoi.isError ? (
            <Text style={styles.erreur}>{envoi.error instanceof ApiError ? envoi.error.message : T("Envoi impossible. Réessayez.")}</Text>
          ) : null}
          <Button
            label="Envoyer à l'hôtel"
            icon="send"
            disabled={!choix || (genre === "probleme" && choix.type === "autre" && description.trim().length < 3)}
            loading={envoi.isPending}
            onPress={() => envoi.mutate()}
          />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  ok: { color: colors.success, fontFamily: fonts.interSemiBold, fontSize: 14, textAlign: "center", lineHeight: 20 },
  erreur: { color: "#FF4D55", fontFamily: fonts.interMedium, fontSize: 13 },
});
