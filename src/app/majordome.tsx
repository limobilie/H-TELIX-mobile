import { useT } from "@/providers/LangProvider";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Stars } from "@/components/ui/Stars";
import { api } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { fcfa } from "@/lib/format";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

/** Réponse de POST /api/ai/traveler-search (recherche dans le catalogue réel). */
interface HotelPropose {
  id: string;
  nom: string;
  ville: string;
  quartier?: string;
  etoiles: number;
  coverUrl: string | null;
  features: string[];
  isPrestige: boolean;
  matchingRoom: { id: string; type: string; tarifNuit: number; totalNuitAvecFrais: number; capacite: number };
}

interface MessageChat {
  id: string;
  role: "user" | "assistant";
  content: string;
  hotels?: HotelPropose[];
  suggestions?: string[];
}

const BIENVENUE: MessageChat = {
  id: "bienvenue",
  role: "assistant",
  content:
    "Bonjour et bienvenue ! Je suis votre **Majordome Privé OTELIX**.\n\n" +
    "Dites-moi où et comment vous souhaitez séjourner (destination, ambiance, piscine, spa ou budget). " +
    "Je sélectionne pour vous les **meilleures chambres disponibles et réservables** en Côte d'Ivoire.",
};

const ERREUR: Omit<MessageChat, "id"> = {
  role: "assistant",
  content: "Veuillez m'excuser, je n'ai pas pu terminer la recherche. Reformulez votre demande ou réessayez dans un instant.",
};

/** Les images internes du site (/images/…) sont servies par le web. */
const urlImage = (u: string | null) => (u ? (u.startsWith("/") ? `${API_URL}${u}` : u) : null);

/**
 * Majordome OTELIX — port de web/app/client/ia : recherche d'hôtels en
 * langage naturel. Le serveur analyse la demande (ville, quartier, étoiles,
 * budget, équipements) et ne renvoie que des établissements du catalogue.
 */
export default function MajordomeScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<MessageChat[]>([BIENVENUE]);
  const [saisie, setSaisie] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const liste = useRef<FlatList<MessageChat>>(null);

  const envoyer = async (texte?: string) => {
    const contenu = (texte ?? saisie).trim();
    if (!contenu || envoi) return;
    const historique = messages.slice(-4).map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", content: contenu }]);
    if (!texte) setSaisie("");
    setEnvoi(true);
    try {
      const r = await api<{ reply?: string; hotels?: HotelPropose[]; suggestedQueries?: string[] }>("/api/ai/traveler-search", {
        method: "POST",
        body: { message: contenu, history: historique },
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: r.reply || "Voici les établissements sélectionnés pour vous :",
          hotels: r.hotels ?? [],
          suggestions: r.suggestedQueries ?? [],
        },
      ]);
    } catch {
      setMessages((prev) => [...prev, { id: `e-${Date.now()}`, ...ERREUR }]);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScreenHeader title="Majordome OTELIX" />
      <FlatList
        ref={liste}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 14, gap: 16 }}
        onContentSizeChange={() => messages.length > 1 && liste.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <Bulle m={item} onSuggestion={envoyer} />}
        ListFooterComponent={
          envoi ? (
            <View style={[styles.ligne, { marginTop: 16 }]}>
              <Image source={require("../../assets/images/otelix-majordome.jpg")} style={styles.mascotte} contentFit="cover" />
              <View style={[styles.bulle, styles.bulleIA]}>
                <ActivityIndicator color={colors.white} size="small" />
              </View>
            </View>
          ) : undefined
        }
      />
      <View style={[styles.barre, { paddingBottom: insets.bottom + 10 }]}>
        <TextInput
          value={saisie}
          onChangeText={setSaisie}
          placeholder={T("Ex : une suite avec jacuzzi à Cocody…")}
          placeholderTextColor={colors.white50}
          style={styles.input}
          multiline
          maxLength={500}
          onSubmitEditing={() => envoyer()}
          submitBehavior="submit"
          returnKeyType="send"
        />
        <Pressable
          onPress={() => envoyer()}
          disabled={!saisie.trim() || envoi}
          style={[styles.envoyer, (!saisie.trim() || envoi) && { opacity: 0.4 }]}
          accessibilityLabel={T("Envoyer")}
        >
          <Icon name="send" size={20} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Texte avec **gras** (même mise en forme que le web). */
