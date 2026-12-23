import { useLocalSearchParams } from "expo-router";
import { ProfilHotel } from "@/components/hotels/ProfilHotel";

/** Fiche publique d'un établissement (voir ProfilHotel, port de web/app/hotels/[id]). */
export default function HotelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProfilHotel id={id} />;
}
