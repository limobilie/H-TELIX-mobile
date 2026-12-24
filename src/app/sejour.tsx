import { useT } from "@/providers/LangProvider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { api, ApiError } from "@/lib/api";
import { dateCourte } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";
import { TAXI_ACTIF } from "@/lib/fonctionnalites";

/** GET /api/client/stay-pass (web/app/api/client/stay-pass). */
interface StayPass {
  id: string;
  source: "reservation" | "checkin_demande";
  statut: string;
  hotelId: string;
  hotelNom: string;
  hotelVille: string;
  hotelTelephone: string | null;
  hotelAdresse: string | null;
  /** Mot de passe saisi par l'hôtel, sinon null. */
  wifiPassword: string | null;
  chambreNumero: string | null;
  chambreType: string | null;
  etage: number | null;
  dateArrivee: string | null;
  dateDepart: string | null;
  /** Dossier d’arrivée (pièce d’identité) : null = pas encore envoyé. */
  checkinVerifie?: "en_attente" | "valide" | "rejete" | null;
  checkinRejetMotif?: string | null;
}

const DOSSIER: Record<string, { label: string; color: string; icon: IconName }> = {
  en_attente: { label: "Dossier d’arrivée en cours de vérification", color: colors.amber, icon: "hourglass-top" },
  valide: { label: "Dossier d’arrivée validé par l’établissement", color: colors.success, icon: "verified" },
  rejete: { label: "Dossier d’arrivée à corriger", color: "#fca5a5", icon: "error-outline" },
};

const STATUTS: Record<string, { label: string; color: string }> = {
  confirmee: { label: "Confirmée", color: colors.success },
  en_attente: { label: "En attente", color: colors.amber },
  check_in: { label: "Séjour en cours", color: colors.otelixRed },
  en_cours: { label: "Séjour en cours", color: colors.otelixRed },
  approuve: { label: "Check-in validé", color: colors.success },
  terminee: { label: "Terminé", color: colors.white50 },
  check_out: { label: "Terminé", color: colors.white50 },
};

/**
 * Mon séjour — port de web/app/client/check-in : pass du séjour en cours,
 * check-in express (réservation confirmée, jour d'arrivée) et check-out
 * express, accès room-service et taxi. Seules les informations réelles de
 * l'hôtel sont affichées (pas de digicode ni d'ouverture de porte simulés).
 */
