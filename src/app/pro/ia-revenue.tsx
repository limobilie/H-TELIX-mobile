import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, stylesPro } from "@/components/pro/Commun";
import { CarteChiffre, GrilleChiffres, libelleType, OR, stylesIa, VERT, BLEU } from "@/components/pro/Ia";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { SEUILS_TARIF, useRevenue, type ActionTarif } from "@/hooks/pro-ia";
import { fcfa } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

const TEINTE: Record<ActionTarif, string> = { Augmenter: VERT, Stable: OR, Réduire: colors.otelixRed };

/**
 * Revenue & Tarifs (web/app/ia/revenue) : grille tarifaire réelle par type de
 * chambre, occupation des 30 dernières nuits et piste d'ajustement selon une
 * règle affichée (pas de chiffre estimé ni de canal fictif).
 */
export default function IaRevenueScreen() {
  const insets = useSafeAreaInsets();
  const { T, Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const q = useRevenue(hotelId);
  const d = q.data;

  return (
    <EcranHotel titre="Revenue & Tarifs" chargement={chargement || q.isLoading} hotelId={hotelId} erreur={q.isError} onReessayer={() => q.refetch()}>
      {d ? (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.otelixRed} />}
        >
          <GrilleChiffres>
            <CarteChiffre icone="payments" couleur={OR} valeur={fcfa(d.revenuMois)} libelle="Revenus du mois" detail={Tauto("Réservations arrivant ce mois-ci")} />
            <CarteChiffre icone="hotel" couleur={VERT} valeur={`${d.occupation30}%`} libelle="Occupation sur 30 nuits" />
            <CarteChiffre icone="category" couleur={BLEU} valeur={String(d.nbTypes)} libelle="Types de chambre" />
          </GrilleChiffres>

          <View style={stylesIa.bloc}>
            <Text style={stylesIa.titreBloc}><Tr>Grille tarifaire</Tr></Text>
            {d.lignes.length === 0 ? (
              <Text style={stylesPro.vide}><Tr>Aucune chambre configurée.</Tr></Text>
            ) : (
              d.lignes.map((l) => (
                <View key={l.type} style={[stylesPro.carte, { backgroundColor: colors.background }]}>
                  <View style={stylesPro.ligne}>
                    <Text style={stylesPro.titre}><Tr>{libelleType(l.type)}</Tr></Text>
                    <Pastille libelle={l.action} couleur={TEINTE[l.action]} />
                  </View>
                  <Text style={stylesPro.detail}>
                    {fcfa(l.tarifMoyen)} · {l.nbChambres} {Tauto(l.nbChambres > 1 ? "chambres" : "chambre")}
                  </Text>
                  <Text style={stylesPro.petit}>
                    {T("Min") + " "} {fcfa(l.min)} {T("· Max") + " "} {fcfa(l.max)} · {Tauto("Occupation sur 30 nuits")} {l.occupation30}%
                  </Text>
                </View>
              ))
            )}
            <Text style={stylesIa.petit}>
              {Tauto("Règle appliquée : occupation sur 30 nuits")} ≥ {SEUILS_TARIF.augmenter}% → {Tauto("Augmenter")}, ≤ {SEUILS_TARIF.reduire}% → {Tauto("Réduire")}, {Tauto("sinon Stable")}.
            </Text>
          </View>
        </ScrollView>
      ) : null}
    </EcranHotel>
  );
}
