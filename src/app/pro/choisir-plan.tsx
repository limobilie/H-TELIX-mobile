import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BadgeEconomie, ResultatPaiement, SelecteurDuree, stylesAbo } from "@/components/pro/Abonnement";
import { EcranHotel } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro, usePlanHotel } from "@/hooks/pro";
import { payerAbonnement, useBienvenueCreateur, useTarifsPlans } from "@/hooks/pro-abonnement";
import { ApiError } from "@/lib/api";
import { fcfa, nombre } from "@/lib/format";
import type { IssuePaiement } from "@/lib/paiement";
import { detailDuree, libellePeriode, montantPlan, type DureeAbonnement, type PlanPayant } from "@/lib/plans";
import { colors, fonts } from "@/theme";

/** Mêmes formules et avantages que web/app/admin/choisir-plan. */
const PLANS: { id: PlanPayant; nom: string; accroche: string; badge: string | null; avantages: string[]; personnel: string[] }[] = [
  {
    id: "chambres_plus",
    nom: "OTELIX FREE+",
    accroche: "Restez gratuit, sans limite de chambres",
    badge: null,
    avantages: [
      "+ 2 semaines offertes le 1er mois",
      "Fiche client automatique",
      "Gestion des chambres illimitée",
      "Réservations directes 0% commission",
      "Tableau de bord & calendrier",
      "Portail & borne check-in",
    ],
    personnel: [],
  },
  {
    id: "privilege",
    nom: "OTELIX PRIVILÈGE",
    accroche: "Pour une gestion hôtelière complète et autonome",
    badge: null,
    avantages: [
      "+ 2 semaines offertes le 1er mois",
      "Tableau de bord & rapports",
      "Gestion des chambres illimitées",
      "Réservations & disponibilités",
      "Check-in / Check-out digital",
      "Gestion des clients (CRM)",
      "Facturation & paiements",
      "Maintenance technique",
      "Lives en direct avec vos abonnés",
    ],
    personnel: [
      "Création de comptes employés",
      "Pointage QR & présence",
      "Gestion des tâches internes",
      "Suivi des performances",
      "Gestion des stocks",
    ],
  },
  {
    id: "prestige",
    nom: "OTELIX PRESTIGE",
    accroche: "La solution d'exception avec visibilité premium et accompagnement",
    badge: "Recommandé",
    avantages: [
      "+ 2 semaines offertes le 1er mois",
      "Tout OTELIX PRIVILÈGE inclus",
      "Lives en direct avec vos abonnés",
      "Publicité premium sur OTELIX",
      "Mise en avant sur nos canaux",
      "Badge officiel « Hôtel Partenaire PRESTIGE »",
      "Accompagnement commercial dédié",
      "Priorité campagnes marketing",
    ],
    personnel: [
      "Gestion complète du personnel",
      "Pointage & absences en temps réel",
      "Rapports avancés de rentabilité",
      "Support prioritaire OTELIX 24/7",
    ],
  },
];

