import { useLocalSearchParams } from "expo-router";
import { EcranRC } from "@/components/responsable-commercial/Commun";
import { FilTicketEquipe } from "@/components/support/FilTicketEquipe";

/** Ticket d'un commercial vu par le responsable commercial (/responsable-commercial/support?ticket=…). */
export default function TicketRC() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <EcranRC titre="Support" chargement={false} erreur={null} onReessayer={() => {}}>
      {id ? <FilTicketEquipe id={id} role="responsable_commercial" /> : null}
    </EcranRC>
  );
}