export default function SejourScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const pass = useQuery({
    queryKey: ["stay-pass"],
    enabled: Boolean(session),
    queryFn: async () => (await api<{ stay: StayPass | null }>("/api/client/stay-pass")).stay,
  });

  const action = useMutation({
    mutationFn: async (a: "checkin_express" | "checkout_express") =>
      api<{ message?: string }>("/api/client/stay-pass", {
        method: "POST",
        body: { action: a, stayId: pass.data?.id, source: pass.data?.source },
      }),
    onSuccess: (r) => {
      if (r.message) alerte("OTELIX", r.message);
      queryClient.invalidateQueries({ queryKey: ["stay-pass"] });
      queryClient.invalidateQueries({ queryKey: ["client", "stays"] });
    },
    onError: (e) => alerte("Action impossible", e instanceof ApiError ? e.message : "Réessayez dans un instant."),
  });

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Mon séjour" />
        <Message icon="hotel" title="Mon séjour" text="Connectez-vous pour retrouver votre pass séjour." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }
  if (pass.isLoading) return <Loading />;
  const s = pass.data;

  if (!s) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Mon séjour" />
        <Message
          icon="luggage"
          title="Aucun séjour en cours"
          text="Votre pass séjour apparaîtra ici dès que votre réservation sera confirmée."
          actionLabel="Trouver un hôtel"
          onAction={() => router.push("/hotels")}
        />
      </View>
    );
  }

  const statut = STATUTS[s.statut] ?? { label: s.statut, color: colors.white50 };
  const enCours = s.statut === "check_in" || s.statut === "en_cours" || s.statut === "approuve";
  const peutCheckin = s.source === "reservation" && s.statut === "confirmee";

  const confirmerCheckout = () =>
    alerte(
      "Check-out express",
      `Vous vous apprêtez à libérer ${s.chambreNumero ? `la chambre ${s.chambreNumero}` : "votre chambre"} de l’établissement ${s.hotelNom}.`,
      [
        { text: "Annuler", style: "cancel" },
        { text: "Confirmer", style: "destructive", onPress: () => action.mutate("checkout_express") },
      ],
    );

  return (
    <View style={styles.page}>
      <ScreenHeader title="Mon séjour" />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={pass.isRefetching} onRefresh={() => { pass.refetch(); }} tintColor={colors.white} />}
      >
        <View style={styles.pass}>
          <Text style={[styles.statut, { color: statut.color, borderColor: statut.color }]}>{statut.label}</Text>
          <Text style={styles.hotel}>{s.hotelNom}</Text>
          {s.hotelVille ? <Text style={styles.muted}>{[s.hotelAdresse, s.hotelVille].filter(Boolean).join(" · ")}</Text> : null}
          <View style={styles.grille}>
            <Info icon="meeting-room" label="Chambre" valeur={s.chambreNumero ?? "—"} />
            <Info icon="layers" label="Étage" valeur={s.etage != null ? `${s.etage}e` : "—"} />
            <Info icon="login" label="Arrivée" valeur={s.dateArrivee ? dateCourte(s.dateArrivee) : "—"} />
            <Info icon="logout" label="Départ" valeur={s.dateDepart ? dateCourte(s.dateDepart) : "—"} />
          </View>
          {s.chambreType ? <Text style={styles.type}>{s.chambreType.replace(/_/g, " ")}</Text> : null}
        </View>

        {s.wifiPassword ? (
          <View style={styles.carte}>
            <Icon name="wifi" size={22} color={colors.hospitalityGold} />
            <View style={{ flex: 1 }}>
              <Text style={styles.carteTitre}><Tr>{"Wi-Fi de l’établissement"}</Tr></Text>
              <Text selectable style={styles.wifi}>{s.wifiPassword}</Text>
            </View>
          </View>
        ) : null}

        {s.source === "reservation" && ["confirmee", "en_attente", "check_in", "en_cours"].includes(s.statut) ? (
          <View style={styles.carte}>
            <Icon name={s.checkinVerifie ? DOSSIER[s.checkinVerifie]?.icon ?? "badge" : "badge"} size={22} color={s.checkinVerifie ? DOSSIER[s.checkinVerifie]?.color ?? colors.white70 : colors.hospitalityGold} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.carteTitre}>{s.checkinVerifie ? DOSSIER[s.checkinVerifie]?.label ?? T("Dossier d’arrivée") : T("Dossier d’arrivée")}</Text>
              {s.checkinVerifie === "rejete" && s.checkinRejetMotif ? <Text style={styles.muted}>{s.checkinRejetMotif}</Text> : null}
              {!s.checkinVerifie ? <Text style={styles.muted}><Tr>{"Envoyez votre pièce d’identité avant d’arriver."}</Tr></Text> : null}
            </View>
            {s.checkinVerifie !== "valide" ? (
              <Button
                label={s.checkinVerifie ? "Modifier" : "Compléter"}
                variant="secondary"
                onPress={() => router.push({ pathname: "/dossier-arrivee", params: { reservation: s.id } })}
              />
            ) : null}
          </View>
        ) : null}

        {peutCheckin ? (
          <Button label="Check-in express" icon="key" loading={action.isPending} onPress={() => action.mutate("checkin_express")} />
        ) : null}
        {enCours ? <Button label="Check-out express" icon="logout" variant="secondary" loading={action.isPending} onPress={confirmerCheckout} /> : null}

        <View style={{ flexDirection: "row", gap: 10 }}>
          <Raccourci icon="room-service" label="Room service" onPress={() => router.push("/room-service")} />
          {TAXI_ACTIF ? <Raccourci icon="local-taxi" label="Taxi" onPress={() => router.push("/taxi")} /> : null}
          {s.hotelTelephone ? <Raccourci icon="call" label="Appeler" onPress={() => Linking.openURL(`tel:${s.hotelTelephone!.replace(/\s/g, "")}`)} /> : null}
        </View>
        <Button label="Voir l’établissement" variant="ghost" onPress={() => router.push(`/hotels/${s.hotelId}`)} />
      </ScrollView>
    </View>
  );
}

function Info({ icon, label, valeur }: { icon: IconName; label: string; valeur: string }) {
  return (
    <View style={styles.info}>
      <Icon name={icon} size={18} color={colors.white50} />
      <Text style={styles.infoLabel}><Tr>{label}</Tr></Text>
      <Text style={styles.infoValeur}>{valeur}</Text>
    </View>
  );
}

function Raccourci({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <View style={{ flex: 1 }}>
      <Button label={label} icon={icon} variant="secondary" onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  pass: { padding: 18, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: "rgba(201,148,58,0.35)", gap: 6 },
  statut: { alignSelf: "flex-start", fontFamily: fonts.interBold, fontSize: 11, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, textTransform: "uppercase" },
  hotel: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22, marginTop: 4 },
  muted: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 },
  info: { width: "47%", flexGrow: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, gap: 2 },
  infoLabel: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  infoValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  type: { color: colors.hospitalityGold, fontFamily: fonts.interSemiBold, fontSize: 13, textTransform: "capitalize", marginTop: 6 },
  carte: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  carteTitre: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  wifi: { color: colors.hospitalityGold, fontFamily: fonts.interBold, fontSize: 16, marginTop: 2 },
});