/** Choisir mon plan (web/app/admin/choisir-plan) : formule d'essai ou gratuite → plan payant. */
export default function ChoisirPlanScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { chargement, hotelId } = useHotelPro();
  const plan = usePlanHotel(hotelId);
  const tarifs = useTarifsPlans();
  const bienvenue = useBienvenueCreateur(Boolean(hotelId));
  const [choisi, setChoisi] = useState<PlanPayant>("privilege");
  const [duree, setDuree] = useState<DureeAbonnement>("3_mois");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [issue, setIssue] = useState<IssuePaiement | null>(null);

  const t = tarifs.data ?? {};
  const pct = bienvenue.data ?? 0;
  // Même calcul que le serveur (subscription-checkout) : X % du prix d'UN mois.
  const remise = pct > 0 ? Math.round((montantPlan(t, choisi, "1_mois") * pct) / 100) : 0;
  const sel = detailDuree(t, choisi, duree);
  const montant = sel.montant - remise;
  const planChoisi = PLANS.find((p) => p.id === choisi)!;
  const planActuel = plan.data?.plan;
  // Comme le site : page réservée aux formules d'essai et gratuite.
  const horsEssai = Boolean(planActuel) && planActuel !== "gratuit" && planActuel !== "demo";

  const souscrire = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      setIssue(await payerAbonnement(choisi, duree));
      queryClient.invalidateQueries({ queryKey: ["pro", "plan", hotelId] });
      queryClient.invalidateQueries({ queryKey: ["pro", "abonnement", hotelId] });
    } catch (e) {
      setErreur(e instanceof ApiError || e instanceof Error ? e.message : "Erreur réseau. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <EcranHotel
      titre="Choisir mon plan"
      chargement={chargement || (Boolean(hotelId) && plan.isLoading)}
      hotelId={hotelId}
      erreur={plan.isError}
      onReessayer={() => { plan.refetch(); }}
    >
      {horsEssai && !issue ? (
        <Message icon="workspace-premium" title="Vous avez déjà une formule payante" text="Gérez-la depuis votre abonnement." />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}>
          {issue ? (
            <ResultatPaiement issue={issue} texteSucces="Votre abonnement sera activé dans quelques instants. Toutes vos données de la période d'essai sont conservées." />
          ) : null}

          <View style={{ alignItems: "center", gap: 6 }}>
            <View style={styles.etiquette}>
              <Icon name="check-circle" size={14} color="#10B981" />
              <Text style={styles.etiquetteTexte}><Tr>Période d&apos;essai terminée</Tr></Text>
            </View>
            <Text style={styles.titre}><Tr>Choisissez votre plan</Tr></Text>
            <Text style={[stylesAbo.sousTitre, { textAlign: "center" }]}>
              <Tr>Toutes les données créées pendant votre essai sont conservées. Souscrivez pour continuer sans interruption.</Tr>
            </Text>
          </View>

          <SelecteurDuree valeur={duree} onChange={setDuree} />

          {PLANS.map((p) => {
            const d = detailDuree(t, p.id, duree);
            const actif = p.id === choisi;
            return (
              <Pressable key={p.id} onPress={() => setChoisi(p.id)} style={[stylesAbo.carte, actif && styles.carteActive]} accessibilityRole="radio" accessibilityState={{ selected: actif }}>
                {p.badge ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeTexte}><Tr>{p.badge}</Tr></Text>
                  </View>
                ) : null}
                <Text style={stylesAbo.titre}>{p.nom}</Text>
                <Text style={stylesAbo.sousTitre}><Tr>{p.accroche}</Tr></Text>
                {d.economie > 0 ? (
                  <View style={styles.rangee}>
                    <Text style={stylesAbo.barre}>{fcfa(d.prixPlein)}</Text>
                    <BadgeEconomie montant={d.economie} />
                  </View>
                ) : null}
                <View style={styles.rangee}>
                  <Text style={stylesAbo.prix}>{nombre(d.montant)}</Text>
                  <Text style={stylesAbo.libelle}>FCFA / {libellePeriode(duree)}</Text>
                </View>
                {p.avantages.map((a) => (
                  <View key={a} style={stylesAbo.avantage}>
                    <Icon name="check-circle" size={17} color={colors.success} />
                    <Text style={stylesAbo.avantageTexte}><Tr>{a}</Tr></Text>
                  </View>
                ))}
                {p.personnel.length > 0 ? (
                  <View style={styles.personnel}>
                    <View style={stylesAbo.avantage}>
                      <Icon name="group" size={16} color={colors.otelixRed} />
                      <Text style={[stylesAbo.avantageTexte, { color: colors.otelixRed, fontFamily: fonts.interBold }]}><Tr>Gestion du personnel incluse</Tr></Text>
                    </View>
                    {p.personnel.map((a) => (
                      <View key={a} style={stylesAbo.avantage}>
                        <Icon name="check-circle" size={17} color={colors.otelixRed} />
                        <Text style={stylesAbo.avantageTexte}><Tr>{a}</Tr></Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {actif ? (
                  <View style={stylesAbo.avantage}>
                    <Icon name="check-circle" size={18} color={colors.otelixRed} />
                    <Text style={[stylesAbo.avantageTexte, { color: colors.otelixRed, fontFamily: fonts.interBold }]}><Tr>Sélectionné</Tr></Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}

          <View style={stylesAbo.carte}>
            {remise > 0 ? (
              <View style={styles.bienvenue}>
                <Icon name="redeem" size={14} color={colors.amber} />
                <Text style={styles.bienvenueTexte}>
                  <Tr>Offre de bienvenue créateur : −</Tr>{pct} <Tr>% sur un mois (−</Tr>{fcfa(remise)}<Tr>), une seule fois</Tr>
                </Text>
              </View>
            ) : null}
            <BadgeEconomie montant={sel.prixPlein - montant} />
            <View style={styles.rangee}>
              <Text style={stylesAbo.libelle}><Tr>Plan</Tr> {planChoisi.nom} ·</Text>
              {sel.prixPlein - montant > 0 ? <Text style={stylesAbo.barre}>{fcfa(sel.prixPlein)}</Text> : null}
              <Text style={[stylesAbo.valeur, { fontFamily: fonts.interBold }]}>{fcfa(montant)} / {libellePeriode(duree)}</Text>
            </View>
            {erreur ? <Text style={stylesAbo.erreur}>{erreur}</Text> : null}
            <Button
              label={envoi ? "Préparation du paiement…" : `Souscrire au plan ${planChoisi.nom}`}
              icon="workspace-premium"
              loading={envoi}
              disabled={envoi || !hotelId}
              onPress={souscrire}
            />
            <Text style={stylesAbo.aide}><Tr>Paiement sécurisé · Données d&apos;essai conservées</Tr></Text>
          </View>
        </ScrollView>
      )}
    </EcranHotel>
  );
}

const styles = StyleSheet.create({
  etiquette: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: "#10B9811A", borderWidth: 1, borderColor: "#10B98133" },
  etiquetteTexte: { color: "#10B981", fontFamily: fonts.interBold, fontSize: 12 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24, textAlign: "center" },
  carteActive: { borderColor: colors.otelixRed, borderWidth: 2, backgroundColor: colors.otelixRed + "10" },
  badge: { position: "absolute", top: 12, right: 12, backgroundColor: colors.otelixRed, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11 },
  rangee: { flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" },
  personnel: { gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.white08 },
  bienvenue: { flexDirection: "row", alignItems: "center", gap: 6, padding: 8, borderRadius: 10, backgroundColor: colors.amber + "18", borderWidth: 1, borderColor: colors.amber + "55" },
  bienvenueTexte: { color: colors.amber, fontFamily: fonts.interBold, fontSize: 11, flex: 1 },
});
