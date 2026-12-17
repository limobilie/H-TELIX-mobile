import { router } from "expo-router";
import { FeedList } from "@/components/feed/FeedList";
import { Loading, Message } from "@/components/ui/States";
import { useFeedQuery } from "@/hooks/queries";

/** Accueil : flux vidéo des établissements et voyageurs (page / du web). */
export default function AccueilScreen() {
  const { data, isLoading, isError, refetch, isRefetching } = useFeedQuery();

  if (isLoading) return <Loading />;
  if (isError) {
    return (
      <Message
        icon="wifi-off"
        title="Flux indisponible"
        text="Impossible de charger les vidéos. Vérifiez votre connexion."
        actionLabel="Réessayer"
        onAction={() => refetch()}
      />
    );
  }

  return (
    <FeedList
      items={data ?? []}
      refreshing={isRefetching}
      onRefresh={() => { refetch(); }}
      empty={
        <Message
          icon="video-library"
          title="Aucune vidéo pour le moment"
          text="Découvrez les établissements en attendant."
          actionLabel="Voir les hôtels"
          onAction={() => router.push("/hotels")}
        />
      }
    />
  );
}
