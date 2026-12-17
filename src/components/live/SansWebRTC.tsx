import { ScreenHeader } from "../ui/ScreenHeader";
import { Message } from "../ui/States";
import { View } from "react-native";
import { colors } from "@/theme";

/** Expo Go n'embarque pas WebRTC : les lives demandent l'application installée. */
export function SansWebRTC() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Live" />
      <Message
        icon="sensors-off"
        title="Lives indisponibles ici"
        text="Les lives nécessitent l’application OTELIX installée (build de développement ou version publiée), pas Expo Go."
      />
    </View>
  );
}
