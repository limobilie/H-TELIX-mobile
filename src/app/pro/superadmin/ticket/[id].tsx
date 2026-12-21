import { useLocalSearchParams } from "expo-router";
import { FilTicketEquipe } from "@/components/support/FilTicketEquipe";
import { EcranSuperadmin } from "@/components/superadmin/Commun";

/** Ticket d'assistance vu par le superadmin (/superadmin/support?ticket=…). */
export default function TicketSuperadmin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <EcranSuperadmin titre="Support" chargement={false} erreur={null} onReessayer={() => {}}>
      {id ? <FilTicketEquipe id={id} role="superadmin" /> : null}
    </EcranSuperadmin>
  );
}
