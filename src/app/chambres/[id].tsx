import { useT } from "@/providers/LangProvider";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { useHotelDetail } from "@/hooks/queries";
import { capitaliser, nombre } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

/** Colonnes publiques d'une chambre (même liste que web/app/hotels/[id]/chambres/[roomId]). */
const CHAMBRE_COLS =
  "id, hotel_id, type, numero, etage, capacite, tarif_nuit, tarif_heure, tarif_mensuel, surface, " +
  "lits, features, photo_url, gallery, statut, description, tagline, highlights";

interface Chambre {
  id: string;
  hotel_id: string;
  type: string;
  numero: string;
  etage: number | null;
  capacite: number | null;
  tarif_nuit: number | null;
  tarif_heure: number | null;
  tarif_mensuel: number | null;
  surface: number | null;
  lits: string | null;
  features: string[] | null;
  photo_url: string | null;
  gallery: string[] | null;
  statut: string;
  description: string | null;
  tagline: string | null;
  highlights: string[] | null;
}

/**
 * Fiche d'une chambre — port de web/app/hotels/[id]/chambres/[roomId] :
 * galerie, tarifs (nuit, heure, mois), description, caractéristiques,
 * équipements, points forts et disponibilité, puis réservation.
 */
export default function ChambreScreen() {
  const { T } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [photo, setPhoto] = useState(0);

  const chambre = useQuery({
    queryKey: ["chambres", "detail", id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await supabase.from("chambres").select(CHAMBRE_COLS).eq("id", id!).maybeSingle();
      if (error) throw error;
      return (data as Chambre | null) ?? null;
    },
  });
  const hotel = useHotelDetail(chambre.data?.hotel_id);

  if (chambre.isLoading) return <Loading />;
  const c = chambre.data;
  if (!c) {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <Message
          icon="bed"
          title={chambre.isError ? "Chambre indisponible" : "Chambre introuvable"}
          actionLabel={chambre.isError ? "Réessayer" : undefined}
          onAction={chambre.isError ? () => chambre.refetch() : undefined}
        />
      </View>
    );
  }

  const photos = [c.photo_url, ...(c.gallery ?? [])].filter((u, i, a): u is string => Boolean(u) && a.indexOf(u) === i);
  // Même règle que le web : réservable si la chambre est libre ou en nettoyage.
  const disponible = c.statut === "libre" || c.statut === "nettoyage";
  const nom = capitaliser(c.type.replace(/[-_]/g, " "));
  const caracteristiques = [
    c.capacite ? { icon: "group" as IconName, txt: `${c.capacite} personne${c.capacite > 1 ? "s" : ""} max` } : null,
    c.surface ? { icon: "straighten" as IconName, txt: `${c.surface} m²` } : null,
    c.lits ? { icon: "bed" as IconName, txt: c.lits } : null,
    c.etage !== null ? { icon: "stairs" as IconName, txt: `Étage ${c.etage}` } : null,
  ].filter((x): x is { icon: IconName; txt: string } => x !== null);

  return (
    <View style={styles.page}>
      <ScreenHeader transparent />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}>
        <View style={{ height: width * 0.8, backgroundColor: colors.card }}>
          {photos.length > 0 ? (
            <FlatList
              data={photos}
              keyExtractor={(u) => u}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => setPhoto(Math.round(e.nativeEvent.contentOffset.x / width))}
              renderItem={({ item }) => <Image source={{ uri: item }} style={{ width, height: width * 0.8 }} contentFit="cover" />}
            />
          ) : (
            <View style={styles.sansPhoto}>
              <Icon name="bed" size={48} color={colors.white20} />
            </View>
          )}
          <LinearGradient colors={["rgba(0,0,0,0.4)", "transparent"]} style={[StyleSheet.absoluteFill, { bottom: "70%" }]} pointerEvents="none" />
          {photos.length > 1 ? (
            <View style={styles.points}>
              {photos.map((u, i) => (
                <View key={u} style={[styles.point, i === photo && styles.pointActif]} />
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.corps}>
          {hotel.data ? <Text style={styles.hotel}>{hotel.data.nom}</Text> : null}
          <Text style={styles.nom}>{nom}</Text>
          {c.tagline?.trim() ? <Text style={styles.tagline}>{c.tagline.trim()}</Text> : null}

          <View style={[styles.dispo, { borderColor: disponible ? colors.success : colors.white20 }]}>
            <View style={[styles.dispoPoint, { backgroundColor: disponible ? colors.success : colors.white50 }]} />
            <Text style={[styles.dispoTexte, { color: disponible ? colors.success : colors.white60 }]}>
              {disponible ? T("Disponible") : T("Non disponible actuellement")}
            </Text>
          </View>

          <View style={styles.tarifs}>
            {c.tarif_nuit ? <Tarif valeur={c.tarif_nuit} unite="/ nuit" /> : null}
            {c.tarif_heure ? <Tarif valeur={c.tarif_heure} unite="/ heure" /> : null}
            {c.tarif_mensuel ? <Tarif valeur={c.tarif_mensuel} unite="/ mois" /> : null}
          </View>

          {c.description ? <Text style={styles.description}>{c.description}</Text> : null}

          {caracteristiques.length > 0 ? (
            <View style={styles.grille}>
              {caracteristiques.map((x) => (
                <View key={x.txt} style={styles.carac}>
                  <Icon name={x.icon} size={20} color={colors.hospitalityGold} />
                  <Text style={styles.caracTexte}>{x.txt}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {c.highlights?.length ? (
            <View style={styles.puces}>
              {c.highlights.map((h, i) => (
                <View key={`${h}-${i}`} style={styles.puce}>
                  <Icon name="auto-awesome" size={14} color={colors.hospitalityGold} />
                  <Text style={styles.puceTexte}>{h}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {c.features?.length ? (
            <View style={{ gap: 10 }}>
              <Text style={styles.titre}><Tr>{"Équipements"}</Tr></Text>
              <View style={styles.puces}>
                {c.features.map((f) => (
                  <Text key={f} style={styles.equipement}>{capitaliser(f.replace(/_/g, " "))}</Text>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={[styles.barre, { paddingBottom: insets.bottom + 12 }]}>
        <View style={{ flex: 1 }}>
          {c.tarif_nuit ? (
            <>
              <Text style={styles.barreLabel}><Tr>{"À partir de"}</Tr></Text>
              <Text style={styles.barrePrix}>{nombre(c.tarif_nuit)} FCFA</Text>
            </>
          ) : null}
        </View>
        <Button
          label={disponible ? "Réserver" : "Non disponible"}
          disabled={!disponible}
          icon={disponible ? "arrow-forward" : undefined}
          onPress={() => router.push({ pathname: "/reservation", params: { hotel: c.hotel_id, room: c.id } })}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

function Tarif({ valeur, unite }: { valeur: number; unite: string }) {
  return (
    <View style={styles.tarif}>
      <Text style={styles.tarifValeur}>{nombre(valeur)}</Text>
      <Text style={styles.tarifUnite}>FCFA {unite}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  sansPhoto: { flex: 1, alignItems: "center", justifyContent: "center" },
  points: { position: "absolute", bottom: 12, alignSelf: "center", flexDirection: "row", gap: 6 },
  point: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.5)" },
  pointActif: { width: 18, backgroundColor: colors.white },
  corps: { padding: 18, gap: 14 },
  hotel: { color: colors.hospitalityGold, fontFamily: fonts.interSemiBold, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.8 },
  nom: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 26 },
  tagline: { color: colors.white70, fontFamily: fonts.inter, fontSize: 15, lineHeight: 21 },
  dispo: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  dispoPoint: { width: 8, height: 8, borderRadius: 4 },
  dispoTexte: { fontFamily: fonts.interSemiBold, fontSize: 12 },
  tarifs: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tarif: { flexGrow: 1, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  tarifValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  tarifUnite: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  description: { color: colors.white85, fontFamily: fonts.inter, fontSize: 14, lineHeight: 21 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  carac: { flexBasis: "47%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  caracTexte: { flexShrink: 1, color: colors.white85, fontFamily: fonts.interMedium, fontSize: 13 },
  puces: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  puce: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: "rgba(201,148,58,0.4)", backgroundColor: "rgba(201,148,58,0.08)" },
  puceTexte: { color: colors.white85, fontFamily: fonts.interMedium, fontSize: 13 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 17 },
  equipement: { color: colors.white85, fontFamily: fonts.inter, fontSize: 13, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.white08 },
  barre: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 18, paddingTop: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.white10 },
  barreLabel: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  barrePrix: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
});
