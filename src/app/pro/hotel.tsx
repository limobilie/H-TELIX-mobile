import { useT } from "@/providers/LangProvider";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ReservationCarte } from "@/components/pro/ReservationCarte";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { aujourdhui, useChangerStatut, useDonneesHotel, useInfosPro, type ReservationHotel, type StatutReservation } from "@/hooks/pro";
import { alerte } from "@/lib/alerte";
import { supabase } from "@/lib/supabase";
import { colors, fonts } from "@/theme";

const STATUTS_CHAMBRE: { cle: string; libelle: string; couleur: string }[] = [
  { cle: "libre", libelle: "Libres", couleur: colors.success },
  { cle: "occupee", libelle: "Occupées", couleur: colors.otelixRed },
  { cle: "reservee", libelle: "Réservées", couleur: colors.hospitalityGold },
  { cle: "nettoyage", libelle: "Nettoyage", couleur: colors.amber },
  { cle: "maintenance", libelle: "Maintenance", couleur: colors.white50 },
];

/**
 * Tableau de bord hôtelier natif : la journée de l'établissement (arrivées,
 * départs, réservations à confirmer, état des chambres) avec les actions
 * rapides. Les autres modules du site restent accessibles (écran /pro).
 */
export default function TableauBordHotelScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const infos = useInfosPro();
  const hotelId = infos.data?.hotelId ?? null;
  const donnees = useDonneesHotel(hotelId);
  const acteur = infos.data ? { id: infos.data.userId, nom: `${infos.data.prenom ?? ""} ${infos.data.nom ?? ""}`.trim() || "Équipe" } : null;
  const changer = useChangerStatut(hotelId, acteur);

  const hotel = useQuery({
    queryKey: ["pro", "hotel-nom", hotelId],
    enabled: Boolean(hotelId),
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("hotels").select("nom").eq("id", hotelId!).maybeSingle();
      return (data as { nom?: string } | null)?.nom ?? null;
    },
  });

  if (infos.isLoading || (hotelId && donnees.isLoading)) return <Loading />;
  if (!hotelId) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Espace hôtelier" />
        <Message icon="apartment" title="Aucun établissement" text="Ce compte n'est rattaché à aucun établissement." />
      </View>
    );
  }
  if (donnees.isError || !donnees.data) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Espace hôtelier" />
        <Message icon="cloud-off" title="Chargement impossible" text="Vérifiez votre connexion." actionLabel="Réessayer" onAction={() => donnees.refetch()} />
      </View>
    );
  }

  const { reservations, clients, chambres } = donnees.data;
  const jour = aujourdhui();
  const arrivees = reservations.filter((r) => r.date_arrivee.slice(0, 10) === jour && (r.statut === "confirmee" || r.statut === "en_attente"));
  const departs = reservations.filter((r) => r.date_depart.slice(0, 10) === jour && r.statut === "check_in");
  const aConfirmer = reservations.filter((r) => r.statut === "en_attente");
  const enSejour = reservations.filter((r) => r.statut === "check_in").length;
  const parStatut = (cle: string) => chambres.filter((c) => (c.statut ?? "libre") === cle).length;

  const agir = (r: ReservationHotel, statut: StatutReservation) =>
    changer.mutate(
      { id: r.id, statut },
      { onError: (e) => alerte("Action impossible", e instanceof Error ? e.message : undefined) },
    );

  const carte = (r: ReservationHotel) => (
    <ReservationCarte
      key={r.id}
      r={r}
      client={clients.find((c) => c.id === r.client_id)}
      chambre={chambres.find((c) => c.id === r.chambre_id)}
      enCours={changer.isPending && changer.variables?.id === r.id}
      onStatut={(s) => agir(r, s)}
    />
  );

  return (
    <View style={styles.root}>
      <ScreenHeader
        title={hotel.data ?? "Espace hôtelier"}
        right={
          <Pressable onPress={() => router.push("/pro" as never)} hitSlop={10} accessibilityLabel={T("Tous les modules")} style={styles.rond}>
            <Icon name="apps" size={22} />
          </Pressable>
        }
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={donnees.isRefetching} onRefresh={() => { donnees.refetch(); }} tintColor={colors.white} />}
      >
        <View style={styles.kpis}>
          <Kpi icone="flight-land" valeur={arrivees.length} libelle="Arrivées du jour" />
          <Kpi icone="flight-takeoff" valeur={departs.length} libelle="Départs du jour" />
          <Kpi icone="hourglass-empty" valeur={aConfirmer.length} libelle="À confirmer" />
          <Kpi icone="hotel" valeur={enSejour} libelle="En séjour" />
        </View>

        <View style={styles.raccourcis}>
          <Raccourci icone="how-to-reg" libelle="Check-ins" href="/pro/check-ins" />
          <Raccourci icone="cleaning-services" libelle="Ménage" href="/pro/menage" />
          <Raccourci icone="room-service" libelle="Room service" href="/pro/room-service" />
          <Raccourci icone="bed" libelle="Chambres" href="/pro/chambres" />
        </View>

        <Pressable style={styles.bloc} onPress={() => router.push("/pro/chambres" as never)} accessibilityRole="button">
          <Text style={styles.titre}><Tr>{"Chambres"}</Tr> · {chambres.length}</Text>
          <View style={styles.chambres}>
            {STATUTS_CHAMBRE.map((s) => (
              <View key={s.cle} style={styles.chambre}>
                <View style={[styles.point, { backgroundColor: s.couleur }]} />
                <Text style={styles.chambreTexte}>{parStatut(s.cle)} <Tr>{s.libelle}</Tr></Text>
              </View>
            ))}
          </View>
        </Pressable>

        <Section titre="À confirmer" vide="Aucune réservation en attente." liste={aConfirmer.slice(0, 5)} rendu={carte} />
        <Section titre="Arrivées du jour" vide="Aucune arrivée prévue aujourd'hui." liste={arrivees} rendu={carte} />
        <Section titre="Départs du jour" vide="Aucun départ prévu aujourd'hui." liste={departs} rendu={carte} />

        <Button label="Toutes les réservations" icon="calendar-month" onPress={() => router.push("/pro/reservations" as never)} />
        <Button label="Tous les modules" icon="apps" variant="secondary" onPress={() => router.push("/pro" as never)} />
        <Button label="Dashboard complet (statistiques)" icon="insights" variant="secondary" onPress={() => router.push("/pro/statistiques" as never)} />
      </ScrollView>
    </View>
  );
}

