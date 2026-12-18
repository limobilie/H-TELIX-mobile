import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Stars } from "@/components/ui/Stars";
import { api, qs } from "@/lib/api";
import { capitaliser, dateCourte, nombre } from "@/lib/format";
import { effacerHistorique, lireHistorique, type HotelConsulte } from "@/lib/historique";
import { getVisitorId } from "@/lib/visitor";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";

type Onglet = "likes" | "recent";

interface CoupDeCoeur {
  hotelId: string;
  nom: string;
  ville: string;
  pays: string;
  logoUrl: string | null;
  coverUrl: string | null;
  etoiles: number | null;
  minTarif: number | null;
  likedAt: string;
}

/** Ligne commune aux deux onglets. */
interface LigneHotel {
  hotelId: string;
  nom: string;
  ville?: string;
  pays?: string;
  coverUrl?: string | null;
  etoiles?: number | null;
  minTarif?: number | null;
  date: string;
}

/**
 * Favoris — port de web/app/client/favoris : « Coups de cœur »
 * (établissements dont vous avez aimé une vidéo) et « Historique »
 * (établissements consultés). Les vidéos publiées ont leur propre écran
 * (Mes publications). Sur le web les coups de cœur ne vivent que dans le
 * navigateur ; ici ils viennent du serveur (GET /api/feed/likes?mine=true),
 * donc les mêmes sur tous les appareils du compte.
 */
export default function FavorisScreen() {
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const [onglet, setOnglet] = useState<Onglet>("likes");
  const [historique, setHistorique] = useState<HotelConsulte[]>([]);

  const likes = useQuery({
    queryKey: ["favoris", "likes", userId],
    queryFn: async () => {
      const visitorId = await getVisitorId();
      return (await api<{ hotels: CoupDeCoeur[] }>(`/api/feed/likes${qs({ mine: "true", visitorId })}`)).hotels ?? [];
    },
  });

  // Relu à chaque retour sur l'écran : une fiche consultée entre-temps y apparaît.
  useFocusEffect(
    useCallback(() => {
      lireHistorique().then(setHistorique);
    }, []),
  );

  const effacer = () =>
    alerte("Effacer l'historique ?", "La liste des établissements consultés sur cet appareil sera vidée.", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Effacer",
        style: "destructive",
        onPress: () => {
          effacerHistorique().then(() => setHistorique([]));
        },
      },
    ]);

  const lignesLikes: LigneHotel[] = (likes.data ?? []).map((h) => ({ ...h, date: h.likedAt }));
  const lignesRecent: LigneHotel[] = historique.map((h) => ({ ...h, date: h.viewedAt }));
  const lignes = onglet === "likes" ? lignesLikes : lignesRecent;

  return (
    <View style={styles.page}>
      <ScreenHeader title="Mes favoris" />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl
            refreshing={likes.isRefetching}
            onRefresh={() => {
              likes.refetch();
              lireHistorique().then(setHistorique);
            }}
            tintColor={colors.white}
          />
        }
      >
        <View style={styles.onglets}>
          <OngletBouton actif={onglet === "likes"} icon="favorite" label="Coups de cœur" nombre={lignesLikes.length} onPress={() => setOnglet("likes")} />
          <OngletBouton actif={onglet === "recent"} icon="history" label="Historique" nombre={lignesRecent.length} onPress={() => setOnglet("recent")} />
        </View>

        {onglet === "recent" && lignesRecent.length > 0 ? (
          <View style={styles.barre}>
            <Text style={styles.sub}>
              {lignesRecent.length} {lignesRecent.length > 1 ? "établissements consultés récemment" : "établissement consulté récemment"}
            </Text>
            <Pressable onPress={effacer} hitSlop={8} accessibilityRole="button">
              <Text style={styles.effacer}><Tr>{"Effacer"}</Tr></Text>
            </Pressable>
          </View>
        ) : null}

        {onglet === "likes" && likes.isLoading ? (
          <ActivityIndicator color={colors.white} style={{ marginTop: 32 }} />
        ) : onglet === "likes" && likes.isError ? (
          <Vide icon="error-outline" titre="Coups de cœur indisponibles" texte="Vérifiez votre connexion puis tirez pour réessayer." />
        ) : lignes.length === 0 ? (
          onglet === "likes" ? (
            <Vide
              icon="favorite-border"
              titre="Aucun coup de cœur pour le moment"
              texte="Appuyez sur le cœur dans le flux vidéo pour retrouver ici les établissements qui vous plaisent."
              action="Explorer le feed"
              onAction={() => router.push("/")}
            />
          ) : (
            <Vide
              icon="history"
              titre="Aucun historique récent"
              texte="Les établissements que vous consultez apparaîtront ici pour y revenir rapidement."
              action="Voir les établissements"
              onAction={() => router.push("/hotels")}
            />
          )
        ) : (
          lignes.map((h) => <CarteHotel key={h.hotelId} hotel={h} prefixe={onglet === "likes" ? "Aimé le" : "Consulté le"} />)
        )}
      </ScrollView>
    </View>
  );
}

