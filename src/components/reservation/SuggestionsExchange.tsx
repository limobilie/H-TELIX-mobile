import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/components/ui/Icon";
import { api, qs } from "@/lib/api";
import { fcfa } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** web/components/exchange/ExchangeSimilarSuggestions.tsx ExchangeSuggestion. */
type Suggestion = {
  hotelId: string;
  hotelNom: string;
  hotelVille: string;
  hotelQuartier?: string | null;
  hotelEtoiles?: number;
  hotelCover?: string | null;
  roomId: string;
  roomType: string;
  roomPhoto: string;
  tarifNuit: number;
  bonusPoints?: number;
  isSameHotel?: boolean;
};

type Reponse = { desactive?: boolean; suggestions?: Suggestion[]; sameHotelSuggestions?: Suggestion[] };

/**
 * Chambres disponibles proposées quand celle choisie est prise — port de
 * web/components/exchange/ExchangeSimilarSuggestions (GET /api/public/exchange/similar) :
 * autres chambres du même hôtel, puis hôtels partenaires OTELIX Exchange de la ville.
 * N'affiche rien si OTELIX Exchange est désactivé côté serveur.
 */
export function SuggestionsExchange({
  hotelId,
  roomId,
  checkin,
  checkout,
}: {
  hotelId: string;
  roomId?: string;
  checkin: string;
  checkout: string;
}) {
  const { T } = useT();
  const { data } = useQuery({
    queryKey: ["exchange-similar", hotelId, roomId, checkin, checkout],
    staleTime: 60_000,
    queryFn: () => api<Reponse>(`/api/public/exchange/similar${qs({ hotelId, roomId, checkin, checkout })}`),
  });

  const liste = [...(data?.sameHotelSuggestions ?? []), ...(data?.suggestions ?? [])];
  if (data?.desactive || liste.length === 0) return null;

  const choisir = (s: Suggestion) =>
    // Nouvel écran de réservation (état neuf : chambre et dates de la suggestion).
    router.push({ pathname: "/reservation", params: { hotel: s.hotelId, room: s.roomId, checkin, checkout } });

  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.titre}>{T("Chambres disponibles sur ces dates")}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {liste.map((s) => (
          <Pressable key={`${s.hotelId}-${s.roomId}`} style={styles.carte} onPress={() => choisir(s)} accessibilityRole="button">
            <View style={styles.photo}>
              {s.roomPhoto || s.hotelCover ? (
                <Image source={{ uri: s.roomPhoto || s.hotelCover || undefined }} style={StyleSheet.absoluteFill} contentFit="cover" />
              ) : (
                <Icon name="bed" size={28} color={colors.white20} />
              )}
              {s.isSameHotel ? <Text style={styles.badge}>{T("Même hôtel")}</Text> : null}
            </View>
            <View style={{ padding: 10, gap: 2 }}>
              <Text style={styles.nom} numberOfLines={1}>{s.hotelNom}</Text>
              <Text style={styles.detail} numberOfLines={1}>
                {s.roomType.replace(/_/g, " ")} · {[s.hotelQuartier, s.hotelVille].filter(Boolean).join(", ")}
              </Text>
              <Text style={styles.prix}>{fcfa(s.tarifNuit)} / {T("nuit")}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  titre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  carte: { width: 200, borderRadius: 14, overflow: "hidden", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  photo: { height: 110, backgroundColor: colors.skeleton, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: colors.otelixRed,
    color: colors.white,
    fontFamily: fonts.interBold,
    fontSize: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: "hidden",
  },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  prix: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 13, marginTop: 2 },
});
