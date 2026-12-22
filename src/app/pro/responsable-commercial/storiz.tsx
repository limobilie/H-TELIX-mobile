import { CatalogueStoriz } from "@/components/gestion/Catalogues";
import { EcranRC } from "@/components/responsable-commercial/Commun";

/** Boutique STORIZ — web/app/responsable-commercial/(protege)/storiz. */
export default function StorizRC() {
  return <CatalogueStoriz Enveloppe={EcranRC} lienPublier="/publier?source=storiz&origin=responsable-commercial" />;
}
