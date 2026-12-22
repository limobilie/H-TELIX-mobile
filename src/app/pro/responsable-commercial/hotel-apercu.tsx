import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarteKpi, RangKpi } from "@/components/comptable/Commun";
import { BandeauHotel, EcranHotelRC, Logo } from "@/components/responsable-commercial/Commun";
import { AccesRapide, CarteSA, COULEURS_SA } from "@/components/superadmin/Commun";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { STATUT_HOTEL_RC, useHotelRC, type HotelSelectionRC } from "@/hooks/responsable-commercial";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const ROUGE = "#a80008";

/** Aperçu hôtel — web/app/responsable-commercial/(protege)/hotel/apercu. */
export default function HotelApercuRC() {
  return <EcranHotelRC titre="Aperçu hôtel">{(h, changer) => <Contenu hotelRef={h} changer={changer} />}</EcranHotelRC>;
}

function Contenu({ hotelRef, changer }: { hotelRef: HotelSelectionRC; changer: () => void }) {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useHotelRC(hotelRef.id);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data?.hotel) {
    return <Message icon="cloud-off" title="Hôtel introuvable." text={q.error instanceof Error ? q.error.message : undefined} actionLabel="Réessayer" onAction={() => q.refetch()} />;
  }
  const { hotel, stats } = q.data;
  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
    >
      <BandeauHotel hotel={hotelRef} onChanger={changer} />
      <LinearGradient colors={["#E5000A", "#a80008"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.heros}>
        <Logo url={hotel.logo_url} taille={60} />
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={s.nom} numberOfLines={2}>{hotel.nom}</Text>
          {hotel.ville || hotel.pays ? <Text style={s.lieu}>{[hotel.ville, hotel.pays].filter(Boolean).join(", ")}</Text> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {hotel.statut ? <Text style={s.pilule}>{T(STATUT_HOTEL_RC[hotel.statut] ?? hotel.statut)}</Text> : null}
            {hotel.plan ? <Text style={[s.pilule, { textTransform: "capitalize" }]}>{hotel.plan}</Text> : null}
            {hotel.type_etablissement ? <Text style={[s.pilule, { textTransform: "capitalize" }]}>{hotel.type_etablissement}</Text> : null}
          </View>
        </View>
      </LinearGradient>

      <RangKpi>
        <CarteKpi icone="bed" libelle="Chambres" valeur={String(stats.nbChambres)} fond={ROUGE} />
        <CarteKpi icone="calendar-month" libelle="Réservations" valeur={String(stats.nbReservations)} fond={ROUGE} />
        <CarteKpi icone="payments" libelle="CA ce mois" valeur={`${stats.caCeMois.toLocaleString("fr-FR")} FCFA`} fond={ROUGE} />
      </RangKpi>

      {hotel.description ? (
        <CarteSA titre="Description">
          <Text style={s.texte}>{hotel.description}</Text>
        </CarteSA>
      ) : null}

      <View style={{ gap: 10 }}>
        <Text style={s.section}><Tr>{"Consulter"}</Tr></Text>
        <AccesRapide icone="apartment" libelle="Mon établissement" desc="Informations, équipements, galerie" couleur={COULEURS_SA.bleu} onPress={() => router.push("/pro/responsable-commercial/hotel-etablissement" as never)} />
        <AccesRapide icone="calendar-month" libelle="Réservations" desc="Séjours, clients et paiements" couleur={COULEURS_SA.emeraude} onPress={() => router.push("/pro/responsable-commercial/hotel-reservations" as never)} />
        <AccesRapide icone="bed" libelle="Chambres" desc="Statuts, tarifs et équipements" couleur={colors.hospitalityGold} onPress={() => router.push("/pro/responsable-commercial/hotel-chambres" as never)} />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  heros: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 20, padding: 18 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  lieu: { color: "rgba(255,255,255,0.8)", fontFamily: fonts.inter, fontSize: 13 },
  pilule: { overflow: "hidden", paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.15)", color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 11 },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 20 },
  section: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
});
