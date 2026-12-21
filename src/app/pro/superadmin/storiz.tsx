import { CatalogueStoriz } from "@/components/gestion/Catalogues";
import { EcranSuperadmin } from "@/components/superadmin/Commun";

/** Storiz — web/app/superadmin/storiz (StorizManager) ; publication au nom de Storiz. */
export default function SuperadminStoriz() {
  return <CatalogueStoriz Enveloppe={EcranSuperadmin} lienPublier="/publier?source=storiz" />;
}
