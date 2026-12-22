import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarteKpi, EnteteCompta, RangKpi, Vide, stylesCompta } from "@/components/comptable/Commun";
import { Puces } from "@/components/pro/Commun";
import { EcranRC } from "@/components/responsable-commercial/Commun";
import { STATUTS_SUPPORT, useTicketsSupportStaff } from "@/hooks/commercial";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const ROUGE = "#a80008";

/** Support commerciaux — web/app/responsable-commercial/(protege)/support. */
export default function SupportRC() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useTicketsSupportStaff();
  const [statut, setStatut] = useState("ouvert");
  const tickets = useMemo(() => q.data ?? [], [q.data]);
  const filtres = useMemo(() => tickets.filter((t) => statut === "Tous" || t.statut === statut), [tickets, statut]);

  return (
    <EcranRC titre="Support commerciaux" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <EnteteCompta titre="Support commerciaux" sous="Tickets ouverts par les commerciaux, à traiter." />
        <RangKpi>
          <CarteKpi libelle="Non lus" valeur={String(tickets.filter((t) => t.nonLu).length)} fond={ROUGE} />
          <CarteKpi libelle="Ouverts" valeur={String(tickets.filter((t) => t.statut === "ouvert").length)} fond={ROUGE} />
          <CarteKpi libelle="En cours" valeur={String(tickets.filter((t) => t.statut === "en_cours").length)} fond={ROUGE} />
          <CarteKpi libelle="Total" valeur={String(tickets.length)} fond={ROUGE} />
        </RangKpi>
        <Puces
          valeur={statut}
          onChange={setStatut}
          options={[
            { cle: "Tous", libelle: "Tous" },
            ...(["ouvert", "en_cours", "resolu", "ferme"] as const).map((s) => ({
              cle: s,
              libelle: STATUTS_SUPPORT[s].libelle,
              nombre: tickets.filter((t) => t.statut === s).length,
            })),
          ]}
        />
        <Text style={s.compteur}>{filtres.length} {T("ticket(s)")}</Text>
        {filtres.length === 0 ? (
          <Vide texte="Aucun ticket ne correspond au filtre." />
        ) : (
          filtres.map((t) => {
            const m = STATUTS_SUPPORT[t.statut] ?? STATUTS_SUPPORT.ouvert;
            return (
              <Pressable key={t.id} onPress={() => router.push(`/pro/responsable-commercial/ticket/${t.id}` as never)} style={stylesCompta.carte}>
                <View style={stylesCompta.entre}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                    {t.nonLu ? <View style={s.point} accessibilityLabel={T("Non lu")} /> : null}
                    <Text style={[s.sujet, !t.nonLu && { color: colors.white70, fontFamily: fonts.interSemiBold }]} numberOfLines={1}>{t.sujet}</Text>
                  </View>
                  <View style={[s.pastille, { backgroundColor: `${m.couleur}22` }]}>
                    <Text style={[s.pastilleTexte, { color: m.couleur }]}>{T(m.libelle)}</Text>
                  </View>
                </View>
                <Text style={stylesCompta.detail} numberOfLines={1}>{t.auteurNom ?? "—"}</Text>
                {t.dernierMessage ? <Text style={stylesCompta.ref} numberOfLines={1}>{t.dernierMessage}</Text> : null}
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </EcranRC>
  );
}

const s = StyleSheet.create({
  compteur: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 12 },
  point: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.otelixRed },
  sujet: { flexShrink: 1, color: colors.white, fontFamily: fonts.interBold, fontSize: 14 },
  pastille: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 11 },
});
