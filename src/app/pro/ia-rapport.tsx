import { RefreshControl, ScrollView, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel } from "@/components/pro/Commun";
import { CarteChiffre, GrilleChiffres, OR, stylesIa, VERT, BLEU } from "@/components/pro/Ia";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { useRapportIa } from "@/hooks/pro-ia";
import { fcfa, nombre } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

/**
 * Rapport analytique (web/app/ia/rapport) : chiffre d'affaires, réservations,
 * occupation, note des avis clients, personnel et tickets résolus.
 */
export default function IaRapportScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const q = useRapportIa(hotelId);
  const d = q.data;

  return (
    <EcranHotel titre="Rapport analytique" chargement={chargement || q.isLoading} hotelId={hotelId} erreur={q.isError} onReessayer={() => q.refetch()}>
      {d ? (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.otelixRed} />}
        >
          <GrilleChiffres>
            <CarteChiffre icone="payments" couleur={VERT} valeur={fcfa(d.chiffreAffaires)} libelle="Chiffre d'affaires" />
            <CarteChiffre icone="calendar-month" couleur={OR} valeur={nombre(d.reservations)} libelle="Réservations" />
            <CarteChiffre icone="hotel" couleur={OR} valeur={`${d.occupation}%`} libelle="Taux d'occupation" />
            <CarteChiffre
              icone="star"
              couleur={VERT}
              valeur={d.noteMoyenne === null ? "—" : `${d.noteMoyenne}/5`}
              libelle="Note des avis clients"
              detail={d.nbAvis ? `${d.nbAvis} ${Tauto(d.nbAvis > 1 ? "avis" : "avis")}` : Tauto("Aucun avis pour le moment")}
            />
            <CarteChiffre icone="group" couleur={colors.white} valeur={nombre(d.personnel)} libelle="Personnel actif" />
            <CarteChiffre icone="build" couleur={BLEU} valeur={nombre(d.ticketsResolus)} libelle="Tickets résolus" />
          </GrilleChiffres>
          <Text style={stylesIa.petit}>
            <Tr>Chiffre d&apos;affaires et réservations hors annulations, depuis l&apos;ouverture du compte. Occupation : chambres occupées ou réservées en ce moment.</Tr>
          </Text>
        </ScrollView>
      ) : null}
    </EcranHotel>
  );
}
