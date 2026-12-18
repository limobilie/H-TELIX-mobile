import { router } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { OPERATEURS_VERSEMENT, STATUTS_VERSEMENT, useFinancesHotel } from "@/hooks/pro-finances";
import { ApiError } from "@/lib/api";
import { hrefWeb } from "@/lib/espaces";
import { dateCourte, fcfa } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Finances & reversements (web/app/admin/finances) : OTELIX encaisse les
 * réservations puis reverse la part de l'hôtel sous 4 jours.
 */
export default function FinancesScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const fin = useFinancesHotel(hotelId);
  const refuse = fin.error instanceof ApiError && fin.error.status === 403;
  const d = fin.data;
  const s = d?.stats ?? {};

  return (
    <EcranHotel
      titre="Finances & Payouts"
      chargement={chargement || (Boolean(hotelId) && fin.isLoading)}
      hotelId={hotelId}
      erreur={fin.isError && !refuse}
      onReessayer={() => { fin.refetch(); }}
    >
      {refuse ? (
        <Text style={[stylesPro.vide, { padding: 24 }]}>{fin.error instanceof Error ? fin.error.message : ""}</Text>
      ) : d ? (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={fin.isRefetching} onRefresh={() => { fin.refetch(); }} tintColor={colors.white} />}
        >
          <Text style={stylesPro.petit}>
            <Tr>{"OTELIX encaisse vos réservations puis vous reverse votre part sous 4 jours, sur le moyen de paiement renseigné dans votre établissement."}</Tr>
          </Text>

          {/* Carte du compte */}
          <View style={styles.carteCompte}>
            <View style={stylesPro.ligne}>
              <Text style={styles.marque}>OTELIX · Jèko</Text>
              <Icon name="account-balance" size={22} color={colors.white} />
            </View>
            <Text style={styles.solde}>{fcfa(s.totalEnAttenteVersement)}</Text>
            <Text style={styles.sousSolde}><Tr>{"En attente de versement"}</Tr></Text>
            <View style={stylesPro.ligne}>
              <Text style={styles.titulaire} numberOfLines={1}>{d.hotel?.nom ?? Tauto("Votre établissement")}</Text>
              <Text style={styles.titulaire}>
                {s.prochainVersementLe
                  ? dateCourte(s.prochainVersementLe)
                  : d.hotel?.operateur_paiement ? OPERATEURS_VERSEMENT[d.hotel.operateur_paiement] ?? d.hotel.operateur_paiement : "—"}
              </Text>
            </View>
          </View>

          <View style={styles.kpis}>
            <Kpi libelle="Total Encaissé" valeur={fcfa(s.totalEncaisses)} detail="Réservations payées, toutes périodes" />
            <Kpi libelle="Déjà versé" valeur={fcfa(s.totalVerse)} couleur="#C4B5FD" detail="Envoyé sur votre mobile money" />
          </View>
          <View style={styles.kpis}>
            <Kpi
              libelle="En attente de versement"
              valeur={fcfa(s.totalEnAttenteVersement)}
              couleur="#F59E0B"
              detail={s.prochainVersementLe ? `${Tauto("Premier versement le")} ${dateCourte(s.prochainVersementLe)}` : "Rien en attente actuellement"}
            />
            <Kpi libelle="Commission OTELIX" valeur={fcfa(s.totalCommissionsOtelix)} couleur={colors.otelixRed} />
          </View>
          <Button label="Consulter le grand livre" icon="percent" variant="secondary" onPress={() => router.push(hrefWeb("/admin/commissions", "Commissions") as never)} />

          {d.payoutsEchoues.length ? (
            <View style={[stylesPro.carte, { borderColor: "#EF4444" }]}>
              <Text style={[stylesPro.titre, { color: "#EF4444" }]}>{d.payoutsEchoues.length} {Tauto("versement(s) en échec")}</Text>
              <Text style={stylesPro.petit}>
                <Tr>{"Vérifiez que votre opérateur mobile money et votre numéro de téléphone sont bien renseignés et à jour dans les paramètres de votre établissement."}</Tr>
              </Text>
            </View>
          ) : null}

          <Text style={stylesPro.section}><Tr>{"Journal des Encaissements"}</Tr></Text>
          {d.reservations.length ? (
            d.reservations.map((r) => (
              <View key={r.id} style={stylesPro.carte}>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.titre}>{r.clients ? `${r.clients.prenom ?? ""} ${r.clients.nom ?? ""}`.trim() || "—" : "—"}</Text>
                  <Text style={stylesPro.petit}>{dateCourte(r.created_at)}</Text>
                </View>
                <Ligne libelle="Total Payé Client" valeur={fcfa(r.montant_total)} />
                <Ligne libelle="Commission OTELIX" valeur={`-${fcfa(r.commission_montant)}`} />
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.petit}><Tr>{"Votre Part"}</Tr></Text>
                  <Text style={[stylesPro.titre, { color: colors.success }]}>{fcfa(r.montant_hotel)}</Text>
                </View>
              </View>
            ))
          ) : (
            <Text style={stylesPro.petit}><Tr>{"Aucune réservation payée pour le moment."}</Tr></Text>
          )}

          <Text style={stylesPro.section}><Tr>{"Historique des Versements"}</Tr></Text>
          {d.payouts.length ? (
            d.payouts.map((po) => {
              const st = STATUTS_VERSEMENT[po.statut] ?? { libelle: po.statut, couleur: colors.white50 };
              const attente = po.statut === "en_attente";
              return (
                <View key={po.id} style={[stylesPro.carte, stylesPro.ligne]}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.reference}>{po.genius_reference || po.id.slice(0, 8)}</Text>
                    <Pastille libelle={st.libelle} couleur={st.couleur} />
                    <Text style={stylesPro.petit}>
                      {attente ? `${Tauto("Disponible le")} ${dateCourte(po.disponible_a)}` : dateCourte(po.created_at)}
                    </Text>
                  </View>
                  <Text style={[styles.montant, { color: attente ? "#F59E0B" : colors.success }]}>{fcfa(po.montant)}</Text>
                </View>
              );
            })
          ) : (
            <Text style={stylesPro.petit}><Tr>{"Aucun versement pour le moment."}</Tr></Text>
          )}
        </ScrollView>
      ) : null}
    </EcranHotel>
  );
}

function Kpi({ libelle, valeur, couleur, detail }: { libelle: string; valeur: string; couleur?: string; detail?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={stylesPro.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      {detail ? <Text style={styles.kpiDetail} numberOfLines={2}><Tr>{detail}</Tr></Text> : null}
    </View>
  );
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <View style={stylesPro.ligne}>
      <Text style={stylesPro.petit}><Tr>{libelle}</Tr></Text>
      <Text style={stylesPro.detail}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  carteCompte: { padding: 18, borderRadius: 20, backgroundColor: "#064E3B", gap: 6, borderWidth: 1, borderColor: "rgba(16,185,129,0.4)" },
  marque: { color: colors.white70, fontFamily: fonts.interBold, fontSize: 12, letterSpacing: 1 },
  solde: { color: colors.white, fontFamily: fonts.interBold, fontSize: 28, marginTop: 8 },
  sousSolde: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  titulaire: { color: colors.white85, fontFamily: fonts.interMedium, fontSize: 13, marginTop: 10 },
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 4 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 18 },
  kpiDetail: { color: colors.white50, fontFamily: fonts.interMedium, fontSize: 11 },
  reference: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  montant: { fontFamily: fonts.interBold, fontSize: 16 },
});
