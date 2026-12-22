import { GestionPartenaires } from "@/components/gestion/Partenaires";
import { EcranRC } from "@/components/responsable-commercial/Commun";

/** Partenaires — web/app/responsable-commercial/(protege)/partenaires (sans suppression). */
export default function PartenairesRC() {
  return <GestionPartenaires Enveloppe={EcranRC} peutSupprimer={false} />;
}
