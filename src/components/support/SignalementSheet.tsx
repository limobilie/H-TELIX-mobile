import { useT } from "@/providers/LangProvider";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { api, ApiError } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";

type Categorie = "erreur" | "aide" | "renseignement";

/**
 * Mêmes catégories et questions que web/lib/support/signalement.ts : le
 * serveur n'accepte que ces valeurs exactes.
 */
const CATEGORIES: { id: Categorie; label: string; icon: IconName; description: string; questions: string[] }[] = [
  {
    id: "erreur",
    label: "Erreur",
    icon: "bug-report",
    description: "Quelque chose ne fonctionne pas ou est incorrect.",
    questions: [
      "Une information de ce profil est incorrecte",
      "Une vidéo ou une photo ne s'affiche pas",
      "Un bouton ou une page ne fonctionne pas",
      "Mes points ou mes cadeaux sont incorrects",
      "Un abonnement ou une notification ne fonctionne pas",
      "Autre erreur",
    ],
  },
  {
    id: "aide",
    label: "Aide",
    icon: "support-agent",
    description: "Vous avez besoin d'un coup de main.",
    questions: [
      "Comment publier une vidéo ou une photo ?",
      "Comment réserver un hôtel ?",
      "Comment gratter et utiliser mes cadeaux ?",
      "Comment modifier mon profil ou ma photo ?",
      "Je n'arrive pas à me connecter à mon compte",
      "Autre demande d'aide",
    ],
  },
  {
    id: "renseignement",
    label: "Renseignement",
    icon: "info",
    description: "Vous souhaitez une information.",
    questions: [
      "Comment fonctionnent les points et les cadeaux ?",
      "Comment fonctionne le programme OTELIX Créateur ?",
      "Quels hôtels sont disponibles sur OTELIX ?",
      "Comment inscrire mon hôtel ou devenir partenaire ?",
      "Comment s'abonner à un voyageur ou à un hôtel ?",
      "Autre renseignement",
    ],
  },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * « Signaler » depuis un profil — port de web/components/support/SignalementModal :
 * Erreur / Aide / Renseignement, une question, une précision. Enregistré pour
 * l'équipe OTELIX (POST /api/support/signalement) ; la réponse arrive dans
 * les notifications (ou par e-mail pour un visiteur non connecté).
 */
export function SignalementSheet({ visible, onClose, profileId }: { visible: boolean; onClose: () => void; profileId?: string | null }) {
  const { T } = useT();
  const { session } = useAuth();
  const connecte = Boolean(session);
  const [categorie, setCategorie] = useState<Categorie | null>(null);
  const [question, setQuestion] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [envoye, setEnvoye] = useState(false);


  const courante = CATEGORIES.find((c) => c.id === categorie) ?? null;
  const precisionObligatoire = /^Autre /.test(question);
  const peutEnvoyer =
    Boolean(courante && question) &&
    (!precisionObligatoire || message.trim().length >= 5) &&
    (connecte || EMAIL_RE.test(email.trim()));

  const envoi = useMutation({
    mutationFn: () =>
      api<{ ok: boolean; error?: string }>("/api/support/signalement", {
        method: "POST",
        body: {
          categorie,
          question,
          message: message.trim(),
          profileId: profileId || undefined,
          contactEmail: connecte ? undefined : email.trim(),
          pageUrl: profileId ? `${API_URL}/voyageurs/${profileId}` : "app-mobile",
        },
      }),
    onSuccess: () => setEnvoye(true),
  });

  // Remise à zéro à la fermeture : le tiroir se rouvre toujours au début (comme le web).
  const fermer = () => {
    setCategorie(null);
    setQuestion("");
    setMessage("");
    setEnvoye(false);
    envoi.reset();
    onClose();
  };

  const erreur = envoi.error instanceof ApiError ? envoi.error.message : envoi.error ? "L'envoi a échoué. Réessayez dans un instant." : null;

  return (
    <Sheet
      visible={visible}
      onClose={fermer}
      title={envoye ? "Merci !" : courante ? courante.label : "Signaler"}
      subtitle={envoye ? undefined : courante ? courante.description : "Que souhaitez-vous nous signaler ?"}
      icon="flag"
    >
      {envoye ? (
        <View style={styles.merci}>
          <Icon name="check-circle" size={44} color={colors.success} />
          <Text style={styles.merciTexte}>
            {connecte
              ? T("L'équipe OTELIX vous répondra dans vos notifications dans les meilleurs délais.")
              : T("L'équipe OTELIX vous répondra par e-mail dans les meilleurs délais.")}
          </Text>
          <Button label="Fermer" onPress={fermer} />
        </View>
      ) : !courante ? (
        <View style={{ gap: 10 }}>
          {CATEGORIES.map((c) => (
            <Choice key={c.id} icon={c.icon} label={c.label} detail={c.description} selected={false} onPress={() => setCategorie(c.id)} />
          ))}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {courante.questions.map((q) => (
            <Choice key={q} label={q} selected={question === q} onPress={() => setQuestion(q)} />
          ))}
          <Field
            label={precisionObligatoire ? "Décrivez votre demande (obligatoire)" : "Précisions (facultatif)"}
            placeholder="Expliquez-nous en quelques mots…"
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={2000}
            style={{ minHeight: 90, textAlignVertical: "top" }}
          />
          {!connecte ? (
            <Field
              label="Votre e-mail (pour vous répondre)"
              placeholder="vous@exemple.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
          ) : null}
          {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
          <Button label="Envoyer à OTELIX" icon="send" loading={envoi.isPending} disabled={!peutEnvoyer} onPress={() => envoi.mutate()} />
          <Button
            label="Changer de type"
            variant="secondary"
            onPress={() => {
              setCategorie(null);
              setQuestion("");
              envoi.reset();
            }}
          />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  merci: { alignItems: "center", gap: 14, paddingVertical: 12 },
  merciTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 14, textAlign: "center", lineHeight: 20 },
  erreur: { color: colors.likeRed, fontFamily: fonts.interMedium, fontSize: 13 },
});
