import { router, useLocalSearchParams } from "expo-router";
import { FeedList } from "@/components/feed/FeedList";
import { Loading, Message } from "@/components/ui/States";
import { useFeedQuery } from "@/hooks/queries";
import { estUuid } from "@/lib/liens";

/**
 * Accueil : flux vidéo des établissements et voyageurs (page / du web).
 * ?video=<id> (lien de partage /v/<id>) : le flux s'ouvre sur cette vidéo.
 */
export default function AccueilScreen() {
  const { video } = useLocalSearchParams<{ video?: string }>();
  const videoId = estUuid(video) ? video : null;
  const { data, isLoading, isError, refetch, isRefetching } = useFeedQuery(videoId);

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
      // Nouvelle vidéo partagée : la liste repart du début (sur cette vidéo).
      key={videoId ?? "flux"}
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
