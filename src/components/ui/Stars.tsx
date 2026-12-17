import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/theme";

/** Étoiles de l'établissement (dorées, comme Stars de app/hotels/page.tsx). */
export function Stars({ count, size = 12 }: { count: number; size?: number }) {
  return (
    <View style={styles.row}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Text key={i} style={{ fontSize: size, color: i <= count ? colors.hospitalityGold : colors.white20 }}>
          ★
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 2 },
});
