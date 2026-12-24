import { useT } from "@/providers/LangProvider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PhotosVisage, type PhotosVisageValeur } from "@/components/arrivee/PhotosVisage";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { ChampDate } from "@/components/ui/ChampDate";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { api, ApiError, apiEnvoyerImage, qs } from "@/lib/api";
import { capitaliser, dateCourte } from "@/lib/format";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";

/** GET /api/checkin-client?res=… (accès : voyageur propriétaire de la réservation). */
interface Dossier {
  reservation: { id: string; hotel_id: string; date_arrivee: string; date_depart: string; nb_nuits: number; statut: string };
  client: {
    nom: string;
    prenom: string;
    telephone: string | null;
    email: string | null;
    preferences?: { cni_numero?: string; cni_expiration?: string; cni_nationalite?: string; cni_photo_recto?: string; cni_photo_verso?: string; face_photo_front?: string; face_photo_left?: string; face_photo_right?: string };
  } | null;
  hotel: { id: string; nom: string; logo_url: string | null; ville: string } | null;
  chambre: { numero: string; type: string } | null;
}

/** Mêmes nationalités que le formulaire web (app/checkin-client/[reservationId]). */
const PAYS = [
  "Ivoirienne", "Sénégalaise", "Camerounaise", "Malienne", "Burkinabè", "Togolaise", "Béninoise",
  "Guinéenne", "Nigérienne", "Congolaise", "Française", "Belge", "Suisse", "Canadienne", "Américaine",
  "Marocaine", "Algérienne", "Tunisienne", "Égyptienne", "Ghanéenne", "Nigériane", "Libérienne",
  "Sierra-léonaise", "Gambienne", "Cap-verdienne", "Autre",
];

type Face = "recto" | "verso";

/**
 * Dossier d'arrivée — port de web/app/checkin-client/[reservationId] :
 * identité et pièce d'identité (numéro, expiration, nationalité, photos
 * recto/verso), vérifiés ensuite par l'établissement.
 */
export default function DossierArriveeScreen() {
  // token : jeton signé du lien/QR de pré-enregistrement (scanner) ; sans lui,
  // le serveur exige que le compte connecté soit le titulaire de la réservation.
  const { reservation, token } = useLocalSearchParams<{ reservation: string; token?: string }>();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const dossier = useQuery({
    queryKey: ["dossier-arrivee", reservation],
    enabled: Boolean(reservation),
    retry: false,
    queryFn: () => api<Dossier>(`/api/checkin-client${qs({ res: reservation, token: token || undefined })}`),
  });

  if (dossier.isLoading) return <Loading />;
  if (dossier.isError || !dossier.data) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Dossier d’arrivée" />
        <Message
          icon="badge"
          title="Dossier indisponible"
          text={dossier.error instanceof ApiError ? dossier.error.message : "Réessayez dans un instant."}
          actionLabel="Réessayer"
          onAction={() => dossier.refetch()}
        />
      </View>
    );
  }
  return (
    <Formulaire
      d={dossier.data}
      reservationId={reservation!}
      token={token || undefined}
      paddingBas={insets.bottom}
      onEnvoye={() => {
        queryClient.invalidateQueries({ queryKey: ["stay-pass"] });
        queryClient.invalidateQueries({ queryKey: ["dossier-arrivee", reservation] });
      }}
    />
  );
}

