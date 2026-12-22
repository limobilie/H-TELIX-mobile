import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarteKpi, EnteteCompta, RangKpi, Vide, stylesCompta } from "@/components/comptable/Commun";
import { BandeauHotel, EcranRC, FeuilleChoixHotel, useRafraichirRC } from "@/components/responsable-commercial/Commun";
import { CarteSA } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { moisCourant, montantLocal, useTicketsSupportStaff } from "@/hooks/commercial";
import { useHotelSelectionneRC } from "@/hooks/responsable-commercial";
import { useCommerciauxSA } from "@/hooks/superadmin";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const ROUGE = "#a80008";

/** Vue d'ensemble — web/app/responsable-commercial/(protege)/dashboard. */
export default function TableauRC() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useCommerciauxSA();
  const tq = useTicketsSupportStaff();
  const hotel = useHotelSelectionneRC();
  const [choix, setChoix] = useState(false);
  useRafraichirRC(q.refetch);
  useRafraichirRC(tq.refetch);

  const mois = moisCourant();
  const m7 = mois.slice(0, 7);
  const commerciaux = useMemo(() => q.data?.commerciaux ?? [], [q.data]);
  const parrainages = useMemo(() => q.data?.parrainages ?? [], [q.data]);
  const commissions = useMemo(() => q.data?.commissions ?? [], [q.data]);
  const demandesPin = q.data?.demandesPin ?? [];
  const tickets = useMemo(() => tq.data ?? [], [tq.data]);

  const stats = useMemo(
    () =>
      commerciaux.map((c) => ({
        ...c,
        gainsCeMois: commissions.filter((k) => k.commercial_id === c.id && k.mois === mois).reduce((s, k) => s + k.montant_fcfa, 0),
        hotelsCeMois: parrainages.filter((p) => p.commercial_id === c.id && p.created_at.slice(0, 7) === m7).length,
      })),
    [commerciaux, commissions, parrainages, mois, m7],
  );
  const totalCeMois = stats.reduce((s, c) => s + c.gainsCeMois, 0);
  const hotelsCeMois = parrainages.filter((p) => p.created_at.slice(0, 7) === m7).length;
  const recrutes = commerciaux.filter((c) => c.created_at.slice(0, 7) === m7).length;
  const actifs = stats.filter((c) => c.gainsCeMois > 0 || c.hotelsCeMois > 0).length;
  const top = useMemo(() => [...stats].sort((a, b) => b.gainsCeMois - a.gainsCeMois).filter((c) => c.gainsCeMois > 0).slice(0, 5), [stats]);
  const parId = useMemo(() => new Map(commerciaux.map((c) => [c.id, c])), [commerciaux]);
  const recents = useMemo(() => [...parrainages].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6), [parrainages]);
  const nonLus = tickets.filter((t) => t.nonLu).length;
  const aTraiter = tickets.filter((t) => t.statut === "ouvert" || t.statut === "en_cours").length;

  return (
    <EcranRC titre="Vue d'ensemble" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); tq.refetch(); }} tintColor={colors.white} />}
      >
        <EnteteCompta titre="Vue d'ensemble" sous="Suivi de l'équipe commerciale OTELIX." />

        {hotel ? (
          <BandeauHotel hotel={hotel} onChanger={() => setChoix(true)} />
        ) : (
          <Button label="Consulter un hôtel" icon="apartment" variant="secondary" onPress={() => setChoix(true)} />
        )}
        {hotel ? (
          <Button label="Aperçu de l'hôtel" icon="visibility" variant="ghost" onPress={() => router.push("/pro/responsable-commercial/hotel-apercu" as never)} />
        ) : null}

        {nonLus > 0 ? (
          <ATraiter icone="mark-email-unread" nombre={nonLus} libelle="ticket(s) de support non lu(s)" onPress={() => router.push("/pro/responsable-commercial/support" as never)} />
        ) : null}
        {demandesPin.length > 0 ? (
          <ATraiter icone="lock" nombre={demandesPin.length} libelle="demande(s) de PIN en attente" onPress={() => router.push("/pro/responsable-commercial/commerciaux" as never)} />
        ) : null}

        <RangKpi>
          <CarteKpi icone="trending-up" libelle="Commerciaux actifs ce mois" valeur={String(actifs)} fond={ROUGE} />
          <CarteKpi icone="person-add" libelle="Recrutés ce mois" valeur={String(recrutes)} fond={ROUGE} />
          <CarteKpi icone="domain" libelle="Hôtels parrainés ce mois" valeur={String(hotelsCeMois)} fond={ROUGE} />
          <CarteKpi icone="payments" libelle="Commissions générées ce mois" valeur={`${totalCeMois.toLocaleString("fr-FR")} FCFA`} fond={ROUGE} />
        </RangKpi>

        <CarteSA titre="Meilleurs commerciaux ce mois">
          {top.length === 0 ? (
            <Vide texte="Aucune commission générée ce mois pour le moment." />
          ) : (
            top.map((c, i) => (
              <Pressable key={c.id} onPress={() => router.push(`/pro/responsable-commercial/commercial/${c.id}` as never)} style={stylesCompta.ligne}>
                <Text style={s.rang}>{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={stylesCompta.nom} numberOfLines={1}>{c.prenom} {c.nom}</Text>
                  <Text style={stylesCompta.ref}>{c.code_commercial}</Text>
                </View>
                <Text style={[stylesCompta.montant, { color: colors.success }]}>{montantLocal(c.gainsCeMois, c.pays)}</Text>
              </Pressable>
            ))
          )}
        </CarteSA>

        <CarteSA titre="Activité récente">
          {recents.length === 0 ? (
            <Vide texte="Aucune activité pour le moment." />
          ) : (
            recents.map((p, i) => {
              const c = parId.get(p.commercial_id);
              return (
                <View key={`${p.commercial_id}-${p.hotel_id}-${i}`} style={stylesCompta.ligne}>
                  <View style={s.rond}><Icon name="domain-add" size={16} color={colors.otelixRed} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={stylesCompta.detail} numberOfLines={2}>
                      <Text style={{ color: colors.white }}>{c ? `${c.prenom} ${c.nom}` : T("Commercial")}</Text> {T("a parrainé")}{" "}
                      <Text style={{ color: colors.white, fontFamily: fonts.interSemiBold }}>{p.hotels?.nom ?? T("un hôtel")}</Text>
                    </Text>
                    <Text style={stylesCompta.ref}>{new Date(p.created_at).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })}</Text>
                  </View>
                </View>
              );
            })
          )}
        </CarteSA>

        {aTraiter === 0 && demandesPin.length === 0 ? (
          <View style={s.ok}>
            <Icon name="check-circle" size={22} color={colors.success} />
            <Text style={[stylesCompta.detail, { flex: 1, color: colors.white }]}><Tr>{"Aucun ticket ni demande de PIN en attente — tout est à jour."}</Tr></Text>
          </View>
        ) : null}
      </ScrollView>
      <FeuilleChoixHotel visible={choix} onClose={() => setChoix(false)} onChoisi={(h) => { if (h) router.push("/pro/responsable-commercial/hotel-apercu" as never); }} />
    </EcranRC>
  );
}

function ATraiter({ icone, nombre, libelle, onPress }: { icone: IconName; nombre: number; libelle: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={s.traiter}>
      <View style={s.traiterIcone}><Icon name={icone} size={22} color={colors.otelixRed} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.nombre}>{nombre}</Text>
        <Text style={stylesCompta.detail}><Tr>{libelle}</Tr></Text>
      </View>
      <Icon name="chevron-right" size={20} color={colors.white50} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  rang: { width: 22, color: colors.white50, fontFamily: fonts.syneBold, fontSize: 15, textAlign: "center" },
  rond: { width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(229,0,10,0.1)", alignItems: "center", justifyContent: "center" },
  traiter: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: "rgba(229,0,10,0.25)", backgroundColor: "rgba(229,0,10,0.06)" },
  traiterIcone: { width: 42, height: 42, borderRadius: 12, backgroundColor: "rgba(229,0,10,0.15)", alignItems: "center", justifyContent: "center" },
  nombre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  ok: { flexDirection: "row", alignItems: "center", gap: 10, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: "rgba(16,185,129,0.25)", backgroundColor: "rgba(16,185,129,0.06)" },
});
