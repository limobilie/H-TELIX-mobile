import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces, stylesPro } from "@/components/pro/Commun";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { useFavorisPartenaire, useRetirerFavori, type FavoriPartenaire } from "@/hooks/partenaire";
import { alerte } from "@/lib/alerte";
import { dateCourte } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Favoris du partenaire (web/app/partenaire/favoris) : établissements et
 * partenaires qu'il suit, et favoris reçus par sa fiche (anonymisés :
 * membre ou visiteur, comme sur le site).
 */
export default function FavorisPartenaireScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const fav = useFavorisPartenaire();
  const retirer = useRetirerFavori();
  const [vue, setVue] = useState<"mes" | "recus">("mes");

  const d = fav.data;
  const mes = (d?.mesFavoris ?? []).filter((x) => x.hotels || x.partenaires);

  const confirmerRetrait = (x: FavoriPartenaire) =>
    alerte(Tauto("Retirer des favoris ?"), x.hotels?.nom ?? x.partenaires?.nom ?? "", [
      { text: Tauto("Annuler"), style: "cancel" },
      { text: Tauto("Retirer"), style: "destructive", onPress: () => retirer.mutate(x, { onError: (e) => alerte(Tauto("Erreur"), e.message) }) },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Favoris" />
      {fav.isLoading ? (
        <Loading />
      ) : fav.isError || !d ? (
        <Message icon="cloud-off" title="Chargement impossible" text="Vérifiez votre connexion." actionLabel="Réessayer" onAction={() => { fav.refetch(); }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={fav.isRefetching} onRefresh={() => { fav.refetch(); }} tintColor={colors.white} />}
        >
          <Puces
            valeur={vue}
            onChange={setVue}
            options={[
              { cle: "mes" as const, libelle: `${Tauto("Mes favoris")} (${mes.length})` },
              { cle: "recus" as const, libelle: `${Tauto("Favoris reçus")} (${d.recusCount})` },
            ]}
          />
          {vue === "mes" ? (
            mes.length === 0 ? (
              <Text style={stylesPro.vide}><Tr>Aucun favori pour le moment.</Tr></Text>
            ) : (
              mes.map((x) => {
                const h = x.hotels;
                const p = x.partenaires;
                const tarifs = (h?.chambres ?? []).map((c) => c.tarif_nuit ?? 0).filter((t) => t > 0);
                const image = h ? h.cover_url : p?.logo_url;
                return (
                  <Pressable
                    key={x.id}
                    accessibilityRole="button"
                    onPress={() => router.push((h ? `/hotels/${h.id}` : `/partenaires/${p!.id}`) as never)}
                    style={({ pressed }) => [stylesPro.carte, styles.rangee, pressed && { opacity: 0.7 }]}
                  >
                    {image ? <Image source={{ uri: image }} style={styles.vignette} contentFit="cover" /> : <View style={[styles.vignette, styles.vide]}><Icon name={h ? "apartment" : "storefront"} size={22} color={colors.white50} /></View>}
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={stylesPro.titre} numberOfLines={1}>{h?.nom ?? p?.nom}</Text>
                      <Text style={stylesPro.petit} numberOfLines={1}>
                        {h ? [h.ville, h.pays].filter(Boolean).join(", ") + (h.etoiles ? ` · ${"★".repeat(h.etoiles)}` : "") : Tauto("Partenaire")}
                      </Text>
                      {tarifs.length > 0 ? <Text style={styles.prix}>{Tauto("dès")} {Math.min(...tarifs).toLocaleString("fr-FR")} F / {Tauto("nuit")}</Text> : null}
                    </View>
                    <Pressable accessibilityRole="button" accessibilityLabel={Tauto("Retirer des favoris")} hitSlop={10} onPress={() => confirmerRetrait(x)}>
                      <Icon name="favorite" size={22} color={colors.otelixRed} />
                    </Pressable>
                  </Pressable>
                );
              })
            )
          ) : (
            <>
              <View style={styles.total}>
                <Icon name="favorite" size={22} color={colors.otelixRed} />
                <Text style={styles.totalValeur}>{d.recusCount.toLocaleString("fr-FR")}</Text>
                <Text style={stylesPro.petit}><Tr>Ajouts en Favoris</Tr></Text>
              </View>
              {d.recus.length === 0 ? (
                <Text style={stylesPro.vide}><Tr>Aucun favori reçu pour le moment.</Tr></Text>
              ) : (
                d.recus.map((r) => (
                  <View key={r.id} style={[stylesPro.carte, styles.rangee]}>
                    <Icon name={r.membre ? "person" : "person-outline"} size={20} color={colors.white70} />
                    <Text style={[stylesPro.detail, { flex: 1 }]}>{Tauto(r.membre ? "Membre OTELIX" : "Visiteur")}</Text>
                    <Text style={stylesPro.petit}>{dateCourte(r.createdAt)}</Text>
                  </View>
                ))
              )}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rangee: { flexDirection: "row", alignItems: "center", gap: 12 },
  vignette: { width: 56, height: 56, borderRadius: 12 },
  vide: { alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  prix: { color: "#EBA525", fontFamily: fonts.interBold, fontSize: 12 },
  total: { alignItems: "center", gap: 4, padding: 16, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  totalValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 28 },
});
