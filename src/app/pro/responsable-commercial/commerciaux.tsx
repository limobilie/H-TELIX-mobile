import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DemandePin, FeuilleRecrutement } from "@/components/commerciaux/Equipe";
import { BoutonAction, CarteKpi, EnteteCompta, RangKpi, Vide, stylesCompta } from "@/components/comptable/Commun";
import { EcranRC } from "@/components/responsable-commercial/Commun";
import { COULEURS_SA } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { moisCourant, montantLocal, OPERATEURS } from "@/hooks/commercial";
import { statsCommerciauxSA, useCommerciauxSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { partagerCsv } from "@/lib/csv";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const ROUGE = "#a80008";

/** Équipe commerciale — web/app/responsable-commercial/(protege)/commerciaux. */
export default function CommerciauxRC() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useCommerciauxSA();
  const [recruter, setRecruter] = useState(false);

  const mois = moisCourant();
  const stats = useMemo(() => (q.data ? statsCommerciauxSA(q.data, mois) : []), [q.data, mois]);
  const commerciaux = useMemo(() => q.data?.commerciaux ?? [], [q.data]);
  const demandesPin = q.data?.demandesPin ?? [];
  const totalCeMois = stats.reduce((s, c) => s + c.gainsCeMois, 0);
  const recrutes = commerciaux.filter((c) => c.created_at.slice(0, 7) === mois.slice(0, 7)).length;

  const lieu = (c: { ville: string | null; commune: string | null }) =>
    c.ville || c.commune ? `${c.ville ?? "—"}${c.commune ? ` / ${c.commune}` : ""}` : "—";

  const exporter = () =>
    partagerCsv("OTELIX_Equipe_Commerciale", [
      ["Nom", "Téléphone", "Email", "Opérateur", "Code", "Ville/Commune", "Pays", "Gains ce mois", "Gains totaux"],
      ...stats.map((c) => [
        `${c.prenom} ${c.nom}`,
        c.telephone ?? "—",
        c.email ?? "—",
        c.operateur_paiement ? OPERATEURS.find((o) => o.value === c.operateur_paiement)?.label ?? c.operateur_paiement : "—",
        c.code_commercial,
        lieu(c),
        c.pays ?? "—",
        c.gainsCeMois,
        c.gainsTotal,
      ]),
    ]).catch(() => alerte(T("Export impossible"), T("Le fichier CSV n'a pas pu être partagé.")));

  return (
    <EcranRC titre="Équipe commerciale" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <EnteteCompta titre="Équipe commerciale" sous="Suivi des apporteurs d'affaires, hôtels parrainés et commissions." />
        <Button label="Recruter un commercial" icon="person-add" onPress={() => setRecruter(true)} />

        <RangKpi>
          <CarteKpi icone="groups" libelle="Commerciaux" valeur={String(commerciaux.length)} sous="inscrits" fond={ROUGE} />
          <CarteKpi icone="person-add" libelle="Recrutés ce mois" valeur={String(recrutes)} sous="nouveaux" fond={ROUGE} />
          <CarteKpi icone="payments" libelle="Commissions ce mois" valeur={`${totalCeMois.toLocaleString("fr-FR")} FCFA`} sous="générées" fond={ROUGE} />
          <CarteKpi icone="lock" libelle="Demandes PIN" valeur={String(demandesPin.length)} sous="en attente" fond={ROUGE} />
        </RangKpi>

        {demandesPin.length > 0 ? (
          <View style={[s.bloc, { borderColor: "rgba(186,26,26,0.35)" }]}>
            <View style={s.blocEntete}>
              <Icon name="warning" size={18} color={colors.error} />
              <Text style={[stylesCompta.nom, { flex: 1 }]}>
                {demandesPin.length} {T("demande(s) de réinitialisation de PIN")}
              </Text>
            </View>
            {demandesPin.map((d) => <DemandePin key={d.id} d={d} />)}
          </View>
        ) : null}

        <View style={stylesCompta.entre}>
          <Text style={s.compteur}>{stats.length} {T("commercial(aux)")}</Text>
          <BoutonAction libelle="CSV" icone="table-view" onPress={exporter} desactive={stats.length === 0} />
        </View>

        {commerciaux.length === 0 ? (
          <Vide texte="Aucun commercial inscrit pour le moment." />
        ) : (
          stats.map((c) => {
            const op = OPERATEURS.find((o) => o.value === c.operateur_paiement);
            return (
              <Pressable key={c.id} onPress={() => router.push(`/pro/responsable-commercial/commercial/${c.id}` as never)} style={stylesCompta.carte}>
                <View style={stylesCompta.entre}>
                  <View style={{ flex: 1 }}>
                    <Text style={stylesCompta.nom} numberOfLines={1}>{c.prenom} {c.nom}</Text>
                    <Text style={s.code}>{c.code_commercial}</Text>
                  </View>
                  <Icon name="chevron-right" size={20} color={colors.white50} />
                </View>
                <View style={stylesCompta.rang}>
                  <Text style={stylesCompta.detail}>{c.telephone ?? "—"}</Text>
                  {c.email ? <Text style={stylesCompta.detail}>· {c.email}</Text> : null}
                  {op ? <Text style={[stylesCompta.detail, { color: op.couleur }]}>· {op.label}</Text> : null}
                  <Text style={stylesCompta.detail}>· {lieu(c)}</Text>
                  {c.pays ? <Text style={stylesCompta.detail}>· {c.pays}</Text> : null}
                </View>
                <View style={s.chiffres}>
                  <Chiffre libelle="Hôtels parrainés" valeur={String(c.totalHotels)} sous={`${c.hotelsActifs} ${T("actif(s)")}`} />
                  <Chiffre libelle="Gains ce mois" valeur={montantLocal(c.gainsCeMois, c.pays)} couleur={COULEURS_SA.emeraude} />
                  <Chiffre libelle="Gains totaux" valeur={montantLocal(c.gainsTotal, c.pays)} />
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
      {recruter ? <FeuilleRecrutement onClose={() => setRecruter(false)} onCree={() => { setRecruter(false); q.refetch(); }} /> : null}
    </EcranRC>
  );
}

function Chiffre({ libelle, valeur, sous, couleur = colors.white }: { libelle: string; valeur: string; sous?: string; couleur?: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={s.petit}><Tr>{libelle}</Tr></Text>
      <Text style={[s.chiffre, { color: couleur }]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      {sous ? <Text style={[s.petit, { color: COULEURS_SA.bleu }]} numberOfLines={1}>{sous}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  bloc: { borderRadius: 18, overflow: "hidden", backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  blocEntete: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  compteur: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 12 },
  code: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 12, letterSpacing: 0.5, marginTop: 2 },
  chiffres: { flexDirection: "row", gap: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 10 },
  chiffre: { fontFamily: fonts.syneBold, fontSize: 14 },
});
