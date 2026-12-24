import { useT } from "@/providers/LangProvider";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BadgeEconomie, ResultatPaiement, SelecteurDuree, stylesAbo } from "@/components/pro/Abonnement";
import { EcranHotel, Pastille } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { payerAbonnement, useTarifsPlans } from "@/hooks/pro-abonnement";
import { ApiError } from "@/lib/api";
import { fcfa } from "@/lib/format";
import type { IssuePaiement } from "@/lib/paiement";
import { detailDuree, libellePeriode, type DureeAbonnement } from "@/lib/plans";
import { colors, fonts } from "@/theme";

/** Mêmes listes que web/app/admin/upgrade. */
const PRIVILEGE: string[] = [
  "Dashboard temps réel",
  "Gestion réservations",
  "Borne check-in digitale",
  "Portail QR client (room service, ménage, taxi…)",
  "Restauration & commandes",
  "Maintenance & tickets",
  "Facturation & reçus",
  "Notifications & alertes email",
  "Conciergerie & support",
  "Paiement sur place",
];

const EXTRAS_PRESTIGE: { icone: IconName; libelle: string; desc: string }[] = [
  { icone: "group", libelle: "Gestion du personnel", desc: "Fiches staff, shifts, départements" },
  { icone: "fingerprint", libelle: "Pointage QR en temps réel", desc: "Présences, retards, heures travaillées" },
  { icone: "campaign", libelle: "Publicité premium & visibilité", desc: "Mise en avant sur OTELIX et tous supports" },
  { icone: "verified", libelle: "Badge Hôtel Partenaire PRESTIGE", desc: "Certification officielle et notoriété" },
  { icone: "analytics", libelle: "Rapports avancés", desc: "Performances, rentabilité, analyses fines" },
  { icone: "support-agent", libelle: "Support prioritaire OTELIX 24/7", desc: "Assistance dédiée et interlocuteur unique" },
];

