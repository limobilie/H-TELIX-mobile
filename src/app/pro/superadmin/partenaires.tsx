import { GestionPartenaires } from "@/components/gestion/Partenaires";
import { EcranSuperadmin } from "@/components/superadmin/Commun";

/** Partenaires — web/app/superadmin/partenaires (suppression autorisée). */
export default function SuperadminPartenaires() {
  return <GestionPartenaires Enveloppe={EcranSuperadmin} peutSupprimer />;
}
