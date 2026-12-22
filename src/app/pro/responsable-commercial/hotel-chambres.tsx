import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BarreRecherche, Vide } from "@/components/comptable/Commun";
import { Puces } from "@/components/pro/Commun";
import { BandeauHotel, EcranHotelRC } from "@/components/responsable-commercial/Commun";
import { Icon } from "@/components/ui/Icon";
import { Loading, Message } from "@/components/ui/States";
import { EQUIPEMENTS_CHAMBRE, libelleEquipement, useChambresRC, type ChambreRC, type HotelSelectionRC } from "@/hooks/responsable-commercial";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Statut = ChambreRC["statut"];
/** Libellés et couleurs de web/app/responsable-commercial/(protege)/hotel/chambres. */
const STATUTS: Record<Statut, { libelle: string; couleur: string }> = {
  libre: { libelle: "Libre", couleur: "#10B981" },
  occupee: { libelle: "Occupée", couleur: "#E5000A" },
  reservee: { libelle: "Réservée", couleur: "#C9943A" },
  nettoyage: { libelle: "Nettoyage", couleur: "#3B6FD9" },
  maintenance: { libelle: "Maintenance", couleur: "#f87171" },
};
const ORDRE: Statut[] = ["libre", "occupee", "reservee", "nettoyage", "maintenance"];
const fcfa = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n)} FCFA`;

/** Chambres (consultation seule) — web/app/responsable-commercial/(protege)/hotel/chambres. */
export default function HotelChambresRC() {
  return <EcranHotelRC titre="Chambres">{(h, changer) => <Contenu hotelRef={h} changer={changer} />}</EcranHotelRC>;
}

function Contenu({ hotelRef, changer }: { hotelRef: HotelSelectionRC; changer: () => void }) {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useChambresRC(hotelRef.id);
  const [rech, setRech] = useState("");
  const [filtre, setFiltre] = useState<Statut | "toutes">("toutes");
  const chambres = useMemo(() => q.data ?? [], [q.data]);
  const filtrees = useMemo(() => {
    const r = rech.toLowerCase().trim();
    return chambres.filter(
      (c) => (filtre === "toutes" || c.statut === filtre) && (!r || c.numero.toLowerCase().includes(r) || c.type.toLowerCase().replace(/_/g, " ").includes(r)),
    );
  }, [chambres, rech, filtre]);

  if (q.isLoading) return <Loading />;
  if (q.error) return <Message icon="cloud-off" title="Erreur de chargement." text={q.error instanceof Error ? q.error.message : undefined} actionLabel="Réessayer" onAction={() => q.refetch()} />;

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
    >
      <BandeauHotel hotel={hotelRef} onChanger={changer} />
      <View style={s.kpis}>
        <Kpi libelle="Total" valeur={chambres.length} couleur={colors.white} />
        {ORDRE.map((st) => (
          <Kpi key={st} libelle={STATUTS[st].libelle} valeur={chambres.filter((c) => c.statut === st).length} couleur={STATUTS[st].couleur} />
        ))}
      </View>
      <BarreRecherche valeur={rech} onChange={setRech} placeholder="Rechercher une chambre, un type…" />
      <Puces
        valeur={filtre}
        onChange={setFiltre}
        options={[{ cle: "toutes" as const, libelle: "Toutes" }, ...ORDRE.map((st) => ({ cle: st, libelle: STATUTS[st].libelle }))]}
      />
      {filtrees.length === 0 ? (
        <Vide texte={chambres.length === 0 ? "Aucune chambre enregistrée pour cet hôtel." : "Aucune chambre ne correspond à ce filtre."} />
      ) : (
        filtrees.map((c) => {
          const st = STATUTS[c.statut] ?? STATUTS.libre;
          const equip = c.features ?? [];
          return (
            <View key={c.id} style={s.carte}>
              <View style={s.photo}>
                {c.photo_url ? (
                  <Image source={{ uri: c.photo_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <Icon name="bed" size={28} color={colors.white50} />
                )}
                <View style={[s.statut, { backgroundColor: `${st.couleur}33` }]}>
                  <Text style={[s.statutTexte, { color: st.couleur }]}>{T(st.libelle)}</Text>
                </View>
              </View>
              <View style={{ padding: 14, gap: 6 }}>
                <View style={s.entre}>
                  <Text style={s.numero}>{T("Chambre")} {c.numero}</Text>
                  <Text style={[s.detail, { textTransform: "capitalize" }]}>{c.type.replace(/_/g, " ")}</Text>
                </View>
                {c.tagline ? <Text style={[s.detail, { fontStyle: "italic" }]} numberOfLines={1}>{c.tagline}</Text> : null}
                <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: 10 }}>
                  <Text style={s.prix}>{fcfa(c.tarif_nuit)} <Text style={s.detail}>/ {T("nuit")}</Text></Text>
                  {c.tarif_mensuel != null ? <Text style={s.detail}>{fcfa(c.tarif_mensuel)}/{T("mois")}</Text> : null}
                </View>
                <Text style={s.detail}>
                  {c.capacite} {T(c.capacite > 1 ? "personnes" : "personne")} · {T("étage")} {c.etage}
                  {c.surface ? ` · ${c.surface} m²` : ""}
                </Text>
                {c.lits ? <Text style={s.detail}>{c.lits}</Text> : null}
                {equip.length > 0 ? (
                  <View style={s.puces}>
                    {equip.slice(0, 3).map((f) => (
                      <Text key={f} style={s.puce}>{T(libelleEquipement(f, EQUIPEMENTS_CHAMBRE))}</Text>
                    ))}
                    {equip.length > 3 ? <Text style={s.puce}>+{equip.length - 3}</Text> : null}
                  </View>
                ) : null}
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

function Kpi({ libelle, valeur, couleur }: { libelle: string; valeur: number; couleur: string }) {
  const { T } = useT();
  return (
    <View style={s.kpi}>
      <Text style={[s.kpiValeur, { color: couleur }]}>{valeur}</Text>
      <Text style={s.kpiLibelle} numberOfLines={1}>{T(libelle)}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kpi: { flexGrow: 1, flexBasis: "30%", alignItems: "center", paddingVertical: 12, borderRadius: 14, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  kpiValeur: { fontFamily: fonts.syneBold, fontSize: 22 },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11, marginTop: 2 },
  carte: { borderRadius: 18, overflow: "hidden", backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  photo: { height: 130, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  statut: { position: "absolute", top: 10, right: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statutTexte: { fontFamily: fonts.interSemiBold, fontSize: 11 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  numero: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  prix: { color: colors.otelixRed, fontFamily: fonts.interSemiBold, fontSize: 14 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  puces: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingTop: 2 },
  puce: { overflow: "hidden", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.white08, color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
});