function TexteFormate({ texte, user }: { texte: string; user: boolean }) {
  return (
    <View style={{ gap: 8 }}>
      {texte.split("\n\n").map((para, i) => (
        <Text key={i} style={styles.texte}>
          {para.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
            part.startsWith("**") && part.endsWith("**") ? (
              <Text key={j} style={[styles.gras, !user && { color: "#FF4D55" }]}>
                {part.slice(2, -2)}
              </Text>
            ) : (
              part
            ),
          )}
        </Text>
      ))}
    </View>
  );
}

function Bulle({ m, onSuggestion }: { m: MessageChat; onSuggestion: (t: string) => void }) {
  const user = m.role === "user";
  return (
    <View style={{ gap: 10 }}>
      <View style={[styles.ligne, user && { flexDirection: "row-reverse" }]}>
        {!user ? <Image source={require("../../assets/images/otelix-majordome.jpg")} style={styles.mascotte} contentFit="cover" /> : null}
        <View style={[styles.bulle, user ? styles.bulleUser : styles.bulleIA]}>
          <TexteFormate texte={m.content} user={user} />
        </View>
      </View>
      {m.hotels?.map((h) => <CarteHotel key={h.id} h={h} />)}
      {m.suggestions?.length ? (
        <View style={styles.suggestions}>
          {m.suggestions.map((s) => (
            <Pressable key={s} onPress={() => onSuggestion(s)} style={styles.suggestion}>
              <Text style={styles.suggestionText}>{s}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function CarteHotel({ h }: { h: HotelPropose }) {
  const image = urlImage(h.coverUrl);
  return (
    <Pressable onPress={() => router.push(`/hotels/${h.id}`)} style={styles.carte}>
      <View style={styles.carteImg}>
        {image ? <Image source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="hotel" size={32} color={colors.white20} />}
        {h.isPrestige ? <Text style={styles.prestige}><Tr>{"PRESTIGE"}</Tr></Text> : null}
      </View>
      <View style={{ padding: 12, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={styles.carteNom} numberOfLines={1}>{h.nom}</Text>
          <Stars count={h.etoiles} size={12} />
        </View>
        <Text style={styles.carteLieu} numberOfLines={1}>{[h.quartier, h.ville].filter(Boolean).join(", ")}</Text>
        <Text style={styles.carteChambre}>
          {h.matchingRoom.type} · {h.matchingRoom.capacite} <Tr>pers.</Tr>
        </Text>
        <Text style={styles.cartePrix}>
          {fcfa(h.matchingRoom.totalNuitAvecFrais)} <Text style={styles.carteNuit}><Tr>{"/ nuit, frais inclus"}</Tr></Text>
        </Text>
        <Button
          label="Réserver cette chambre"
          icon="arrow-forward"
          onPress={() => router.push({ pathname: "/reservation", params: { hotel: h.id, room: h.matchingRoom.id } })}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  ligne: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  mascotte: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: "rgba(229,0,10,0.4)" },
  bulle: { maxWidth: "84%", paddingHorizontal: 14, paddingVertical: 11, borderRadius: 18 },
  bulleIA: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10, borderTopLeftRadius: 4 },
  bulleUser: { backgroundColor: colors.otelixRed, borderTopRightRadius: 4 },
  texte: { color: colors.white95, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20 },
  gras: { fontFamily: fonts.interBold, color: colors.white },
  carte: { marginLeft: 46, borderRadius: 16, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  carteImg: { height: 140, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  prestige: {
    position: "absolute",
    top: 10,
    left: 10,
    color: colors.black,
    backgroundColor: colors.hospitalityGold,
    fontFamily: fonts.interBold,
    fontSize: 10,
    letterSpacing: 0.8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: "hidden",
  },
  carteNom: { flexShrink: 1, color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  carteLieu: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  carteChambre: { color: colors.white85, fontFamily: fonts.interMedium, fontSize: 13, textTransform: "capitalize" },
  cartePrix: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 17 },
  carteNuit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginLeft: 46 },
  suggestion: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: "rgba(229,0,10,0.45)", backgroundColor: "rgba(229,0,10,0.1)" },
  suggestionText: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 12 },
  barre: { flexDirection: "row", alignItems: "flex-end", gap: 10, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.white08, backgroundColor: colors.background },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.white10,
    color: colors.white,
    fontFamily: fonts.inter,
    fontSize: 14,
  },
  envoyer: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center" },
});
