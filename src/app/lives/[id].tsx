import { useLocalSearchParams } from "expo-router";
import { lazy, Suspense } from "react";
import { SansWebRTC } from "@/components/live/SansWebRTC";
import { Loading } from "@/components/ui/States";
import { livesDisponibles } from "@/lib/lives";

// Chargé à la demande : le module WebRTC n'existe pas dans Expo Go.
const LiveViewer = lazy(() => import("@/components/live/LiveViewer"));

export default function LiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!livesDisponibles) return <SansWebRTC />;
  return (
    <Suspense fallback={<Loading />}>
      <LiveViewer id={id} />
    </Suspense>
  );
}
