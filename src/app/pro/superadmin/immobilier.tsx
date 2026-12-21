import { CatalogueImmobilier } from "@/components/gestion/Catalogues";
import { EcranSuperadmin } from "@/components/superadmin/Commun";

/** Immobilier — Limobilié : web/app/superadmin/immobilier (ImmobilierManager). */
export default function SuperadminImmobilier() {
  return <CatalogueImmobilier Enveloppe={EcranSuperadmin} />;
}
