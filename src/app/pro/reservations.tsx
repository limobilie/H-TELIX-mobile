import { useMemo, useState } from "react";
import { FlatList, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ReservationCarte, STATUTS_RESA } from "@/components/pro/ReservationCarte";
import { Choice } from "@/components/ui/Choice";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { useChangerStatut, useDonneesHotel, useInfosPro, type StatutReservation } from "@/hooks/pro";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const FILTRES: { cle: StatutReservation | "toutes"; libelle: string }[] = [
  { cle: "toutes", libelle: "Toutes" },
  { cle: "en_attente", libelle: STATUTS_RESA.en_attente.libelle },
  { cle: "confirmee", libelle: STATUTS_RESA.confirmee.libelle },
  { cle: "check_in", libelle: STATUTS_RESA.check_in.libelle },
  { cle: "check_out", libelle: STATUTS_RESA.check_out.libelle },
  { cle: "annulee", libelle: STATUTS_RESA.annulee.libelle },
];

/**
 * Réservations de l'établissement (web/app/admin/reservations) : filtre par
 * statut, recherche (nom, numéro de chambre, référence) et actions rapides.
 * Mise à jour en temps réel.
 */
export default function ReservationsHotelScreen() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const infos = useInfosPro();
  const hotelId = infos.data?.hotelId ?? null;
  const donnees = useDonneesHotel(hotelId);
  const acteur = infos.data ? { id: infos.data.userId, nom: `${infos.data.prenom ?? ""} ${infos.data.nom ?? ""}`.trim() || "Équipe" } : null;
  const changer = useChangerStatut(hotelId, acteur);
  const [filtre, setFiltre] = useState<StatutReservation | "toutes">("toutes");
  const [recherche, setRecherche] = useState("");

  const liste = useMemo(() => {
    if (!donnees.data) return [];
    const { reservations, clients, chambres } = donnees.data;
    const q = recherche.trim().toLowerCase();
    return reservations
      .filter((r) => filtre === "toutes" || r.statut === filtre)
      .filter((r) => {
        if (!q) return true;
        const cl = clients.find((c) => c.id === r.client_id);
        const ch = chambres.find((c) => c.id === r.chambre_id);
        return (
          (cl?.nom ?? "").toLowerCase().includes(q) ||
          (cl?.prenom ?? "").toLowerCase().includes(q) ||
          (ch?.numero ?? "").includes(q) ||
          r.id.toLowerCase().includes(q)
        );
      });
  }, [donnees.data, filtre, recherche]);

  if (infos.isLoading || (hotelId && donnees.isLoading)) return <Loading />;

  return (
    <View style={styles.root}>
      <ScreenHeader title="Réservations" />
      {!hotelId || donnees.isError || !donnees.data ? (
        <Message
          icon="cloud-off"
          title={hotelId ? "Chargement impossible" : "Aucun établissement"}
          text={hotelId ? "Vérifiez votre connexion." : "Ce compte n'est rattaché à aucun établissement."}
          actionLabel={hotelId ? "Réessayer" : undefined}
          onAction={hotelId ? () => donnees.refetch() : undefined}
        />
      ) : (
        <FlatList
          data={liste}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
          refreshing={donnees.isRefetching}
          onRefresh={() => { donnees.refetch(); }}
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 4 }}>
              <TextInput
                value={recherche}
                onChangeText={setRecherche}
                placeholder={T("Nom, n° de chambre ou référence")}
                placeholderTextColor={colors.white50}
                style={styles.recherche}
                autoCapitalize="none"
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {FILTRES.map((f) => (
                  <View key={f.cle} style={{ minWidth: 110 }}>
                    <Choice label={f.libelle} selected={filtre === f.cle} onPress={() => setFiltre(f.cle)} />
                  </View>
                ))}
              </ScrollView>
              <Text style={styles.compte}>{liste.length} {T(liste.length > 1 ? "réservations" : "réservation")}</Text>
            </View>
          }
          ListEmptyComponent={<Text style={styles.vide}>{T("Aucune réservation.")}</Text>}
          renderItem={({ item: r }) => (
            <ReservationCarte
              r={r}
              client={donnees.data!.clients.find((c) => c.id === r.client_id)}
              chambre={donnees.data!.chambres.find((c) => c.id === r.chambre_id)}
              enCours={changer.isPending && changer.variables?.id === r.id}
              onStatut={(statut) =>
                changer.mutate(
                  { id: r.id, statut },
                  { onError: (e) => alerte("Action impossible", e instanceof Error ? e.message : undefined) },
                )
              }
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  recherche: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.white10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.white,
    fontFamily: fonts.inter,
    fontSize: 14,
  },
  compte: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", marginTop: 24 },
});
