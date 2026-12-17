import { lazy, Suspense } from "react";
import { SansWebRTC } from "@/components/live/SansWebRTC";
import { Loading } from "@/components/ui/States";
import { livesDisponibles } from "@/lib/lives";

const LiveBroadcaster = lazy(() => import("@/components/live/LiveBroadcaster"));

export default function DiffuserScreen() {
  if (!livesDisponibles) return <SansWebRTC />;
  return (
    <Suspense fallback={<Loading />}>
      <LiveBroadcaster />
    </Suspense>
  );
}
