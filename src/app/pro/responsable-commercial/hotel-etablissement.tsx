import { Image } from "expo-image";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BandeauHotel, EcranHotelRC, Logo } from "@/components/responsable-commercial/Commun";
import { CarteSA } from "@/components/superadmin/Commun";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import {
  EQUIPEMENTS_HOTEL,
  libelleEquipement,
  OPERATEUR_RC,
  useHotelRC,
  type HotelSelectionRC,
} from "@/hooks/responsable-commercial";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** Mon établissement (consultation seule) — web/app/responsable-commercial/(protege)/hotel/etablissement. */
export default function HotelEtablissementRC() {
  return <EcranHotelRC titre="Mon établissement">{(h, changer) => <Contenu hotelRef={h} changer={changer} />}</EcranHotelRC>;
}

function Contenu({ hotelRef, changer }: { hotelRef: HotelSelectionRC; changer: () => void }) {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useHotelRC(hotelRef.id);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data?.hotel) {
    return <Message icon="cloud-off" title="Hôtel introuvable." text={q.error instanceof Error ? q.error.message : undefined} actionLabel="Réessayer" onAction={() => q.refetch()} />;
  }
  const h = q.data.hotel;
  const equipements = h.features ?? [];
  const galerie = (h.gallery ?? []).filter(Boolean);

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
    >
      <BandeauHotel hotel={hotelRef} onChanger={changer} />

      {h.cover_url ? (
        <View style={s.couverture}>
          <Image source={{ uri: h.cover_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
          {h.logo_url ? <View style={s.logoCouv}><Logo url={h.logo_url} taille={52} /></View> : null}
        </View>
      ) : null}

      <CarteSA titre="Informations">
        <Champ icone="apartment" libelle="Nom" valeur={h.nom} />
        <Champ icone="category" libelle="Type d'établissement" valeur={h.type_etablissement} />
        <Champ icone="location-on" libelle="Adresse" valeur={[h.adresse, h.quartier, h.ville, h.pays].filter(Boolean).join(", ")} />
        <Champ icone="stars" libelle="Étoiles" valeur={h.etoiles ? "★".repeat(h.etoiles) : "—"} />
        <Champ icone="call" libelle="Téléphone" valeur={h.telephone} />
        <Champ icone="mail" libelle="Email" valeur={h.email} />
        <Champ icone="bed" libelle="Nombre de chambres déclaré" valeur={h.nb_chambres != null ? String(h.nb_chambres) : null} />
        <Champ icone="workspace-premium" libelle="Plan" valeur={h.plan} />
        <Champ icone="payments" libelle="Opérateur de paiement" valeur={h.operateur_paiement ? OPERATEUR_RC[h.operateur_paiement] ?? h.operateur_paiement : null} />
        {h.latitude != null && h.longitude != null ? (
          <Pressable onPress={() => Linking.openURL(`https://www.google.com/maps?q=${h.latitude},${h.longitude}`)} style={s.champ}>
            <Icon name="map" size={18} color={colors.white50} />
            <View style={{ flex: 1 }}>
              <Text style={s.libelle}><Tr>{"Position"}</Tr></Text>
              <Text style={[s.valeur, { color: colors.otelixRed }]}><Tr>{"Voir sur la carte"}</Tr></Text>
            </View>
          </Pressable>
        ) : null}
      </CarteSA>

      {h.description || h.description_longue ? (
        <CarteSA titre="Description">
          {h.description ? (
            <View style={{ gap: 4 }}>
              <Text style={s.sousTitre}><Tr>{"Description courte"}</Tr></Text>
              <Text style={s.texte}>{h.description}</Text>
            </View>
          ) : null}
          {h.description_longue ? (
            <View style={{ gap: 4, marginTop: 10 }}>
              <Text style={s.sousTitre}><Tr>{"Description détaillée"}</Tr></Text>
              <Text style={s.texte}>{h.description_longue}</Text>
            </View>
          ) : null}
        </CarteSA>
      ) : null}

      <CarteSA titre="Équipements">
        {equipements.length === 0 ? (
          <Text style={s.libelle}><Tr>{"Aucun équipement renseigné."}</Tr></Text>
        ) : (
          <View style={s.puces}>
            {equipements.map((f) => (
              <View key={f} style={s.puce}>
                <Icon name="check-circle" size={13} color={colors.white70} />
                <Text style={s.puceTexte}>{T(libelleEquipement(f, EQUIPEMENTS_HOTEL))}</Text>
              </View>
            ))}
          </View>
        )}
      </CarteSA>

      {galerie.length > 0 ? (
        <CarteSA titre="Galerie">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {galerie.map((url, i) => (
              <Image key={url + i} source={{ uri: url }} style={s.photo} contentFit="cover" />
            ))}
          </ScrollView>
        </CarteSA>
      ) : null}
    </ScrollView>
  );
}

function Champ({ icone, libelle, valeur }: { icone: IconName; libelle: string; valeur: string | null | undefined }) {
  return (
    <View style={s.champ}>
      <Icon name={icone} size={18} color={colors.white50} />
      <View style={{ flex: 1 }}>
        <Text style={s.libelle}><Tr>{libelle}</Tr></Text>
        <Text style={s.valeur} selectable>{valeur || "—"}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  couverture: { height: 180, borderRadius: 18, overflow: "hidden", backgroundColor: colors.card },
  logoCouv: { position: "absolute", left: 12, bottom: 12 },
  champ: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  libelle: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  valeur: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14, marginTop: 1 },
  sousTitre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 20 },
  puces: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  puce: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.white08 },
  puceTexte: { color: colors.white85, fontFamily: fonts.inter, fontSize: 12 },
  photo: { width: 110, height: 110, borderRadius: 12, backgroundColor: colors.card },
});
