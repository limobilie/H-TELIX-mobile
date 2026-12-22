import { CatalogueImmobilier } from "@/components/gestion/Catalogues";
import { EcranRC } from "@/components/responsable-commercial/Commun";

/** Immobilier — web/app/responsable-commercial/(protege)/immobilier (sans suppression). */
export default function ImmobilierRC() {
  return <CatalogueImmobilier Enveloppe={EcranRC} peutSupprimer={false} />;
}