function OngletBouton({ actif, icon, label, nombre: n, onPress }: { actif: boolean; icon: IconName; label: string; nombre: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: actif }} style={[styles.onglet, actif && styles.ongletOn]}>
      <Icon name={icon} size={16} color={actif ? colors.white : colors.white60} />
      <Text style={[styles.ongletText, actif && { color: colors.white }]}><Tr>{label}</Tr></Text>
      {n > 0 ? <Text style={[styles.ongletNb, actif && { color: colors.white }]}>{n}</Text> : null}
    </Pressable>
  );
}

function CarteHotel({ hotel, prefixe }: { hotel: LigneHotel; prefixe: string }) {
  const lieu = [capitaliser(hotel.ville), capitaliser(hotel.pays)].filter(Boolean).join(", ");
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={hotel.nom}
      onPress={() => router.push(`/hotels/${hotel.hotelId}`)}
      style={({ pressed }) => [styles.carte, pressed && { opacity: 0.85 }]}
    >
      {hotel.coverUrl ? (
        <Image source={{ uri: hotel.coverUrl }} style={styles.image} contentFit="cover" transition={150} />
      ) : (
        <View style={[styles.image, styles.sansImage]}>
          <Icon name="hotel" size={28} color={colors.white20} />
        </View>
      )}
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.nom} numberOfLines={1}>{hotel.nom}</Text>
        {hotel.etoiles ? <Stars count={hotel.etoiles} size={12} /> : null}
        {lieu ? <Text style={styles.lieu} numberOfLines={1}>{lieu}</Text> : null}
        <Text style={styles.prix}>{hotel.minTarif ? `Dès ${nombre(hotel.minTarif)} FCFA` : "Tarif sur demande"}</Text>
        <Text style={styles.date}>{prefixe} {dateCourte(hotel.date)}</Text>
      </View>
      <Icon name="chevron-right" size={22} color={colors.white50} />
    </Pressable>
  );
}

function Vide({ icon, titre, texte, action, onAction }: { icon: IconName; titre: string; texte: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.vide}>
      <Icon name={icon} size={44} color={colors.white20} />
      <Text style={styles.videTitre}><Tr>{titre}</Tr></Text>
      <Text style={styles.videTexte}><Tr>{texte}</Tr></Text>
      {action && onAction ? (
        <Pressable onPress={onAction} style={styles.videBouton} accessibilityRole="button">
          <Text style={styles.videBoutonText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  onglets: { flexDirection: "row", padding: 4, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  onglet: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: 9 },
  ongletOn: { backgroundColor: colors.otelixRed },
  ongletText: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 13 },
  ongletNb: { color: colors.white50, fontFamily: fonts.interBold, fontSize: 12 },
  barre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sub: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, flex: 1 },
  effacer: { color: colors.otelixRed, fontFamily: fonts.interSemiBold, fontSize: 13 },
  carte: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  image: { width: 84, height: 84, borderRadius: 12 },
  sansImage: { alignItems: "center", justifyContent: "center", backgroundColor: colors.white08 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  lieu: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  prix: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 12 },
  date: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  vide: { alignItems: "center", gap: 8, paddingVertical: 48, paddingHorizontal: 16 },
  videTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 17, textAlign: "center", marginTop: 6 },
  videTexte: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", lineHeight: 19 },
  videBouton: { marginTop: 12, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, backgroundColor: colors.otelixRed },
  videBoutonText: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13 },
});
