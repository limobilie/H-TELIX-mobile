import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { Icon } from "./Icon";

/** Champ de formulaire sombre (formulaires connexion / inscription du web). */
export function Field({ label, secure = false, ...props }: TextInputProps & { label: string; secure?: boolean }) {
  const [visible, setVisible] = useState(false);
  const { T, Tauto } = useT();
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{Tauto(label)}</Text>
      <View style={styles.box}>
        <TextInput
          {...props}
          placeholder={props.placeholder ? Tauto(props.placeholder) : undefined}
          secureTextEntry={secure && !visible}
          placeholderTextColor={colors.white50}
          style={[styles.input, props.style]}
        />
        {secure ? (
          <Pressable onPress={() => setVisible((v) => !v)} hitSlop={8} accessibilityLabel={visible ? T("Masquer") : T("Afficher")}>
            <Icon name={visible ? "visibility-off" : "visibility"} size={20} color={colors.white50} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  box: {
    minHeight: 50,
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.white10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 15, paddingVertical: 12 },
});
