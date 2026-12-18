import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { api, ApiError, qs } from "@/lib/api";
import { dateCourte } from "@/lib/format";
import { estUuid } from "@/lib/liens";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** GET /api/checkin-presence (web). */
type Presence = {
  found: boolean;
  mode?: "arrival" | "departure";
  presence_token?: string;
  room_service_url?: string | null;
  reservation?: {
    id: string;
    chambre_numero: string;
    chambre_type: string;
    chambre_etage: number | null;
    date_arrivee: string;
    date_depart: string;
    nb_nuits: number;
    statut: string;
  };
  client?: {
    nom: string;
    prenom: string;
    telephone: string;
    email: string;
    nationalite: string;
    cni_numero: string;
    cni_expiration: string;
  } | null;
};

/** GET /api/checkin-lookup : séjour enregistré sur place (walk-in) retrouvé par téléphone. */
type Lookup = {
  presence_token: string;
  reservation: { id: string; prenom: string; date_arrivee: string; date_depart: string; nb_nuits: number };
};

type Etat =
  | { type: "presence"; data: Presence }
  | { type: "walkin"; data: Lookup }
  | { type: "succes_arrivee"; chambre: string | null }
  | { type: "succes_depart" };

/**
 * Arrivée / départ express à l'hôtel — port natif du parcours « présence »
 * de web/app/checkin-digital (QR code de l'entrée : /checkin-digital?hotel=…) :
 * l'appli retrouve le séjour du compte dans cet hôtel (ou par téléphone) et
 * le voyageur confirme son arrivée ou son départ. L'enregistrement complet
 * sans réservation (pièce d'identité, visage) reste sur la page officielle.
 */
