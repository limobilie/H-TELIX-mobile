import { CatalogueOtelix } from "@/components/gestion/Catalogues";
import { EcranRC } from "@/components/responsable-commercial/Commun";

/** OTELIX Officiel — web/app/responsable-commercial/(protege)/otelix. */
export default function OtelixRC() {
  return <CatalogueOtelix Enveloppe={EcranRC} lienPublier="/publier?source=otelix&origin=responsable-commercial" />;
}
