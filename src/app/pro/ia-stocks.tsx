import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, stylesPro } from "@/components/pro/Commun";
import { CarteChiffre, GrilleChiffres, stylesIa, VERT } from "@/components/pro/Ia";
import { Button } from "@/components/ui/Button";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro, useRestauration } from "@/hooks/pro";
import { useActionsCarte } from "@/hooks/pro-carte";
import { alerte } from "@/lib/alerte";
import { fcfa } from "@/lib/format";
import { colors } from "@/theme";

/**
 * Stocks & Menu (web/app/ia/stocks) : articles de la carte (menu_items),
 * disponibles ou non, avec activation et désactivation.
 */
export default function IaStocksScreen() {
  const insets = useSafeAreaInsets();
  const { chargement, hotelId } = useHotelPro();
  const q = useRestauration(hotelId);
  const { disponibilite } = useActionsCarte("menu", hotelId);
  const plats = q.data?.plats ?? [];
  const dispo = plats.filter((p) => p.disponible).length;

  return (
    <EcranHotel titre="Stocks & Menu" chargement={chargement || q.isLoading} hotelId={hotelId} erreur={q.isError} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.otelixRed} />}
      >
        <GrilleChiffres>
          <CarteChiffre icone="restaurant-menu" couleur={colors.white} valeur={String(plats.length)} libelle="Total articles" />
          <CarteChiffre icone="check-circle" couleur={VERT} valeur={String(dispo)} libelle="Disponibles" />
          <CarteChiffre icone="block" couleur={colors.otelixRed} valeur={String(plats.length - dispo)} libelle="Indisponibles" />
        </GrilleChiffres>

        {plats.length === 0 ? (
          <View style={stylesIa.bloc}>
            <Text style={stylesPro.vide}><Tr>Aucun article</Tr></Text>
            <Text style={[stylesIa.petit, { textAlign: "center" }]}><Tr>Ajoutez des articles dans votre menu.</Tr></Text>
          </View>
        ) : (
          plats.map((p) => (
            <View key={p.id} style={stylesPro.carte}>
              <View style={stylesPro.ligne}>
                <Text style={stylesPro.titre}>{p.nom}</Text>
                <Pastille libelle={p.disponible ? "Disponible" : "Indisponible"} couleur={p.disponible ? VERT : colors.otelixRed} />
              </View>
              <Text style={stylesPro.detail}>
                <Tr>{p.categorie}</Tr> · {fcfa(p.prix)}
              </Text>
              <View style={stylesPro.actions}>
                <Button
                  label={p.disponible ? "Désactiver" : "Activer"}
                  variant="secondary"
                  loading={disponibilite.isPending && disponibilite.variables?.id === p.id}
                  onPress={() => disponibilite.mutate(p, { onError: (e) => alerte("Stocks", e instanceof Error ? e.message : String(e)) })}
                />
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </EcranHotel>
  );
}
