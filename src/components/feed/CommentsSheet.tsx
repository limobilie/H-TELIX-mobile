import { useT } from "@/providers/LangProvider";
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFeedComments } from "@/hooks/useFeedComments";
import { dateCourte } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Icon } from "../ui/Icon";
import { Tr } from "@/components/ui/Tr";

/**
 * Tiroir de commentaires d'une vidéo — port de web/components/ui/CommentsDrawer.tsx :
 * lecture pour tous, écriture réservée aux comptes connectés ; le nom
 * affiché est le prénom du compte (ou le nom, ou le début de l'email).
 */
export function CommentsSheet({
  visible,
  onClose,
  videoId,
  titre,
}: {
  visible: boolean;
  onClose: () => void;
  videoId: string | null | undefined;
  titre: string;
}) {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { comments, commentCount, loading, addComment } = useFeedComments(videoId, visible);
  const [texte, setTexte] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const meta = session?.user?.user_metadata as { prenom?: string; nom?: string } | undefined;
  const auteur = meta?.prenom || meta?.nom || session?.user?.email?.split("@")[0] || "Client vérifié";

  const envoyer = async () => {
    if (!texte.trim() || envoi) return;
    setEnvoi(true);
    setErreur(null);
    const ok = await addComment(texte, auteur);
    setEnvoi(false);
    if (ok) setTexte("");
    else setErreur("Commentaire non envoyé. Réessayez.");
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={T("Fermer")} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.sheetWrap}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 8 }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>
              {commentCount} commentaire{commentCount > 1 ? "s" : ""}
            </Text>
            <Text numberOfLines={1} style={styles.subtitle}>
              {titre}
            </Text>
            <Pressable onPress={onClose} hitSlop={10} style={styles.close} accessibilityLabel={T("Fermer")}>
              <Icon name="close" size={22} />
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator color={colors.otelixRed} style={{ marginVertical: 32 }} />
          ) : (
            <FlatList
              data={comments}
              keyExtractor={(c) => c.id}
              style={{ flexGrow: 0, maxHeight: 380 }}
              contentContainerStyle={{ padding: 16, gap: 16 }}
              ListEmptyComponent={<Text style={styles.empty}><Tr>{"Soyez le premier à commenter."}</Tr></Text>}
              renderItem={({ item }) => (
                <View style={styles.comment}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{item.author.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.author}>
                      {item.author} <Text style={styles.date}>· {dateCourte(item.createdAt)}</Text>
                    </Text>
                    <Text style={styles.text}>{item.text}</Text>
                  </View>
                  <View style={styles.likes}>
                    <Icon name="favorite-border" size={16} color={colors.white50} />
                    <Text style={styles.date}>{item.likes}</Text>
                  </View>
                </View>
              )}
            />
          )}

          {session ? (
            <View>
              {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
              <View style={styles.inputRow}>
                <TextInput
                  value={texte}
                  onChangeText={setTexte}
                  placeholder={T("Ajouter un commentaire…")}
                  placeholderTextColor={colors.white50}
                  style={styles.input}
                  maxLength={500}
                  multiline
                />
                <Pressable
                  onPress={envoyer}
                  disabled={!texte.trim() || envoi}
                  style={[styles.send, (!texte.trim() || envoi) && { opacity: 0.4 }]}
                  accessibilityLabel={T("Envoyer")}
                >
                  {envoi ? <ActivityIndicator color={colors.white} /> : <Icon name="arrow-forward" size={20} />}
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              style={styles.login}
              onPress={() => {
                onClose();
                router.push("/connexion");
              }}
            >
              <Text style={styles.loginText}><Tr>{"Connectez-vous pour commenter"}</Tr></Text>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.5)" },
  sheetWrap: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.white10,
  },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.white20, marginTop: 8 },
  header: { alignItems: "center", paddingTop: 10, paddingBottom: 12, paddingHorizontal: 48, borderBottomWidth: 1, borderBottomColor: colors.white08 },
  title: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  subtitle: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, marginTop: 2 },
  close: { position: "absolute", right: 14, top: 12 },
  empty: { color: colors.white50, fontFamily: fonts.inter, textAlign: "center", marginVertical: 24 },
  comment: { flexDirection: "row", gap: 10 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.white, fontFamily: fonts.syneBold },
  author: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 12 },
  date: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  text: { color: colors.white, fontFamily: fonts.inter, fontSize: 14, marginTop: 2, lineHeight: 19 },
  likes: { alignItems: "center" },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.white08 },
  input: {
    flex: 1,
    maxHeight: 100,
    minHeight: 42,
    borderRadius: 21,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.card,
    color: colors.white,
    fontFamily: fonts.inter,
    fontSize: 14,
  },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center" },
  erreur: { color: "#fca5a5", fontFamily: fonts.inter, fontSize: 12, paddingHorizontal: 16, paddingTop: 6 },
  login: { margin: 12, minHeight: 46, borderRadius: 12, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center" },
  loginText: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
});