export default function ArriveeScreen() {
  const { hotel } = useLocalSearchParams<{ hotel: string }>();
  const hotelId = estUuid(hotel) ? hotel : undefined;
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { T } = useT();
  const queryClient = useQueryClient();
  const [telephone, setTelephone] = useState("");
  const [etat, setEtat] = useState<Etat | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const infoHotel = useQuery({
    queryKey: ["hotels", "detail", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async () => (await api<{ hotel: { nom: string; logo_url?: string | null } }>(`/api/hotel-info${qs({ id: hotelId })}`)).hotel,
  });

  // Détection automatique : séjour du compte connecté dans cet hôtel.
  const detection = useQuery({
    queryKey: ["checkin-presence", hotelId, session?.user?.id ?? "visiteur"],
    enabled: Boolean(hotelId),
    staleTime: 0,
    queryFn: () => api<Presence>(`/api/checkin-presence${qs({ hotel: hotelId })}`),
  });

  const recherche = useMutation({
    mutationFn: async (tel: string): Promise<Etat | null> => {
      const p = await api<Presence>(`/api/checkin-presence${qs({ hotel: hotelId, telephone: tel })}`);
      if (p.found && p.reservation) return { type: "presence", data: p };
      try {
        const l = await api<Lookup>(`/api/checkin-lookup${qs({ hotel: hotelId, telephone: tel })}`);
        if (l.reservation) return { type: "walkin", data: l };
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404)) throw e;
      }
      return null;
    },
    onSuccess: (r) => {
      if (r) {
        setEtat(r);
        setErreur(null);
      } else {
        setErreur("Aucune réservation trouvée pour ce numéro. Vous pouvez vous enregistrer directement.");
      }
    },
    onError: (e) => setErreur(e instanceof ApiError ? e.message : "Erreur réseau."),
  });

  const confirmer = useMutation({
    mutationFn: async (action: "confirm_presence" | "confirm_departure"): Promise<Etat> => {
      const courant = etat ?? (detection.data?.found ? { type: "presence" as const, data: detection.data } : null);
      if (!courant || (courant.type !== "presence" && courant.type !== "walkin")) throw new Error("Réservation introuvable");

      if (courant.type === "walkin") {
        // Séjour enregistré sur place : départ par /api/checkout-confirm.
        await api("/api/checkout-confirm", {
          method: "POST",
          body: { reservation_id: courant.data.reservation.id, hotel_id: hotelId, presence_token: courant.data.presence_token },
        });
        return { type: "succes_depart" };
      }

      const p = courant.data;
      const r = await api<{ chambre?: string | null }>("/api/checkin-presence", {
        method: "POST",
        body: {
          action,
          hotel_id: hotelId,
          reservation_id: p.reservation!.id,
          presence_token: p.presence_token,
          ...(action === "confirm_presence" && p.client ? { client_data: p.client } : {}),
        },
      });
      return action === "confirm_presence" ? { type: "succes_arrivee", chambre: r.chambre ?? p.reservation!.chambre_numero } : { type: "succes_depart" };
    },
    onSuccess: (r) => {
      setEtat(r);
      setErreur(null);
      queryClient.invalidateQueries({ queryKey: ["client"] });
    },
    onError: (e) => setErreur(e instanceof ApiError || e instanceof Error ? e.message : "Erreur réseau."),
  });

  // Enregistrement complet sur place (séjour, identité, pièce, visage) : écran natif.
  const enregistrementWeb = () => router.push(`/enregistrement?hotel=${encodeURIComponent(hotelId!)}` as never);

  if (!hotelId) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Arrivée à l'hôtel" />
        <Message icon="qr-code-2" title="QR code invalide" text="Scannez le QR code affiché à l'entrée ou à la réception de votre hôtel." />
      </View>
    );
  }
  if (detection.isLoading) return <Loading />;

  const courant: Etat | null = etat ?? (detection.data?.found && detection.data.reservation ? { type: "presence", data: detection.data } : null);
  const nomHotel = infoHotel.data?.nom ?? "";

  return (
    <View style={styles.page}>
      <ScreenHeader title="Arrivée & départ" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        <View style={styles.hotel}>
          {infoHotel.data?.logo_url ? <Image source={{ uri: infoHotel.data.logo_url }} style={styles.logo} contentFit="cover" /> : <Icon name="apartment" size={28} color={colors.white70} />}
          <Text style={styles.hotelNom} numberOfLines={2}>{nomHotel}</Text>
        </View>

        {erreur ? <Text style={styles.erreur}>{T(erreur)}</Text> : null}

        {courant?.type === "succes_arrivee" ? (
          <View style={styles.carte}>
            <Icon name="check-circle" size={56} color={colors.success} style={{ alignSelf: "center" }} />
            <Text style={styles.titre}>{T("Bienvenue !")}</Text>
            <Text style={styles.texte}>
              {courant.chambre ? T("Votre arrivée est enregistrée. Chambre {numero}.", { numero: courant.chambre }) : T("Votre arrivée est enregistrée.")}
            </Text>
            <Button label="Services de la chambre" icon="room-service" onPress={() => router.replace("/room-service")} />
            <Button label="Mon séjour" icon="key" variant="secondary" onPress={() => router.replace("/sejour")} />
          </View>
        ) : courant?.type === "succes_depart" ? (
          <View style={styles.carte}>
            <Icon name="flight-takeoff" size={56} color={colors.success} style={{ alignSelf: "center" }} />
            <Text style={styles.titre}>{T("Bon voyage !")}</Text>
            <Text style={styles.texte}>{T("Votre départ est enregistré. Merci pour votre séjour.")}</Text>
            <Button label="Laisser un avis" icon="rate-review" onPress={() => router.replace("/carnet")} />
          </View>
        ) : courant?.type === "presence" ? (
          <CarteSejour
            presence={courant.data}
            enCours={confirmer.isPending}
            onConfirmer={() => confirmer.mutate(courant.data.mode === "departure" ? "confirm_departure" : "confirm_presence")}
          />
        ) : courant?.type === "walkin" ? (
          <View style={styles.carte}>
            <Text style={styles.etiquette}>{T("Séjour en cours")}</Text>
            <Text style={styles.titre}>{courant.data.reservation.prenom}</Text>
            <Text style={styles.texte}>
              {dateCourte(courant.data.reservation.date_arrivee)} → {dateCourte(courant.data.reservation.date_depart)}
            </Text>
            <Button label="Confirmer mon départ" icon="logout" loading={confirmer.isPending} onPress={() => confirmer.mutate("confirm_departure")} />
          </View>
        ) : (
          <View style={styles.carte}>
            <Text style={styles.titre}>{T("Retrouver ma réservation")}</Text>
            <Text style={styles.texte}>
              {session
                ? T("Aucune réservation de votre compte n'a été trouvée dans cet hôtel. Recherchez-la avec le numéro utilisé pour réserver.")
                : T("Connectez-vous pour retrouver automatiquement votre réservation, ou recherchez-la avec votre numéro de téléphone.")}
            </Text>
            <Field label="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" placeholder="+225 07 00 00 00 00" />
            <Button
              label="Rechercher"
              icon="search"
              disabled={telephone.trim().length < 6}
              loading={recherche.isPending}
              onPress={() => recherche.mutate(telephone.trim())}
            />
            {!session ? <Button label="Se connecter" variant="secondary" icon="login" onPress={() => router.push("/connexion")} /> : null}
            <View style={styles.separateur} />
            <Text style={styles.texte}>{T("Pas de réservation ? Enregistrez-vous sur place (pièce d'identité et photo).")}</Text>
            <Button label="M'enregistrer sur place" variant="secondary" icon="how-to-reg" onPress={enregistrementWeb} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function CarteSejour({ presence, enCours, onConfirmer }: { presence: Presence; enCours: boolean; onConfirmer: () => void }) {
  const { T } = useT();
  const r = presence.reservation!;
  const depart = presence.mode === "departure";
  return (
    <View style={styles.carte}>
      <Text style={styles.etiquette}>{depart ? T("Séjour en cours") : T("Réservation trouvée")}</Text>
      {presence.client?.prenom ? <Text style={styles.titre}>{T("Bonjour {prenom}", { prenom: presence.client.prenom })}</Text> : null}
      <View style={styles.infos}>
        <Info icon="meeting-room" label={T("Chambre")} valeur={[r.chambre_type.replace(/_/g, " "), r.chambre_numero].filter(Boolean).join(" · ")} />
        <Info icon="login" label={T("Arrivée")} valeur={dateCourte(r.date_arrivee)} />
        <Info icon="logout" label={T("Départ")} valeur={dateCourte(r.date_depart)} />
      </View>
      <Button label={depart ? "Confirmer mon départ" : "Confirmer mon arrivée"} icon={depart ? "logout" : "login"} loading={enCours} onPress={onConfirmer} />
    </View>
  );
}

function Info({ icon, label, valeur }: { icon: "meeting-room" | "login" | "logout"; label: string; valeur: string }) {
  return (
    <View style={styles.info}>
      <Icon name={icon} size={18} color={colors.white60} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValeur} numberOfLines={1}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  hotel: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: { width: 52, height: 52, borderRadius: 12, backgroundColor: colors.card },
  hotelNom: { flex: 1, color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  erreur: { color: "#FF4D55", fontFamily: fonts.interMedium, fontSize: 13 },
  carte: { borderRadius: 18, padding: 16, gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  etiquette: { color: colors.hospitalityGold, fontFamily: fonts.interBold, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20, textAlign: "left" },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20 },
  infos: { gap: 8 },
  info: { flexDirection: "row", alignItems: "center", gap: 10 },
  infoLabel: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, width: 70 },
  infoValeur: { flex: 1, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  separateur: { height: 1, backgroundColor: colors.white10, marginVertical: 4 },
});
