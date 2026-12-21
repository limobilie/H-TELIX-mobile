import { CatalogueOtelix } from "@/components/gestion/Catalogues";
import { EcranSuperadmin } from "@/components/superadmin/Commun";

/** Vidéos officielles OTELIX — web/app/superadmin/otelix ; publication au nom d'OTELIX. */
export default function SuperadminOtelix() {
  return <CatalogueOtelix Enveloppe={EcranSuperadmin} lienPublier="/publier?source=otelix" />;
}
