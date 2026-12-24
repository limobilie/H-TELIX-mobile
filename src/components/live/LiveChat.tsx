import { useT } from "@/providers/LangProvider";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, fonts } from "@/theme";
import { Icon } from "../ui/Icon";
import { MAX_TEXTE, type MessageLive } from "./useLiveRoom";

/** Commentaires du live (bas de l'écran), comme web/components/live/LiveChat.tsx. */
export function LiveChat({
  messages,
  peutChatter,
  onEnvoyer,
  onAimer,
  bottom,
  invitation,
}: {
  messages: MessageLive[];
  peutChatter: boolean;
  onEnvoyer: (t: string) => Promise<void>;
  onAimer?: () => void;
  bottom: number;
  invitation?: React.ReactNode;
}) {
  const { T } = useT();
  const [texte, setTexte] = useState("");
  const envoyer = async () => {
    const t = texte.trim();
    if (!t) return;
    setTexte("");
    await onEnvoyer(t).catch(() => setTexte(t));
  };
  return (
    <View style={[styles.wrap, { bottom }]} pointerEvents="box-none">
      <FlatList
        data={[...messages].reverse()}
        inverted
        keyExtractor={(m) => m.id}
        style={styles.liste}
        renderItem={({ item }) => (
          <View style={styles.msg}>
            <Text style={[styles.nom, item.estDiffuseur && { color: colors.hospitalityGold }]}>{item.nom}</Text>
            <Text style={styles.texte}>
              {item.texte}
              {item.aimeParDiffuseur ? "  ❤️" : ""}
            </Text>
          </View>
        )}
      />
      {peutChatter ? (
        <View style={styles.saisie}>
          <TextInput
            value={texte}
            onChangeText={setTexte}
            maxLength={MAX_TEXTE}
            placeholder={T("Commenter…")}
            placeholderTextColor={colors.white60}
            onSubmitEditing={envoyer}
            returnKeyType="send"
            style={styles.input}
          />
          <Pressable onPress={envoyer} accessibilityLabel={T("Envoyer")} style={styles.btn}>
            <Icon name="send" size={20} />
          </Pressable>
          {onAimer ? (
            <Pressable onPress={onAimer} accessibilityLabel={T("Aimer le live")} style={[styles.btn, { backgroundColor: colors.likeRed }]}>
              <Icon name="favorite" size={20} />
            </Pressable>
          ) : null}
        </View>
      ) : (
        invitation
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 12, right: 12, gap: 8 },
  liste: { maxHeight: 220 },
  msg: { alignSelf: "flex-start", maxWidth: "85%", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.45)", marginTop: 6 },
  nom: { color: colors.white70, fontFamily: fonts.interBold, fontSize: 12 },
  texte: { color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
  saisie: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { flex: 1, height: 44, borderRadius: 22, paddingHorizontal: 16, backgroundColor: "rgba(0,0,0,0.5)", borderWidth: 1, borderColor: colors.white20, color: colors.white, fontFamily: fonts.inter },
  btn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center" },
});