/** Passer à OTELIX PRESTIGE (web/app/admin/upgrade), depuis la formule Privilège. */
export default function UpgradeScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { chargement, hotelId } = useHotelPro();
  const tarifs = useTarifsPlans();
  const [duree, setDuree] = useState<DureeAbonnement>("3_mois");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [issue, setIssue] = useState<IssuePaiement | null>(null);
  const prix = detailDuree(tarifs.data ?? {}, "prestige", duree);

  const passer = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      setIssue(await payerAbonnement("prestige", duree));
      queryClient.invalidateQueries({ queryKey: ["pro", "plan", hotelId] });
      queryClient.invalidateQueries({ queryKey: ["pro", "abonnement", hotelId] });
    } catch (e) {
      setErreur(e instanceof ApiError || e instanceof Error ? e.message : "Erreur réseau. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <EcranHotel titre="OTELIX PRESTIGE" chargement={chargement} hotelId={hotelId} erreur={false} onReessayer={() => {}}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}>
        {issue ? <ResultatPaiement issue={issue} texteSucces="Votre passage à OTELIX PRESTIGE sera activé dans quelques instants." /> : null}

        <View style={{ alignItems: "center", gap: 6 }}>
          <View style={styles.etiquette}>
            <Icon name="workspace-premium" size={14} color={colors.otelixRed} />
            <Text style={styles.etiquetteTexte}><Tr>Plan OTELIX PRESTIGE</Tr></Text>
          </View>
          <Text style={styles.titre}><Tr>Passez au niveau supérieur</Tr></Text>
          <Text style={[stylesAbo.sousTitre, { textAlign: "center" }]}>
            <Tr>Débloquez la gestion complète de votre équipe, le pointage digital et les rapports avancés.</Tr>
          </Text>
        </View>

        <SelecteurDuree valeur={duree} onChange={setDuree} />

        <View style={stylesAbo.carte}>
          <View style={styles.entete}>
            <Icon name="star" size={22} color={colors.white60} />
            <View style={{ flex: 1 }}>
              <Text style={styles.nomPlan}><Tr>Plan OTELIX PRIVILÈGE</Tr></Text>
              <Text style={stylesAbo.libelle}><Tr>Votre plan actuel</Tr></Text>
            </View>
            <Pastille libelle="Actif" couleur={colors.white60} />
          </View>
          {PRIVILEGE.map((f) => <Avantage key={f} texte={f} />)}
        </View>

        <View style={[stylesAbo.carte, styles.prestige]}>
          <View style={styles.recommande}><Text style={styles.recommandeTexte}><Tr>RECOMMANDÉ</Tr></Text></View>
          <View style={styles.entete}>
            <Icon name="workspace-premium" size={22} color={colors.otelixRed} />
            <View style={{ flex: 1 }}>
              <Text style={styles.nomPlan}><Tr>Plan OTELIX PRESTIGE</Tr></Text>
              <Text style={stylesAbo.libelle}><Tr>Tout le OTELIX PRIVILÈGE +</Tr></Text>
            </View>
          </View>
          {PRIVILEGE.map((f) => <Avantage key={f} texte={f} />)}
          <View style={styles.extras}>
            {EXTRAS_PRESTIGE.map((e) => (
              <View key={e.libelle} style={styles.extra}>
                <View style={styles.extraIcone}><Icon name={e.icone} size={14} color={colors.otelixRed} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.extraTitre}><Tr>{e.libelle}</Tr></Text>
                  <Text style={stylesAbo.libelle}><Tr>{e.desc}</Tr></Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={stylesAbo.carte}>
          <BadgeEconomie montant={prix.economie} />
          <View style={styles.rangee}>
            <Text style={stylesAbo.libelle}><Tr>Tarif OTELIX PRESTIGE :</Tr></Text>
            {prix.economie > 0 ? <Text style={stylesAbo.barre}>{fcfa(prix.prixPlein)}</Text> : null}
            <Text style={[stylesAbo.valeur, { fontFamily: fonts.interBold }]}>{fcfa(prix.montant)} / {libellePeriode(duree)}</Text>
          </View>
          <Text style={stylesAbo.libelle}>
            {duree === "1_mois"
              ? T("Sans engagement · Flexibilité mensuelle")
              : `${T("Soit ~{prix} / mois", { prix: fcfa(prix.mensuelEquivalent) })}${prix.economie > 0 ? ` · ${T("Économisez {montant}", { montant: fcfa(prix.economie) })}` : ""}`}
          </Text>
          {erreur ? <Text style={stylesAbo.erreur}>{erreur}</Text> : null}
          <Button
            label={envoi ? "Préparation du paiement…" : `Passer à OTELIX PRESTIGE — ${fcfa(prix.montant)}`}
            icon="workspace-premium"
            loading={envoi}
            disabled={envoi || !hotelId}
            onPress={passer}
          />
          <Text style={stylesAbo.aide}><Tr>Paiement sécurisé · Activation automatique</Tr></Text>
        </View>
      </ScrollView>
    </EcranHotel>
  );
}

function Avantage({ texte }: { texte: string }) {
  return (
    <View style={stylesAbo.avantage}>
      <Icon name="check" size={16} color={colors.success} />
      <Text style={[stylesAbo.avantageTexte, { color: colors.white60 }]}><Tr>{texte}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  etiquette: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.otelixRed + "1A", borderWidth: 1, borderColor: colors.otelixRed + "33" },
  etiquetteTexte: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 12 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24, textAlign: "center" },
  entete: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 },
  nomPlan: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  prestige: { borderColor: colors.otelixRed + "55", borderWidth: 2, overflow: "hidden" },
  recommande: { position: "absolute", top: 0, right: 0, backgroundColor: colors.otelixRed, paddingHorizontal: 10, paddingVertical: 4, borderBottomLeftRadius: 12 },
  recommandeTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10 },
  extras: { gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.white08 },
  extra: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  extraIcone: { width: 24, height: 24, borderRadius: 8, backgroundColor: colors.otelixRed + "33", alignItems: "center", justifyContent: "center", marginTop: 2 },
  extraTitre: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13 },
  rangee: { flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" },
});
