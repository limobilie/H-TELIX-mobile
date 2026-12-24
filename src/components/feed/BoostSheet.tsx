import { useT } from "@/providers/LangProvider";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { api, ApiError } from "@/lib/api";
import { MESSAGES_PAIEMENT, ouvrirPaiement, type IssuePaiement } from "@/lib/paiement";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Button } from "../ui/Button";
import { Choice } from "../ui/Choice";
import { Sheet } from "../ui/Sheet";
import { Tr } from "@/components/ui/Tr";

/**
 * Boost d'une vidéo de voyageur — port de VideoBoostModal (formule
 * « BOOST Voyageur », 10 000 FCFA / 30 jours). Le serveur
 * (/api/feed/boost) revérifie que la vidéo est bien à l'utilisateur, refuse
 * les vidéos du programme Créateur, et n'active le boost qu'après la
 * confirmation du paiement par Jèko.
 */
export function BoostSheet({
  visible,
  onClose,
  videoUrl,
  hotelId,
  etablissement = false,
}: {
  visible: boolean;
  onClose: () => void;
  videoUrl: string;
  hotelId?: string | null;
  /** Vidéo d'un établissement ou d'un partenaire : formule « BOOST Établissement » (hotel_50k), comme VideoBoostModal. */
  etablissement?: boolean;
}) {
  const { T } = useT();
  const formule = etablissement
    ? { type: "hotel_50k", icone: "apartment" as const, libelle: "BOOST Établissement", detail: "Ciblage géographique ville/pays + priorité haute · 30 jours", prix: "50 000 FCFA" }
    : { type: "client_10k", icone: "person" as const, libelle: "BOOST Voyageur", detail: "Vues illimitées + suggestions personnalisées · 30 jours", prix: "10 000 FCFA" };
  const { session } = useAuth();
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [issue, setIssue] = useState<IssuePaiement | null>(null);

  const fermer = () => {
    setIssue(null);
    setErreur(null);
    onClose();
  };

  const payer = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      const meta = session?.user?.user_metadata as { prenom?: string; nom?: string } | undefined;
      const res = await api<{ checkoutUrl?: string }>("/api/feed/boost", {
        method: "POST",
        body: {
          videoUrl,
          hotelId: hotelId || undefined,
          typeBoost: formule.type,
          payerEmail: session?.user?.email ?? "",
          payerNom: [meta?.prenom, meta?.nom].filter(Boolean).join(" "),
          checkout: true,
          retour_app: true,
        },
      });
      if (!res.checkoutUrl) throw new Error("Paiement indisponible. Réessayez.");
      setIssue(await ouvrirPaiement(res.checkoutUrl));
    } catch (e) {
      setErreur(e instanceof ApiError || e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={fermer}
      title="Booster cette vidéo"
      subtitle="Dépassez la limite des 20 vues et maximisez votre visibilité"
      icon="rocket-launch"
    >
      {issue ? (
        <>
          <Text style={styles.msg}>
            {issue === "paye" ? T("Votre vidéo sera boostée pour 30 jours dès la confirmation du paiement.") : MESSAGES_PAIEMENT[issue]}
          </Text>
          <Button label="Fermer" onPress={fermer} variant="secondary" />
        </>
      ) : (
        <>
          <Choice
            icon={formule.icone}
            label={formule.libelle}
            detail={formule.detail}
            right={formule.prix}
            selected
            onPress={() => {}}
          />
          <Text style={styles.note}>
            <Tr>{"Paiement sécurisé par Jèko : Wave, Orange Money, MTN MoMo, Moov Money, Djamo."}</Tr></Text>
          {erreur ? <Text style={styles.err}>{erreur}</Text> : null}
          <Button label={`Payer ${formule.prix}`} icon="lock" onPress={payer} loading={envoi} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  err: { color: "#fca5a5", fontFamily: fonts.inter, fontSize: 13 },
  msg: { color: colors.white85, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20 },
});
