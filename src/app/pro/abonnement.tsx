import { useT } from "@/providers/LangProvider";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { BadgeEconomie, Banniere, ResultatPaiement, SelecteurDuree, VERT, stylesAbo } from "@/components/pro/Abonnement";
import { EcranHotel, Pastille, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { payerAbonnement, useAbonnement, useTarifsPlans } from "@/hooks/pro-abonnement";
import { ApiError } from "@/lib/api";
import { dateCourte, fcfa } from "@/lib/format";
import type { IssuePaiement } from "@/lib/paiement";
import { detailDuree, nomPlan, type DureeAbonnement, type PlanPayant } from "@/lib/plans";
import { colors, fonts } from "@/theme";

function joursAvant(iso: string | null): number | null {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}



/** Mon abonnement (web/app/admin/abonnement) : statut, historique, renouvellement. */
export default function AbonnementScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { chargement, hotelId } = useHotelPro();
  const abo = useAbonnement(hotelId);
  const tarifs = useTarifsPlans();
  const [duree, setDuree] = useState<DureeAbonnement>("3_mois");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [issue, setIssue] = useState<IssuePaiement | null>(null);

  const hotel = abo.data?.hotel ?? null;
  const historique = abo.data?.historique ?? [];
  const plan = hotel?.plan ?? "privilege";
  const jours = joursAvant(hotel?.date_expiration ?? null);
  const isDemo = plan === "demo";
  const isGratuit = plan === "gratuit";
  const isFreePlus = plan === "chambres_plus";
  const isExpire = jours !== null && jours <= 0;
  const isUrgent = jours !== null && jours <= 7 && jours > 0;
  const prix = detailDuree(tarifs.data ?? {}, plan, duree);
  const s = (n: number) => (n > 1 ? "s" : "");

  const renouveler = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      const r = await payerAbonnement(plan as PlanPayant, duree);
      setIssue(r);
      queryClient.invalidateQueries({ queryKey: ["pro", "abonnement", hotelId] });
      queryClient.invalidateQueries({ queryKey: ["pro", "plan", hotelId] });
    } catch (e) {
      setErreur(e instanceof ApiError || e instanceof Error ? e.message : "Erreur réseau. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  const libellePlan = isDemo
    ? "Démo — Essai gratuit 10 jours"
    : isGratuit
      ? "OTELIX FREE — 5 chambres max"
      : isFreePlus
        ? "OTELIX FREE+ — Chambres illimitées"
        : nomPlan(plan);

  return (
    <EcranHotel
      titre="Mon Abonnement"
      chargement={chargement || (Boolean(hotelId) && abo.isLoading)}
      hotelId={hotelId}
      erreur={abo.isError}
      onReessayer={() => { abo.refetch(); }}
    >
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={abo.isRefetching} onRefresh={() => { abo.refetch(); tarifs.refetch(); }} tintColor={colors.white} />}
      >
        {issue ? (
          <ResultatPaiement issue={issue} texteSucces="Votre abonnement sera mis à jour dans quelques instants — tirez vers le bas pour actualiser." />
        ) : null}

        {isDemo ? (
          <Banniere
            icone={isExpire ? "block" : "timer"}
            couleur={isExpire ? "#EF4444" : VERT}
            titre={isExpire ? "Période d'essai expirée — Abonnement requis" : `Période d'essai — ${jours} jour${s(jours ?? 0)} restant${s(jours ?? 0)}`}
            texte={isExpire
              ? "Votre accès démo est terminé. Choisissez un plan pour reprendre avec toutes vos données."
              : "Vos données sont conservées. Souscrivez avant la fin pour continuer sans interruption."}
          />
        ) : null}

        {isGratuit ? (
          <Banniere
            icone="workspace-premium"
            couleur={VERT}
            titre="Formule OTELIX FREE — limitée à 5 chambres"
            texte="Aucune commission sur vos réservations — vos clients règlent directement à l'hôtel. Passez au palier OTELIX FREE+ (40 000 FCFA/mois) pour retirer la limite de chambres, ou à un plan payant pour plus de fonctionnalités."
          />
        ) : null}

        {isFreePlus ? (
          <Banniere
            icone="hotel-class"
            couleur={colors.otelixRed}
            titre="Formule OTELIX FREE+ — Chambres illimitées"
            texte="0% de commission sur vos réservations directes et gestion de l'ensemble de vos chambres sans restriction de volume."
          >
            <Button label="Passer à OTELIX PRIVILÈGE ou PRESTIGE" icon="upgrade" variant="secondary" onPress={() => router.push("/pro/choisir-plan" as never)} />
          </Banniere>
        ) : null}

        {!isDemo && (isExpire || isUrgent) ? (
          <Banniere
            icone={isExpire ? "block" : "warning"}
            couleur={isExpire ? "#EF4444" : colors.otelixRed}
            titre={isExpire ? "Abonnement expiré — Accès restreint" : `Expiration dans ${jours} jour${s(jours ?? 0)}`}
            texte={isExpire
              ? "Votre accès est limité. Renouvelez pour restaurer toutes les fonctionnalités."
              : "Renouvelez votre abonnement pour éviter toute interruption de service."}
          />
        ) : null}

        {plan === "privilege" ? (
          <Banniere icone="workspace-premium" couleur={colors.otelixRed} titre="Passer à OTELIX PRESTIGE" texte="Gestion complète de votre équipe, pointage digital et rapports avancés.">
            <Button label="Voir OTELIX PRESTIGE" icon="arrow-forward" variant="secondary" onPress={() => router.push("/pro/upgrade" as never)} />
          </Banniere>
        ) : null}

        {/* Détails */}
        <View style={stylesAbo.carte}>
          <Text style={stylesAbo.titre}><Tr>Détails de l&apos;abonnement</Tr></Text>
          <Ligne libelle="Hôtel" valeur={hotel?.nom ?? "—"} />
          <Ligne libelle="Plan" valeur={libellePlan} couleur={colors.otelixRed} />
          <View style={stylesAbo.ligne}>
            <Text style={stylesAbo.libelle}><Tr>Statut</Tr></Text>
            <Pastille
              libelle={hotel?.statut_abonnement === "actif" ? "Actif" : "Suspendu"}
              couleur={hotel?.statut_abonnement === "actif" ? colors.success : "#EF4444"}
            />
          </View>
          <Ligne libelle="Expiration" valeur={hotel?.date_expiration ? dateCourte(hotel.date_expiration) : "—"} />
          <Ligne
            libelle="Jours restants"
            valeur={jours === null ? "—" : jours <= 0 ? "Expiré" : `${jours} jours`}
            couleur={jours === null ? undefined : jours <= 0 ? "#EF4444" : jours <= 7 ? colors.otelixRed : colors.success}
            dernier
          />
        </View>

        {/* Renouvellement / passage à un plan supérieur */}
        <View style={stylesAbo.carte}>
          {isDemo || isGratuit ? (
            <>
              <Text style={stylesAbo.titre}><Tr>Passer à un plan supérieur</Tr></Text>
              <Text style={stylesAbo.sousTitre}><Tr>Toutes vos données sont conservées. Choisissez le plan qui correspond à vos besoins.</Tr></Text>
              <Button label="Choisir mon plan" icon="workspace-premium" onPress={() => router.push("/pro/choisir-plan" as never)} />
              <Text style={stylesAbo.aide}>
                <Tr>OTELIX FREE+ (dès 40 000 FCFA / mois) | OTELIX PRIVILÈGE (dès 200 000 FCFA / mois) | OTELIX PRESTIGE (dès 600 000 FCFA / mois)</Tr>
              </Text>
            </>
          ) : (
            <>
              <Text style={stylesAbo.titre}><Tr>Renouveler</Tr></Text>
              <Text style={stylesAbo.sousTitre}><Tr>Prolongez votre accès selon la formule de votre choix.</Tr></Text>
              <SelecteurDuree valeur={duree} onChange={setDuree} />
              <View style={styles.recap}>
                <BadgeEconomie montant={prix.economie} />
                <View style={stylesPro.ligne}>
                  <Text style={stylesAbo.libelle}><Tr>Plan</Tr> {nomPlan(plan)}</Text>
                  <View style={{ alignItems: "flex-end" }}>
                    {prix.economie > 0 ? <Text style={stylesAbo.barre}>{fcfa(prix.prixPlein)}</Text> : null}
                    <Text style={styles.montant}>{fcfa(prix.montant)}</Text>
                  </View>
                </View>
                <View style={stylesPro.ligne}>
                  <Text style={stylesAbo.libelle}><Tr>Durée</Tr></Text>
                  <Text style={stylesAbo.valeur}><Tr>{duree === "1_an" ? "1 an (12 mois)" : duree === "3_mois" ? "3 mois" : "1 mois"}</Tr></Text>
                </View>
                <Text style={styles.equivalent}>
                  {duree === "1_mois"
                    ? T("Sans engagement · Flexibilité mensuelle")
                    : `${T("Soit ~{prix} / mois", { prix: fcfa(prix.mensuelEquivalent) })}${prix.economie > 0 ? ` · ${T("Économisez {montant}", { montant: fcfa(prix.economie) })}` : ""}`}
                </Text>
              </View>
              {erreur ? <Text style={stylesAbo.erreur}>{erreur}</Text> : null}
              <Button label={envoi ? "Préparation du paiement…" : `Payer ${fcfa(prix.montant)}`} loading={envoi} disabled={envoi || !hotel} onPress={renouveler} />
              <Text style={stylesAbo.aide}><Tr>Vous choisirez Wave, Orange Money, MTN ou carte bancaire à l&apos;étape suivante.</Tr></Text>
            </>
          )}
          <Text style={stylesAbo.aide} onPress={() => Linking.openURL("mailto:support@otelix.fr").catch(() => {})}>
            <Tr>Besoin d&apos;aide ?</Tr> <Text style={{ color: colors.otelixRed }}>support@otelix.fr</Text>
          </Text>
        </View>

        {/* Historique */}
        <View style={stylesAbo.carte}>
          <Text style={stylesAbo.titre}><Tr>Historique des paiements</Tr></Text>
          {historique.length === 0 ? (
            <View style={styles.vide}>
              <Icon name="receipt-long" size={34} color={colors.white50} />
              <Text style={stylesPro.vide}><Tr>Aucun paiement enregistré</Tr></Text>
            </View>
          ) : (
            historique.map((a) => (
              <View key={a.id} style={styles.paiement}>
                <View style={styles.pastilleOk}>
                  <Icon name="check-circle" size={20} color={colors.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={stylesPro.titre}>{nomPlan(a.plan)} · {a.moyen_paiement ?? "—"}</Text>
                  <Text style={stylesPro.petit}>
                    {dateCourte(a.date_debut)} → {dateCourte(a.date_fin)}
                  </Text>
                </View>
                <Text style={styles.montantHist}>{fcfa(a.montant)}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </EcranHotel>
  );
}

function Ligne({ libelle, valeur, couleur, dernier }: { libelle: string; valeur: string; couleur?: string; dernier?: boolean }) {
  return (
    <View style={[stylesAbo.ligne, dernier && { borderBottomWidth: 0 }]}>
      <Text style={stylesAbo.libelle}><Tr>{libelle}</Tr></Text>
      <Text style={[stylesAbo.valeur, couleur ? { color: couleur, fontFamily: fonts.interBold } : null]}><Tr>{valeur}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  recap: { backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 8 },
  montant: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  equivalent: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11, borderTopWidth: 1, borderTopColor: colors.white08, paddingTop: 8 },
  vide: { alignItems: "center", paddingVertical: 12 },
  paiement: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.white08 },
  pastilleOk: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.success + "1A" },
  montantHist: { color: colors.hospitalityGold, fontFamily: fonts.syneBold, fontSize: 14 },
});