function Kpi({ icone, valeur, libelle }: { icone: IconName; valeur: number; libelle: string }) {
  return (
    <View style={styles.kpi}>
      <Icon name={icone} size={20} color={colors.otelixRed} />
      <Text style={styles.kpiValeur}>{valeur}</Text>
      <Text style={styles.kpiLibelle}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

function Raccourci({ icone, libelle, href }: { icone: IconName; libelle: string; href: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(href as never)}
      style={({ pressed }) => [styles.raccourci, pressed && { opacity: 0.7 }]}
    >
      <Icon name={icone} size={22} color={colors.otelixRed} />
      <Text style={styles.raccourciTexte} numberOfLines={1}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

function Section({
  titre,
  vide,
  liste,
  rendu,
}: {
  titre: string;
  vide: string;
  liste: ReservationHotel[];
  rendu: (r: ReservationHotel) => React.ReactNode;
}) {
  return (
    <View style={styles.bloc}>
      <Text style={styles.titre}><Tr>{titre}</Tr>{liste.length ? ` · ${liste.length}` : ""}</Text>
      {liste.length === 0 ? <Text style={styles.vide}><Tr>{vide}</Tr></Text> : liste.map(rendu)}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { width: "47%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 4, borderWidth: 1, borderColor: colors.white10 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 26 },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  bloc: { gap: 10 },
  raccourcis: { flexDirection: "row", gap: 8 },
  raccourci: { flex: 1, alignItems: "center", gap: 6, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  raccourciTexte: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 11 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13 },
  chambres: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  chambre: { flexDirection: "row", alignItems: "center", gap: 6 },
  point: { width: 8, height: 8, borderRadius: 4 },
  chambreTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
});
