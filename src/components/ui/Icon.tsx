import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import type { ComponentProps } from "react";
import type { StyleProp, TextStyle } from "react-native";
import { colors } from "@/theme";

export type IconName = ComponentProps<typeof MaterialIcons>["name"];

/**
 * Icônes Material — équivalent des « material-symbols-outlined » du web
 * (noms avec tirets : chat_bubble → chat-bubble).
 */
export function Icon({
  name,
  size = 24,
  color = colors.white,
  style,
}: {
  name: IconName;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  return <MaterialIcons name={name} size={size} color={color} style={style} />;
}
