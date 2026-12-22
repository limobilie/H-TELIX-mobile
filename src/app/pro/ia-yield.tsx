import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel } from "@/components/pro/Commun";
import { Barres, CarteChiffre, GrilleChiffres, OR, stylesIa, VERT, BLEU } from "@/components/pro/Ia";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { useYield } from "@/hooks/pro-ia";
import { fcfa, jourSemaine, nombre } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

/**
 * Yield Management (web/app/ia/yield) : occupation, ADR, RevPAR, les 7
 * dernières nuits et la prévision des 7 prochaines, à partir des chambres et
 * des réservations réelles.
 */
export default function IaYieldScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const q = useYield(hotelId);
  const d = q.data;

  return (
    <EcranHotel titre="Yield Management" chargement={chargement || q.isLoading} hotelId={hotelId} erreur={q.isError} onReessayer={() => q.refetch()}>
      {d ? (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.otelixRed} />}
        >
          <GrilleChiffres>
            <CarteChiffre icone="hotel" couleur={OR} valeur={`${d.occupation}%`} libelle="Taux d'occupation" detail={`${d.totalChambres} ${Tauto("chambres")}`} />
            <CarteChiffre icone="payments" couleur={VERT} valeur={fcfa(d.revpar)} libelle="RevPAR" />
            <CarteChiffre icone="price-check" couleur={BLEU} valeur={fcfa(d.adr)} libelle="ADR (revenu moyen par nuit)" />
            <CarteChiffre icone="trending-up" couleur={VERT} valeur={`${d.prevision}%`} libelle="Prévision 7 prochaines nuits" />
          </GrilleChiffres>

          <Barres
            titre="Occupation des 7 dernières nuits"
            couleur={OR}
            max={100}
            points={d.septJours.map((j) => ({ libelle: jourSemaine(j.jour), valeur: j.occupation, texte: `${j.occupation}%` }))}
          />
          <Barres
            titre="Revenus des 7 dernières nuits (FCFA)"
            couleur={VERT}
            points={d.septJours.map((j) => ({ libelle: jourSemaine(j.jour), valeur: j.revenu, texte: j.revenu >= 1000 ? `${Math.round(j.revenu / 1000)}k` : nombre(j.revenu) }))}
          />

          <View style={stylesIa.bloc}>
            <Text style={stylesIa.titreBloc}><Tr>Recommandations</Tr></Text>
            <Reco
              icone="weekend"
              titre="Tarifs"
              texte={`${Tauto("Taux d'occupation")} ${d.occupation}% — ${Tauto(d.occupation > 70 ? "Augmenter les tarifs" : "Maintenir les tarifs")}.`}
            />
            <Reco icone="event-busy" titre="Optimisation semaine" texte={`ADR ${fcfa(d.adr)} · RevPAR ${fcfa(d.revpar)}`} />
            <Reco icone="local-offer" titre="Revenus total" texte={`${d.totalChambres} ${Tauto("chambres")} · ${fcfa(d.revenuTotal)}`} />
            <Text style={stylesIa.petit}>
              <Tr>Calculé à partir de vos chambres et de vos réservations (hors annulées). La prévision ne compte que les réservations déjà enregistrées.</Tr>
            </Text>
          </View>
        </ScrollView>
      ) : null}
    </EcranHotel>
  );
}

function Reco({ icone, titre, texte }: { icone: "weekend" | "event-busy" | "local-offer"; titre: string; texte: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
      <Icon name={icone} size={20} color={OR} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[stylesIa.texte, { color: colors.white, fontWeight: "600" }]}><Tr>{titre}</Tr></Text>
        <Text style={stylesIa.texte}>{texte}</Text>
      </View>
    </View>
  );
}