function Formulaire({ d, reservationId, token, paddingBas, onEnvoye }: { d: Dossier; reservationId: string; token?: string; paddingBas: number; onEnvoye: () => void }) {
  const { T } = useT();
  const c = d.client;
  const pref = c?.preferences ?? {};
  const [nom, setNom] = useState(c?.nom ?? "");
  const [prenom, setPrenom] = useState(c?.prenom ?? "");
  const [telephone, setTelephone] = useState(c?.telephone ?? "");
  const [email, setEmail] = useState(c?.email ?? "");
  const [numero, setNumero] = useState(pref.cni_numero ?? "");
  const [expiration, setExpiration] = useState(pref.cni_expiration ?? "");
  const [nationalite, setNationalite] = useState(pref.cni_nationalite ?? "Ivoirienne");
  const [photos, setPhotos] = useState<Record<Face, string | null>>({ recto: pref.cni_photo_recto ?? null, verso: pref.cni_photo_verso ?? null });
  const [envoiPhoto, setEnvoiPhoto] = useState<Face | null>(null);
  const [visage, setVisage] = useState<PhotosVisageValeur>({ front: pref.face_photo_front ?? null, left: pref.face_photo_left ?? null, right: pref.face_photo_right ?? null });
  const [choixPays, setChoixPays] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState(false);

  const prendrePhoto = async (face: Face, camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      alerte("Autorisation requise", camera ? "Autorisez l’appareil photo pour photographier votre pièce." : "Autorisez l’accès à vos photos.");
      return;
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.8, allowsEditing: true };
    const r = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (r.canceled || !r.assets[0]) return;
    setEnvoiPhoto(face);
    try {
      const res = await apiEnvoyerImage<{ url?: string }>("/api/checkin-upload", r.assets[0], {
        hotelId: d.reservation.hotel_id,
        type: face === "recto" ? "cni_recto" : "cni_verso",
      });
      if (res.url) setPhotos((p) => ({ ...p, [face]: res.url! }));
    } catch (e) {
      alerte("Photo non envoyée", e instanceof ApiError ? e.message : "Réessayez dans un instant.");
    } finally {
      setEnvoiPhoto(null);
    }
  };

  const choisirSource = (face: Face) =>
    alerte(face === "recto" ? "Recto de la pièce" : "Verso de la pièce", undefined, [
      { text: "Prendre une photo", onPress: () => prendrePhoto(face, true) },
      { text: "Choisir dans la galerie", onPress: () => prendrePhoto(face, false) },
      { text: "Annuler", style: "cancel" },
    ]);

  const envoyer = useMutation({
    mutationFn: () =>
      api("/api/checkin-client", {
        method: "POST",
        body: {
          reservation_id: reservationId,
          token,
          nom: nom.trim(),
          prenom: prenom.trim(),
          telephone: telephone.trim(),
          email: email.trim(),
          cni_numero: numero.trim(),
          cni_expiration: expiration.trim(),
          cni_nationalite: nationalite,
          cni_photo_recto: photos.recto,
          cni_photo_verso: photos.verso,
          face_photo_front: visage.front,
          face_photo_left: visage.left,
          face_photo_right: visage.right,
        },
      }),
    onSuccess: () => {
      setEnvoye(true);
      onEnvoye();
    },
    onError: (e) => setErreur(e instanceof ApiError ? e.message : "Erreur lors de l’envoi. Réessayez."),
  });

  const valider = () => {
    setErreur(null);
    if (!nom.trim() || !prenom.trim()) return setErreur("Le nom et le prénom sont obligatoires.");
    if (!numero.trim()) return setErreur("Indiquez le numéro de votre pièce d’identité.");
    if (expiration.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(expiration.trim())) return setErreur("Date d’expiration invalide.");
    if (!photos.recto) return setErreur("Ajoutez la photo du recto de votre pièce.");
    envoyer.mutate();
  };

  if (envoye) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Dossier d’arrivée" />
        <View style={styles.succes}>
          <Icon name="check-circle" size={60} color={colors.success} />
          <Text style={styles.succesTitre}><Tr>{"Dossier envoyé"}</Tr></Text>
          <Text style={styles.texte}>
            {d.hotel?.nom ?? T("L’établissement")} <Tr>va vérifier vos informations. Vous serez prévenu dès que votre arrivée est validée.</Tr>
          </Text>
          <Button label="Retour à mon séjour" onPress={() => router.back()} style={{ alignSelf: "stretch" }} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <ScreenHeader title="Dossier d’arrivée" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: paddingBas + 32 }} keyboardShouldPersistTaps="handled">
        <View style={styles.recap}>
          <View style={styles.recapLogo}>
            {d.hotel?.logo_url ? <Image source={{ uri: d.hotel.logo_url }} style={StyleSheet.absoluteFill} contentFit="contain" /> : <Icon name="hotel" size={22} color={colors.white50} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.recapNom}>{d.hotel?.nom ?? T("Établissement")}</Text>
            <Text style={styles.muted}>
              {dateCourte(d.reservation.date_arrivee)} → {dateCourte(d.reservation.date_depart)}
              {d.chambre ? ` · ${capitaliser(d.chambre.type.replace(/[-_]/g, " "))}` : ""}
            </Text>
          </View>
        </View>

        <Text style={styles.texte}><Tr>{"Gagnez du temps à la réception : envoyez votre identité avant votre arrivée. Ces informations sont transmises uniquement à l’établissement."}</Tr></Text>

        <Text style={styles.section}><Tr>{"Identité"}</Tr></Text>
        <Field label="Prénom" value={prenom} onChangeText={setPrenom} autoComplete="given-name" />
        <Field label="Nom" value={nom} onChangeText={setNom} autoComplete="family-name" />
        <Field label="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" />
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />

        <Text style={styles.section}><Tr>{"Pièce d’identité"}</Tr></Text>
        <Field label="Numéro de la pièce" value={numero} onChangeText={setNumero} autoCapitalize="characters" autoCorrect={false} />
        <ChampDate label="Date d’expiration" valeur={expiration} onChange={setExpiration} effacable />
        <View style={{ gap: 6 }}>
          <Text style={styles.label}><Tr>{"Nationalité"}</Tr></Text>
          <Pressable onPress={() => setChoixPays(true)} style={styles.select}>
            <Text style={styles.selectTexte}>{nationalite}</Text>
            <Icon name="expand-more" size={20} color={colors.white60} />
          </Pressable>
        </View>

        <View style={styles.photos}>
          {(["recto", "verso"] as const).map((face) => (
            <Pressable key={face} onPress={() => choisirSource(face)} disabled={envoiPhoto !== null} style={styles.photo} accessibilityLabel={`${T("Photo")} ${face}`}>
              {photos[face] ? <Image source={{ uri: photos[face]! }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              <View style={[styles.photoVoile, photos[face] && { backgroundColor: "rgba(0,0,0,0.35)" }]}>
                {envoiPhoto === face ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <>
                    <Icon name={photos[face] ? "check-circle" : "add-a-photo"} size={26} color={photos[face] ? colors.success : colors.white70} />
                    <Text style={styles.photoTexte}>{face === "recto" ? T("Recto") : T("Verso")}{face === "verso" ? T(" (facultatif)") : ""}</Text>
                  </>
                )}
              </View>
            </Pressable>
          ))}
        </View>

        <Text style={styles.section}><Tr>{"Photos du visage (facultatif)"}</Tr></Text>
        <Text style={styles.muted}><Tr>{"Prises avec la caméra frontale, elles permettent à l’hôtel de vérifier votre identité plus vite à l’arrivée."}</Tr></Text>
        <PhotosVisage hotelId={d.reservation.hotel_id} valeur={visage} onChange={setVisage} />

        {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
        <Button label="Envoyer mon dossier" icon="send" onPress={valider} loading={envoyer.isPending} disabled={envoiPhoto !== null} />
      </ScrollView>

      <Sheet visible={choixPays} onClose={() => setChoixPays(false)} title="Nationalité" icon="public">
        {PAYS.map((p) => (
          <Choice key={p} label={p} selected={nationalite === p} onPress={() => { setNationalite(p); setChoixPays(false); }} />
        ))}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  recap: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  recapLogo: { width: 46, height: 46, borderRadius: 12, overflow: "hidden", backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  recapNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  muted: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  section: { color: colors.hospitalityGold, fontFamily: fonts.interBold, fontSize: 12, textTransform: "uppercase", letterSpacing: 1, marginTop: 6 },
  label: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  select: { minHeight: 50, borderRadius: 12, paddingHorizontal: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  selectTexte: { color: colors.white, fontFamily: fonts.inter, fontSize: 15 },
  photos: { flexDirection: "row", gap: 12 },
  photo: { flex: 1, height: 120, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderStyle: "dashed", borderColor: colors.white20, backgroundColor: colors.surface },
  photoVoile: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", gap: 6 },
  photoTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  erreur: { color: "#fca5a5", fontFamily: fonts.interMedium, fontSize: 13 },
  succes: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 14 },
  succesTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
});
