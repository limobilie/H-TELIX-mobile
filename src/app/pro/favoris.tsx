import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { useFavorisPartenaire, useRetirerFavori, type FavoriPartenaire } from "@/hooks/partenaire";
import { alerte } from "@/lib/alerte";
import { dateCourte, fcfa } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useT } from "@/providers/LangProvider";
import { useQuery } from "@tanstack/react-query";
import { colors, fonts } from "@/theme";

const VERT = "#22c55e";

/**
 * Favoris & Partenaires de l'hôtel (web/app/admin/favoris) : partenaires et
 * hôtels enregistrés par ce compte, favoris reçus par l'établissement
 * (anonymisés : membre ou invité, comme sur le site). GET /api/compte/favoris.
 */
export default function FavorisHotelScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const fav = useFavorisPartenaire();
  const retirer = useRetirerFavori();
  const [vue, setVue] = useState<"mes" | "recus">("mes");
  const nomHotel = useQuery({
    queryKey: ["pro", "hotel-nom", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const { data } = await supabase.from("hotels").select("nom").eq("id", hotelId!).maybeSingle();
      return (data as { nom: string | null } | null)?.nom ?? null;
    },
  });

  const d = fav.data;
  const partenaires = (d?.mesFavoris ?? []).filter((x) => x.partenaires);
  const hotels = (d?.mesFavoris ?? []).filter((x) => !x.partenaires && x.hotels);
  const recusCount = d ? d.recusCount || d.recus.length : 0;

  const confirmerRetrait = (x: FavoriPartenaire) =>
    alerte(Tauto("Retirer des favoris ?"), x.hotels?.nom ?? x.partenaires?.nom ?? "", [
      { text: Tauto("Annuler"), style: "cancel" },
      { text: Tauto("Retirer"), style: "destructive", onPress: () => retirer.mutate(x, { onError: (e) => alerte(Tauto("Erreur"), e.message) }) },
    ]);

  return (
    <EcranHotel
      titre="Favoris"
      chargement={chargement || fav.isLoading}
      hotelId={hotelId}
      erreur={fav.isError}
      onReessayer={() => { fav.refetch(); }}
    >
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={fav.isRefetching} onRefresh={() => { fav.refetch(); }} tintColor={colors.white} />}
      >
        <View style={styles.etiquette}>
          <Text style={styles.etiquetteTexte}>{nomHotel.data || Tauto("Établissement Hôtelier")}</Text>
        </View>
        <Text style={styles.titre}>
          <Tr>Favoris &</Tr> <Text style={{ color: colors.otelixRed }}><Tr>Partenaires</Tr></Text>
        </Text>
        <Text style={stylesPro.detail}>
          <Tr>Gérez les partenaires certifiés et hôtels que vous recommandez, et suivez la popularité de votre établissement.</Tr>
        </Text>
        <View style={styles.rangee}>
          <View style={{ flex: 1 }}><Button label="Publier du contenu" icon="add-circle" onPress={() => router.push("/publier" as never)} /></View>
          <View style={{ flex: 1 }}><Button label="Feed Vidéos" icon="video-library" variant="secondary" onPress={() => router.push("/" as never)} /></View>
        </View>

        <Puces
          valeur={vue}
          onChange={setVue}
          options={[
            { cle: "mes" as const, libelle: "Mes Favoris & Partenaires", nombre: partenaires.length + hotels.length },
            { cle: "recus" as const, libelle: "Favoris Reçus par mon Hôtel", nombre: recusCount },
          ]}
        />

        {vue === "mes" ? (
          <>
            <View style={styles.rangee}>
              <Icon name="handshake" size={20} color={VERT} />
              <Text style={[stylesPro.section, { flex: 1, fontSize: 16 }]}><Tr>Partenaires & Startups Enregistrés</Tr> ({partenaires.length})</Text>
            </View>
            {partenaires.length === 0 ? (
              <View style={stylesPro.carte}>
                <Text style={[stylesPro.detail, { textAlign: "center" }]}><Tr>Aucun partenaire enregistré pour l&apos;instant.</Tr></Text>
                <Text style={[stylesPro.petit, { textAlign: "center" }]}>
                  <Tr>Ajoutez des partenaires depuis le profil de votre hôtel pour les afficher dans vos recommandations.</Tr>
                </Text>
              </View>
            ) : (
              partenaires.map((x) => {
                const p = x.partenaires!;
                return (
                  <View key={x.id} style={[stylesPro.carte, styles.rangee]}>
                    <Pressable onPress={() => router.push(`/partenaires/${p.id}` as never)} style={[styles.rangee, { flex: 1 }]}>
                      <View style={styles.logo}>
                        {p.logo_url ? (
                          <Image source={{ uri: p.logo_url }} style={StyleSheet.absoluteFill} contentFit="contain" />
                        ) : (
                          <Text style={styles.initiale}>{p.nom.charAt(0)}</Text>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[stylesPro.titre, { textTransform: "uppercase" }]} numberOfLines={1}>{p.nom}</Text>
                        <Text style={stylesPro.petit}><Tr>{p.is_platform ? "Startup OTELIX" : "Partenaire Certifié"}</Tr></Text>
                      </View>
                    </Pressable>
                    {p.lien ? (
                      <Pressable onPress={() => WebBrowser.openBrowserAsync(p.lien!).catch(() => {})} style={styles.bouton} accessibilityLabel={Tauto("Ouvrir le site officiel")} hitSlop={6}>
                        <Icon name="open-in-new" size={16} color={colors.white} />
                      </Pressable>
                    ) : null}
                    <Pressable onPress={() => confirmerRetrait(x)} style={[styles.bouton, styles.supprimer]} accessibilityLabel={Tauto("Retirer des favoris")} hitSlop={6}>
                      <Icon name="delete" size={16} color="#EF4444" />
                    </Pressable>
                  </View>
                );
              })
            )}

            {hotels.length > 0 ? (
              <>
                <View style={[styles.rangee, styles.separe]}>
                  <Icon name="apartment" size={20} color={colors.otelixRed} />
                  <Text style={[stylesPro.section, { flex: 1, fontSize: 16 }]}><Tr>Hôtels Enregistrés</Tr> ({hotels.length})</Text>
                </View>
                {hotels.map((x) => {
                  const h = x.hotels!;
                  const tarifs = (h.chambres ?? []).map((c) => c.tarif_nuit).filter((t): t is number => typeof t === "number");
                  return (
                    <View key={x.id} style={[stylesPro.carte, styles.rangee]}>
                      <View style={styles.vignette}>
                        {h.cover_url ? (
                          <Image source={{ uri: h.cover_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                        ) : (
                          <Icon name="hotel" size={22} color={colors.otelixRed} />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={stylesPro.titre} numberOfLines={1}>{h.nom}</Text>
                        <Text style={stylesPro.petit} numberOfLines={1}>{[h.ville, h.pays].filter(Boolean).join(", ")}</Text>
                        {tarifs.length > 0 ? <Text style={styles.prix}>{fcfa(Math.min(...tarifs))}</Text> : null}
                      </View>
                      <Pressable onPress={() => router.push(`/hotels/${h.id}` as never)} style={[styles.bouton, styles.voir]} accessibilityLabel={Tauto("Voir le profil")} hitSlop={6}>
                        <Icon name="visibility" size={16} color={colors.otelixRed} />
                      </Pressable>
                      <Pressable onPress={() => confirmerRetrait(x)} style={[styles.bouton, styles.supprimer]} accessibilityLabel={Tauto("Retirer des favoris")} hitSlop={6}>
                        <Icon name="delete" size={16} color="#EF4444" />
                      </Pressable>
                    </View>
                  );
                })}
              </>
            ) : null}
          </>
        ) : (
          <>
            <View style={stylesPro.carte}>
              <View style={[styles.rangee, { gap: 6 }]}>
                <Icon name="trending-up" size={14} color={VERT} />
                <Text style={styles.popularite}><Tr>Popularité Établissement</Tr></Text>
              </View>
              <Text style={[stylesPro.section, { fontSize: 20 }]}>{recusCount} {Tauto("Voyageurs ont ajouté votre hôtel en favori")}</Text>
              <Text style={stylesPro.petit}>
                <Tr>Chaque favori reçu augmente le score d&apos;engagement de vos vidéos et chambres dans le feed public.</Tr>
              </Text>
            </View>
            {(d?.recus ?? []).length === 0 ? (
              <View style={[stylesPro.carte, { alignItems: "center", paddingVertical: 24 }]}>
                <Icon name="hotel-class" size={36} color={colors.white50} />
                <Text style={stylesPro.detail}><Tr>Aucun favori enregistré pour le moment.</Tr></Text>
                <Text style={[stylesPro.petit, { textAlign: "center" }]}><Tr>Publiez des vidéos immersives pour attirer vos premiers coups de cœur de voyageurs.</Tr></Text>
              </View>
            ) : (
              d!.recus.map((r) => {
                const nom = r.membre ? "Membre OTELIX" : "Voyageur Invité";
                return (
                  <View key={r.id} style={[stylesPro.carte, styles.rangee]}>
                    <View style={styles.initialeRonde}><Text style={styles.initiale}>{nom.charAt(0)}</Text></View>
                    <Text style={[stylesPro.titre, { flex: 1 }]}><Tr>{nom}</Tr></Text>
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      <Text style={styles.favori}><Tr>Favori</Tr></Text>
                      <Text style={stylesPro.petit}>{r.createdAt ? dateCourte(r.createdAt) : ""}</Text>
                    </View>
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </EcranHotel>
  );
}

const styles = StyleSheet.create({
  etiquette: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.otelixRed + "1A", borderWidth: 1, borderColor: colors.otelixRed + "33" },
  etiquetteTexte: { color: colors.otelixRed, fontFamily: fonts.syneBold, fontSize: 11, textTransform: "uppercase" },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26 },
  rangee: { flexDirection: "row", alignItems: "center", gap: 10 },
  separe: { paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.white10 },
  logo: { width: 48, height: 48, borderRadius: 24, overflow: "hidden", backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  vignette: { width: 48, height: 48, borderRadius: 12, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  initiale: { color: colors.black, fontFamily: fonts.syneBold, fontSize: 15 },
  initialeRonde: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  bouton: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  supprimer: { backgroundColor: "#EF44441A" },
  voir: { backgroundColor: colors.otelixRed + "1A" },
  prix: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 12, marginTop: 2 },
  popularite: { color: VERT, fontFamily: fonts.interBold, fontSize: 11, textTransform: "uppercase" },
  favori: { color: VERT, backgroundColor: VERT + "26", borderColor: VERT + "4D", borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase", overflow: "hidden" },
});
