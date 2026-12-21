import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Field } from "@/components/ui/Field";
import { Message } from "@/components/ui/States";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { useCommissions, type Commission, type ServiceCommission } from "@/hooks/pro-etablissement";
import { ApiError } from "@/lib/api";
import { dateHeure } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

// Libellés et couleurs des statuts (STATUS_BADGES de web/app/admin/commissions).
const STATUTS: Record<string, { libelle: string; couleur: string }> = {
  en_attente: { libelle: "En attente", couleur: "#F59E0B" },
  confirme: { libelle: "Confirmé", couleur: colors.success },
  en_route: { libelle: "En route", couleur: "#3B82F6" },
  a_bord: { libelle: "À bord", couleur: "#8B5CF6" },
  termine: { libelle: "Terminé", couleur: colors.white50 },
  annule: { libelle: "Annulé", couleur: "#F43F5E" },
};
// Statut du reversement à l'hôtel (statut_reversement, /api/admin/commissions).
const REVERSEMENT: Record<string, { libelle: string; couleur: string }> = {
  effectue: { libelle: "Effectué", couleur: colors.success },
  en_attente: { libelle: "En attente", couleur: "#F59E0B" },
  non_requis: { libelle: "Non requis", couleur: colors.white50 },
};
const OR = "#EBA525";
const f = (n: number | null | undefined) => `${(n ?? 0).toLocaleString("fr-FR")} F`;

/**
 * Commissions (web/app/admin/commissions) : commissions prélevées par OTELIX
 * sur les réservations, courses et services de l'hôtel. Lecture seule : le
 * serveur ne renvoie que les commissions de l'hôtel connecté.
 */
