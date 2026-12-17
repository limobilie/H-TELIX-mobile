import { router } from "expo-router";
import { FeedList } from "@/components/feed/FeedList";
import { Loading, Message } from "@/components/ui/States";
import { useReelQuery } from "@/hooks/queries";
import { useAuth } from "@/providers/AuthProvider";

/** Réel : nouvelles vidéos des comptes suivis (page /reel du web). */
export default function ReelScreen() {
  const { session } = useAuth();
  const { data, isLoading, isError, refetch, isRefetching } = useReelQuery();

  if (!session) {
    return (
      <Message
        icon="slow-motion-video"
        title="Votre Réel"
        text="Connectez-vous pour retrouver les vidéos des comptes que vous suivez."
        actionLabel="Se connecter"
        onAction={() => router.push("/connexion")}
      />
    );
  }
  if (isLoading) return <Loading />;
  if (isError) {
    return <Message icon="wifi-off" title="Réel indisponible" actionLabel="Réessayer" onAction={() => refetch()} />;
  }

  return (
    <FeedList
      items={data?.items ?? []}
      refreshing={isRefetching}
      onRefresh={() => { refetch(); }}
      empty={
        <Message
          icon="people"
          title={data?.subscriptionsCount ? "Pas de nouvelle vidéo" : "Aucun abonnement"}
          text={
            data?.subscriptionsCount
              ? "Les comptes que vous suivez n'ont rien publié récemment."
              : "Abonnez-vous à des hôtels ou des voyageurs avec le « + » sur leurs vidéos."
          }
          actionLabel="Explorer le flux"
          onAction={() => router.push("/")}
        />
      }
    />
  );
}
