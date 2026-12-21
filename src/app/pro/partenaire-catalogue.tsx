import { View } from "react-native";
import { CatalogueImmobilier, CatalogueOtelix, CatalogueStoriz } from "@/components/gestion/Catalogues";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { useTableauPartenaire } from "@/hooks/partenaire";
import { colors } from "@/theme";

/**
 * Catalogue partenaire (web/app/partenaire/catalogue) : selon le compte,
 * boutique Storiz, biens Limobilié ou vidéos officielles OTELIX.
 */
export default function CatalogueScreen() {
  const tableau = useTableauPartenaire();
  const type = tableau.data?.typeCatalogue;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Mon Catalogue" />
      {tableau.isLoading ? (
        <Loading />
      ) : tableau.isError || !type ? (
        <Message icon="cloud-off" title="Chargement impossible" text="Vérifiez votre connexion." actionLabel="Réessayer" onAction={() => { tableau.refetch(); }} />
      ) : type === "storiz" ? (
        <CatalogueStoriz />
      ) : type === "immobilier" ? (
        <CatalogueImmobilier />
      ) : type === "otelix" ? (
        <CatalogueOtelix />
      ) : (
        <Message icon="inventory" title="Aucun catalogue" text="Aucun catalogue disponible pour ce compte partenaire." />
      )}
    </View>
  );
}