export default function CommissionsScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const com = useCommissions();
  // 403 : réception et personnel n'ont pas accès aux données financières (serveur).
  const refuse = com.error instanceof ApiError && com.error.status === 403;
  const [recherche, setRecherche] = useState("");
  const [service, setService] = useState<ServiceCommission | "tous">("tous");
  const [detail, setDetail] = useState<Commission | null>(null);

  const stats = com.data?.stats;
  const liste = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return (com.data?.commissions ?? []).filter((c) => {
      if (service !== "tous" && c.service !== service) return false;
      if (!q) return true;
      return [c.clientNom, c.fournisseurNom, c.details, c.id].some((v) => (v ?? "").toLowerCase().includes(q));
    });
  }, [com.data, recherche, service]);

  return (
    <EcranHotel
      titre="Commissions"
      chargement={chargement || (Boolean(hotelId) && com.isLoading)}
      hotelId={hotelId}
      erreur={com.isError && !refuse}
      onReessayer={() => { com.refetch(); }}
    >
      {refuse ? (
        <Message icon="lock" title="Accès réservé à la direction" text="Les commissions de l'établissement ne sont visibles que par la direction." />
      ) : (
      <>
      <FlatList
        data={liste}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        refreshing={com.isRefetching}
        onRefresh={() => { com.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Text style={stylesPro.petit}>
              <Tr>Réservations : 5 % en Mobile Money (frais de transaction et reversement inclus), 3 % + 2 000 FCFA en virement bancaire.</Tr>
            </Text>
            <View style={styles.principal}>
              <Text style={styles.principalLibelle}><Tr>Commissions OTELIX</Tr></Text>
              <Text style={styles.principalValeur} numberOfLines={1} adjustsFontSizeToFit>{(stats?.totalCommissionsAllTime ?? 0).toLocaleString("fr-FR")} FCFA</Text>
              <Text style={stylesPro.petit}>
                {Tauto("Part OTELIX")} : {f(stats?.totalCommissionsOtelixTaux)} · {Tauto("Frais transaction & reversement")} : {f(stats?.totalFraisTransaction)}
              </Text>
              <Text style={[stylesPro.petit, { color: colors.success }]}>+{(stats?.commissionsCeMois ?? 0).toLocaleString("fr-FR")} FCFA {Tauto("ce mois-ci")}</Text>
            </View>
            <View style={styles.kpis}>
              <Kpi libelle="Volume Brut Encaissé" valeur={f(stats?.totalVolumeAffaires)} detail={`${stats?.totalTransactions ?? 0} ${Tauto("transactions enregistrées")}`} />
              <Kpi libelle="Part Partenaires" valeur={f(stats?.totalPartFournisseurs)} couleur={colors.success} />
            </View>
            <View style={styles.kpis}>
              <Kpi libelle="Commissions Taxis (5%)" valeur={f(stats?.commissionsTaxi)} />
              <Kpi libelle="Conciergerie (5%)" valeur={f(stats?.commissionsConciergerie)} />
            </View>
            <Field label={Tauto("Rechercher par client, chauffeur, ID ou trajet...")} value={recherche} onChangeText={setRecherche} autoCapitalize="none" />
            <Puces
              valeur={service}
              onChange={setService}
              options={[
                { cle: "tous" as const, libelle: "Tous les services" },
                { cle: "reservation" as const, libelle: "Réservations Chambres" },
                { cle: "taxi" as const, libelle: "Chauffeur / Taxi VIP" },
                { cle: "conciergerie" as const, libelle: "Conciergerie & Room Service" },
              ]}
            />
            <Text style={stylesPro.section}>{Tauto("Historique des Prélèvements")} ({liste.length})</Text>
          </View>
        }
        ListEmptyComponent={<Text style={stylesPro.vide}><Tr>Aucune commission trouvée</Tr></Text>}
        renderItem={({ item: c }) => {
          const s = STATUTS[c.statut] ?? STATUTS.confirme;
          return (
            <Pressable accessibilityRole="button" onPress={() => setDetail(c)} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
              <View style={stylesPro.ligne}>
                <Text style={styles.service}>{Tauto(c.serviceLabel)}</Text>
                <Pastille libelle={s.libelle} couleur={s.couleur} />
              </View>
              <Text style={stylesPro.titre}>{c.clientNom}</Text>
              <Text style={stylesPro.petit} numberOfLines={1}>{c.fournisseurNom} · {c.details}</Text>
              <View style={stylesPro.ligne}>
                <Text style={stylesPro.petit}>{dateHeure(c.date)} · #{c.sourceId.slice(0, 8).toUpperCase()}</Text>
                <Text style={styles.commission}>+{f(c.commissionOtelix)}</Text>
              </View>
            </Pressable>
          );
        }}
      />

      <Sheet
        visible={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={Tauto("Décomposition de la commission")}
        subtitle={detail ? `${Tauto(detail.serviceLabel)} · #${detail.sourceId.slice(0, 8).toUpperCase()}` : undefined}
      >
        {detail ? (
          <View style={{ gap: 10 }}>
            <Ligne libelle="Montant Total Encaissé (Client)" valeur={`${detail.montantBrut.toLocaleString("fr-FR")} FCFA`} />
            <Ligne libelle={`${Tauto("Part Prestataire")} (${detail.fournisseurNom})`} brut valeur={`${detail.partFournisseur.toLocaleString("fr-FR")} FCFA`} couleur={colors.success} />
            <Ligne libelle={`${Tauto("Commission Totale Prélevée")} (${detail.tauxCommission})`} brut valeur={`+${detail.commissionOtelix.toLocaleString("fr-FR")} FCFA`} couleur={OR} />
            <View style={styles.sousDetail}>
              <Ligne libelle="Part Plateforme OTELIX" valeur={`+${(detail.commissionOtelixPart ?? detail.commissionOtelix).toLocaleString("fr-FR")} FCFA`} />
              <Ligne libelle="Frais de transaction & reversement" valeur={`+${(detail.fraisTransactionPart ?? 0).toLocaleString("fr-FR")} FCFA`} />
            </View>
            <View style={styles.personnes}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={stylesPro.petit}><Tr>Client</Tr></Text>
                <Text style={stylesPro.titre}>{detail.clientNom}</Text>
                {detail.clientTel ? <Text style={stylesPro.petit}>{detail.clientTel}</Text> : null}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={stylesPro.petit}><Tr>Prestataire</Tr></Text>
                <Text style={stylesPro.titre}>{detail.fournisseurNom}</Text>
                <Text style={stylesPro.petit}>{detail.details}</Text>
              </View>
            </View>
            {detail.statutReversement && REVERSEMENT[detail.statutReversement] ? (
              <Ligne
                libelle="Reversement hôtel par OTELIX"
                valeur={Tauto(REVERSEMENT[detail.statutReversement].libelle)}
                couleur={REVERSEMENT[detail.statutReversement].couleur}
              />
            ) : null}
          </View>
        ) : null}
      </Sheet>
      </>
      )}
    </EcranHotel>
  );
}

function Kpi({ libelle, valeur, detail, couleur }: { libelle: string; valeur: string; detail?: string; couleur?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={stylesPro.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      {detail ? <Text style={stylesPro.petit} numberOfLines={1}>{detail}</Text> : null}
    </View>
  );
}

function Ligne({ libelle, valeur, couleur, brut = false }: { libelle: string; valeur: string; couleur?: string; brut?: boolean }) {
  const { Tauto } = useT();
  return (
    <View style={stylesPro.ligne}>
      <Text style={[stylesPro.detail, { flex: 1 }, couleur ? { color: couleur } : null]}>{brut ? libelle : Tauto(libelle)}</Text>
      <Text style={[styles.montant, couleur ? { color: couleur } : null]}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  principal: { padding: 16, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(229,0,10,0.35)", gap: 4 },
  principalLibelle: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 11, letterSpacing: 1, textTransform: "uppercase" },
  principalValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 28 },
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 2 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 17 },
  service: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  commission: { color: OR, fontFamily: fonts.interBold, fontSize: 15 },
  montant: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13 },
  sousDetail: { gap: 6, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: "rgba(235,165,37,0.4)" },
  personnes: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 14, backgroundColor: colors.card },
});
