import { Image } from "expo-image";
import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BarreRecherche } from "@/components/comptable/Commun";
import { EcranSuperadmin, STATUTS_HOTEL } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Loading } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import {
  choisirHotelRC,
  STATUT_HOTEL_RC,
  useHotelSelectionneRC,
  useHotelsRC,
  type HotelSelectionRC,
} from "@/hooks/responsable-commercial";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** Écran de l'espace responsable commercial (mêmes états que le superadmin). */
export function EcranRC(p: ComponentProps<typeof EcranSuperadmin>) {
  return <EcranSuperadmin {...p} />;
}

/** Rafraîchit périodiquement (le tableau de bord web recharge toutes les 15 s). */
export function useRafraichirRC(refetch: () => unknown, ms = 15000) {
  useEffect(() => {
    const t = setInterval(() => { refetch(); }, ms);
    return () => clearInterval(t);
  }, [refetch, ms]);
}

/** Liste des hôtels à consulter (HotelPicker du web) : recherche et « aucun ». */
export function FeuilleChoixHotel({ visible, onClose, onChoisi }: { visible: boolean; onClose: () => void; onChoisi?: (h: HotelSelectionRC | null) => void }) {
  const { T } = useT();
  const q = useHotelsRC();
  const actuel = useHotelSelectionneRC();
  const [rech, setRech] = useState("");
  const liste = useMemo(() => {
    const r = rech.trim().toLowerCase();
    const h = q.data ?? [];
    return r ? h.filter((x) => [x.nom, x.ville, x.pays].some((v) => v?.toLowerCase().includes(r))) : h;
  }, [q.data, rech]);

  const choisir = (h: HotelSelectionRC | null) => {
    choisirHotelRC(h);
    onChoisi?.(h);
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Choisir un hôtel" icon="apartment">
      <BarreRecherche valeur={rech} onChange={setRech} placeholder="Rechercher un hôtel, une ville, un pays…" />
      {q.isLoading ? (
        <Loading />
      ) : (
        <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => choisir(null)} style={s.option}>
            <Icon name="block" size={18} color={colors.white50} />
            <Text style={[s.detail, { flex: 1 }]}><Tr>{"Aucun hôtel"}</Tr></Text>
            {!actuel ? <Icon name="check" size={18} color={colors.otelixRed} /> : null}
          </Pressable>
          {liste.length === 0 ? (
            <Text style={[s.detail, { padding: 14 }]}><Tr>{"Aucun hôtel trouvé."}</Tr></Text>
          ) : (
            liste.map((h) => {
              const st = STATUTS_HOTEL[h.statut ?? ""];
              return (
                <Pressable
                  key={h.id}
                  onPress={() => choisir({ id: h.id, nom: h.nom, ville: h.ville, pays: h.pays, logo_url: h.logo_url })}
                  style={[s.option, actuel?.id === h.id && { backgroundColor: "rgba(229,0,10,0.12)" }]}
                >
                  <Logo url={h.logo_url} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.nom} numberOfLines={1}>{h.nom}</Text>
                    <Text style={s.detail} numberOfLines={1}>
                      {[h.ville, h.pays].filter(Boolean).join(", ") || "—"}
                      {h.nb_chambres != null ? ` · ${h.nb_chambres} ${T("ch.")}` : ""}
                    </Text>
                  </View>
                  {st ? <Text style={[s.statut, { color: st.couleur }]}>{T(STATUT_HOTEL_RC[h.statut ?? ""] ?? st.libelle)}</Text> : null}
                </Pressable>
              );
            })
          )}
        </ScrollView>
      )}
    </Sheet>
  );
}

export function Logo({ url, taille = 36 }: { url: string | null | undefined; taille?: number }) {
  return (
    <View style={[s.logo, { width: taille, height: taille, borderRadius: taille / 4 }]}>
      {url ? <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} contentFit="contain" /> : <Icon name="apartment" size={taille / 2} color={colors.white50} />}
    </View>
  );
}

/** Bandeau « hôtel consulté » avec bouton pour en changer. */
export function BandeauHotel({ hotel, onChanger }: { hotel: HotelSelectionRC; onChanger: () => void }) {
  return (
    <Pressable onPress={onChanger} style={s.bandeau}>
      <Logo url={hotel.logo_url} taille={32} />
      <View style={{ flex: 1 }}>
        <Text style={s.petit}><Tr>{"Consultation seule"}</Tr></Text>
        <Text style={s.nom} numberOfLines={1}>{hotel.nom}</Text>
      </View>
      <Text style={s.lien}><Tr>{"Changer"}</Tr></Text>
    </Pressable>
  );
}

/**
 * Pages « hôtel » du responsable commercial (RequireSelectedHotel du web) :
 * sans hôtel choisi, invite à en sélectionner un.
 */
export function EcranHotelRC({ titre, children }: { titre: string; children: (hotel: HotelSelectionRC, changer: () => void) => ReactNode }) {
  const hotel = useHotelSelectionneRC();
  const [choix, setChoix] = useState(false);
  const changer = () => setChoix(true);
  return (
    <EcranRC titre={titre} chargement={false} erreur={null} onReessayer={() => {}}>
      {hotel ? (
        children(hotel, changer)
      ) : (
        <View style={s.vide}>
          <Icon name="apartment" size={44} color={colors.white20} />
          <Text style={s.h2}><Tr>{"Aucun hôtel sélectionné"}</Tr></Text>
          <Text style={[s.detail, { textAlign: "center" }]}><Tr>{"Choisissez un hôtel pour consulter ses informations, ses chambres et ses réservations."}</Tr></Text>
          <Button label="Choisir un hôtel" icon="apartment" onPress={changer} />
        </View>
      )}
      <FeuilleChoixHotel visible={choix} onClose={() => setChoix(false)} />
    </EcranRC>
  );
}

const s = StyleSheet.create({
  option: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white10 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, lineHeight: 18 },
  petit: { color: colors.white50, fontFamily: fonts.interSemiBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.6 },
  statut: { fontFamily: fonts.interSemiBold, fontSize: 11 },
  lien: { color: colors.otelixRed, fontFamily: fonts.interSemiBold, fontSize: 13 },
  logo: { overflow: "hidden", backgroundColor: colors.white, alignItems: "center", justifyContent: "center", padding: 3 },
  bandeau: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  vide: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 32 },
  h2: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
});
