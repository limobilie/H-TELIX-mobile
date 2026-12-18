import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { ouvrirSessionDepuisLien, type ParamsLienAuth } from "@/lib/lienAuth";
import { colors } from "@/theme";

/**
 * Confirmation de l'adresse e-mail — port de web/app/auth/verification-email :
 * le lien reçu après l'inscription valide l'adresse et ouvre la session.
 */
export default function EmailVerifieScreen() {
  const params = useLocalSearchParams<ParamsLienAuth>();
  const lien = useQuery({
    queryKey: ["lien-auth", "signup", params.access_token ?? params.token_hash ?? ""],
    retry: false,
    gcTime: 0,
    queryFn: () => ouvrirSessionDepuisLien(params, ["signup", "email"]),
  });

  if (lien.isLoading) return <Loading />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader />
      {lien.data ? (
        <Message icon="mark-email-read" title="Adresse e-mail confirmée" text="Bienvenue sur OTELIX !" actionLabel="Continuer" onAction={() => router.replace("/")} />
      ) : (
        <Message
          icon="link-off"
          title="Lien invalide ou expiré"
          text="Connectez-vous : si votre adresse n'est pas encore confirmée, un nouveau lien pourra vous être envoyé."
          actionLabel="Se connecter"
          onAction={() => router.replace("/connexion")}
        />
      )}
    </View>
  );
}
