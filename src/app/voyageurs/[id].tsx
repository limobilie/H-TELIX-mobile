import { useLocalSearchParams } from "expo-router";
import { ProfilVoyageur } from "@/components/profil/ProfilVoyageur";

/**
 * Profil public d'un voyageur — port de web/app/voyageurs/[id]/page.tsx.
 * Vue propriétaire si c'est le compte connecté (bascule vers la vue visiteur).
 */
export default function VoyageurScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProfilVoyageur idOuPseudo={id} />;
}
