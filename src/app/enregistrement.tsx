import { useMutation, useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PhotosVisage, type PhotosVisageValeur } from "@/components/arrivee/PhotosVisage";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { useClientProfile } from "@/hooks/queries";
import { api, ApiError, apiEnvoyerImage } from "@/lib/api";
import { dateCourte, isoJour, nbNuits } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { alerte } from "@/lib/alerte";

type Etape = "sejour" | "infos" | "cni" | "visage" | "recap";
const ETAPES: { id: Etape; label: string }[] = [
  { id: "sejour", label: "Séjour" },
  { id: "infos", label: "Infos" },
  { id: "cni", label: "Identité" },
  { id: "visage", label: "Visage" },
  { id: "recap", label: "Envoi" },
];
type Chambre = { adultes: number; enfants: number };

/** Mêmes nationalités que le dossier d'arrivée (formulaires web). */
const PAYS = [
  "Ivoirienne", "Sénégalaise", "Camerounaise", "Malienne", "Burkinabè", "Togolaise", "Béninoise",
  "Guinéenne", "Nigérienne", "Congolaise", "Française", "Belge", "Suisse", "Canadienne", "Américaine",
  "Marocaine", "Algérienne", "Tunisienne", "Égyptienne", "Ghanéenne", "Nigériane", "Libérienne",
  "Sierra-léonaise", "Gambienne", "Cap-verdienne", "Autre",
];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Enregistrement sur place, sans réservation — port de web/app/checkin-digital
 * (étapes Séjour, Infos, Identité, Visage, Envoi). La demande part par
 * POST /api/checkin-submit et la réception attribue la chambre ; pour une
 * arrivée du jour, l'écran suit l'attribution (GET /api/checkin-status).
 */
export default function EnregistrementScreen() {
  const { hotel: hotelId = "" } = useLocalSearchParams<{ hotel?: string }>();
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const profil = useClientProfile();

  const [etape, setEtape] = useState<Etape>("sejour");
  const [arrivee, setArrivee] = useState(isoJour());
  const [depart, setDepart] = useState(isoJour(1));
  const [adultes, setAdultes] = useState(1);
  const [enfants, setEnfants] = useState(0);
  const [nbChambres, setNbChambres] = useState(1);
  const [repartitionSaisie, setRepartitionSaisie] = useState<Chambre[]>([]);
  // null = pas encore modifié : valeur reprise du profil réel du compte connecté.
  const [prenomSaisi, setPrenom] = useState<string | null>(null);
  const [nomSaisi, setNom] = useState<string | null>(null);
  const [telephoneSaisi, setTelephone] = useState<string | null>(null);
  const [emailSaisi, setEmail] = useState<string | null>(null);
  const [nationalite, setNationalite] = useState("Ivoirienne");
  const [choixPays, setChoixPays] = useState(false);
  const [cniNumero, setCniNumero] = useState("");
  const [cniExpiration, setCniExpiration] = useState("");
  const [cni, setCni] = useState<{ recto: string | null; verso: string | null }>({ recto: null, verso: null });
  const [envoiCni, setEnvoiCni] = useState<"recto" | "verso" | null>(null);
  const [visage, setVisage] = useState<PhotosVisageValeur>({ front: null, left: null, right: null });
  const [erreur, setErreur] = useState("");

  const p = profil.data;
  const prenom = prenomSaisi ?? p?.prenom ?? "";
  const nom = nomSaisi ?? p?.nom ?? "";
  const telephone = telephoneSaisi ?? p?.telephone ?? "";
  const email = emailSaisi ?? p?.email ?? "";

  // Une seule chambre : tous les voyageurs y sont ; plusieurs : répartition à saisir.
  const repartition: Chambre[] =
    nbChambres === 1
      ? [{ adultes, enfants }]
      : Array.from({ length: nbChambres }, (_, i) => repartitionSaisie[i] ?? { adultes: i === 0 ? 1 : 0, enfants: 0 });
  const setRepartition = (maj: (r: Chambre[]) => Chambre[]) => setRepartitionSaisie(maj(repartition));

  const hotel = useQuery({
    queryKey: ["hotel-info", hotelId],
    enabled: Boolean(hotelId),
    queryFn: () => api<{ hotel: { nom: string; logo_url: string | null } }>(`/api/hotel-info?id=${encodeURIComponent(hotelId)}`),
  });

  const envoi = useMutation({
    mutationFn: () =>
      api<{ id: string; is_immediate?: boolean }>("/api/checkin-submit", {
        method: "POST",
        body: {
          hotel_id: hotelId,
          date_arrivee: arrivee,
          date_depart: depart,
          nb_adultes: adultes,
          nb_enfants: enfants,
          nb_chambres: nbChambres,
          nb_personnes_par_chambre: Math.max(...repartition.map((c) => c.adultes + c.enfants)),
          repartition_chambres: repartition,
          nom: nom.trim(),
          prenom: prenom.trim(),
          telephone: telephone.trim(),
          email: email.trim(),
          nationalite,
          cni_numero: cniNumero.trim(),
          cni_expiration: cniExpiration.trim(),
          cni_photo_recto: cni.recto,
          cni_photo_verso: cni.verso,
          face_photo_front: visage.front,
          face_photo_left: visage.left,
          face_photo_right: visage.right,
        },
      }),
  });

  const demandeId = envoi.data?.id;
  const immediat = Boolean(envoi.data?.is_immediate);
  const statut = useQuery({
    queryKey: ["checkin-status", demandeId],
    enabled: Boolean(demandeId) && immediat,
    refetchInterval: (q) => (q.state.data?.statut === "approuve" ? false : 5000),
    queryFn: () => api<{ statut: string }>(`/api/checkin-status?id=${encodeURIComponent(demandeId!)}`),
  });

  const photoCni = async (face: "recto" | "verso", camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return alerte("Autorisation requise", camera ? "Autorisez l’appareil photo pour photographier votre pièce." : "Autorisez l’accès à vos photos.");
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.8, allowsEditing: true };
    const r = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (r.canceled || !r.assets[0]) return;
    setEnvoiCni(face);
    try {
      const res = await apiEnvoyerImage<{ url?: string }>("/api/checkin-upload", r.assets[0], { hotelId, type: face === "recto" ? "cni_recto" : "cni_verso" });
      if (res.url) setCni((c) => ({ ...c, [face]: res.url! }));
    } catch (e) {
      alerte("Photo non envoyée", e instanceof ApiError ? e.message : "Réessayez dans un instant.");
    } finally {
      setEnvoiCni(null);
    }
  };
  const choisirCni = (face: "recto" | "verso") =>
    alerte(face === "recto" ? "Recto de la pièce" : "Verso de la pièce", undefined, [
      { text: "Prendre une photo", onPress: () => photoCni(face, true) },
      { text: "Choisir dans la galerie", onPress: () => photoCni(face, false) },
      { text: "Annuler", style: "cancel" },
    ]);

  if (!hotelId) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Enregistrement" />
        <Message icon="qr-code-2" title="QR code invalide" text="Scannez le QR code affiché à l'entrée ou à la réception de votre hôtel." />
      </View>
    );
  }

  if (envoi.isSuccess) {
    const prete = statut.data?.statut === "approuve";
    return (
      <View style={styles.page}>
        <ScreenHeader title="Enregistrement" />
        <ScrollView contentContainerStyle={{ padding: 24, gap: 14, alignItems: "center", paddingBottom: insets.bottom + 32 }}>
          <Icon name="check-circle" size={60} color={colors.success} />
          <Text style={styles.titre}><Tr>{immediat ? "Bienvenue !" : "Demande envoyée !"}</Tr></Text>
          <Text style={styles.texte}>
            <Tr>{immediat ? "Votre arrivée est enregistrée. La réception attribue votre chambre." : "Votre réservation est bien reçue. Nous l'avons enregistrée dans notre système."}</Tr>
          </Text>
          {demandeId ? <Text style={styles.ref}>{T("Référence")} : {demandeId.slice(0, 8).toUpperCase()}</Text> : null}
          <View style={styles.suivi}>
            <Ligne fait texte="Documents reçus" />
            {immediat ? <Ligne fait texte="Heure d'arrivée enregistrée" /> : <Ligne fait texte="Réservation enregistrée" />}
            {immediat ? (
              <Ligne fait={prete} texte={prete ? "Chambre assignée !" : "Attribution chambre en cours…"} />
            ) : (
              <Ligne fait={false} texte="En attente de confirmation…" />
            )}
          </View>
          <Button label="Terminer" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={{ alignSelf: "stretch" }} />
        </ScrollView>
      </View>
    );
  }

  const index = ETAPES.findIndex((e) => e.id === etape);
  const nuits = nbNuits(arrivee, depart);
  const totalRepartis = repartition.reduce((s, c) => ({ a: s.a + c.adultes, e: s.e + c.enfants }), { a: 0, e: 0 });
  const repartitionOk = totalRepartis.a === adultes && totalRepartis.e === enfants && repartition.every((c) => c.adultes >= 1);

  const suivant = () => {
    setErreur("");
    if (etape === "sejour") {
      if (!DATE.test(arrivee) || !DATE.test(depart)) return setErreur(T("Dates au format AAAA-MM-JJ."));
      if (arrivee < isoJour()) return setErreur(T("La date d'arrivée ne peut pas être passée."));
      if (nuits <= 0) return setErreur(T("La date de départ doit suivre la date d'arrivée."));
      if (!repartitionOk) return setErreur(T("Répartissez tous les voyageurs, avec au moins un adulte par chambre."));
    }
    if (etape === "infos" && (!prenom.trim() || !nom.trim() || !telephone.trim())) return setErreur(T("Prénom, nom et téléphone sont obligatoires."));
    if (etape === "cni") {
      if (cniExpiration.trim() && !DATE.test(cniExpiration.trim())) return setErreur(T("Date d’expiration au format AAAA-MM-JJ."));
      if (!cni.recto || !cni.verso) return setErreur(T("Ajoutez les photos recto et verso de votre pièce."));
    }
    if (etape === "visage" && (!visage.front || !visage.left || !visage.right)) return setErreur(T("Prenez les trois photos du visage."));
    if (etape === "recap") return envoi.mutate();
    setEtape(ETAPES[index + 1].id);
  };

  return (
    <View style={styles.page}>
      <ScreenHeader title={hotel.data?.hotel?.nom ?? "Enregistrement"} />
      <View style={styles.barre}>
        {ETAPES.map((e, i) => (
          <View key={e.id} style={[styles.barreCase, i <= index && { backgroundColor: colors.otelixRed }]} />
        ))}
      </View>
      <Text style={styles.etape}>{T("Étape")} {index + 1}/{ETAPES.length} — {T(ETAPES[index].label)}</Text>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        {etape === "sejour" ? (
          <>
            <Field label="Arrivée (AAAA-MM-JJ)" value={arrivee} onChangeText={setArrivee} keyboardType="numbers-and-punctuation" maxLength={10} />
            <Field label="Départ (AAAA-MM-JJ)" value={depart} onChangeText={setDepart} keyboardType="numbers-and-punctuation" maxLength={10} />
            {nuits > 0 ? <Text style={styles.muted}>{nuits} {T(nuits > 1 ? "nuits" : "nuit")}</Text> : null}
            <Compteur label="Adultes" valeur={adultes} min={1} max={20} onChange={setAdultes} />
            <Compteur label="Enfants" valeur={enfants} min={0} max={20} onChange={setEnfants} />
            <Compteur label="Chambres" valeur={nbChambres} min={1} max={Math.min(10, adultes)} onChange={setNbChambres} />
            {nbChambres > 1 ? (
              <View style={{ gap: 8 }}>
                <Text style={styles.section}><Tr>{"Répartition par chambre"}</Tr></Text>
                {repartition.map((c, i) => (
                  <View key={i} style={styles.chambre}>
                    <Text style={styles.chambreTitre}>{T("Chambre")} {i + 1}</Text>
                    <Compteur label="Adultes" valeur={c.adultes} min={1} max={adultes} onChange={(v) => setRepartition((r) => r.map((x, j) => (j === i ? { ...x, adultes: v } : x)))} />
                    <Compteur label="Enfants" valeur={c.enfants} min={0} max={enfants} onChange={(v) => setRepartition((r) => r.map((x, j) => (j === i ? { ...x, enfants: v } : x)))} />
                  </View>
                ))}
                <Text style={[styles.muted, !repartitionOk && { color: "#FF4D55" }]}>
                  {T("Répartis")} : {totalRepartis.a}/{adultes} {T("adultes")} · {totalRepartis.e}/{enfants} {T("enfants")}
                </Text>
              </View>
            ) : null}
          </>
        ) : null}

        {etape === "infos" ? (
          <>
            <Field label="Prénom" value={prenom} onChangeText={setPrenom} autoComplete="given-name" />
            <Field label="Nom" value={nom} onChangeText={setNom} autoComplete="family-name" />
            <Field label="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" />
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
            <Text style={styles.label}><Tr>{"Nationalité"}</Tr></Text>
            <Pressable onPress={() => setChoixPays(true)} style={styles.select}>
              <Text style={styles.selectTexte}>{nationalite}</Text>
              <Icon name="expand-more" size={20} color={colors.white60} />
            </Pressable>
          </>
        ) : null}

        {etape === "cni" ? (
          <>
            <Field label="Numéro de la pièce" value={cniNumero} onChangeText={setCniNumero} autoCapitalize="characters" autoCorrect={false} />
            <Field label="Date d’expiration (AAAA-MM-JJ)" value={cniExpiration} onChangeText={setCniExpiration} keyboardType="numbers-and-punctuation" maxLength={10} />
            <View style={{ flexDirection: "row", gap: 12 }}>
              {(["recto", "verso"] as const).map((face) => (
                <Pressable key={face} onPress={() => choisirCni(face)} disabled={envoiCni !== null} style={styles.photo}>
                  {cni[face] ? <Image source={{ uri: cni[face]! }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                  <View style={[styles.photoVoile, cni[face] && { backgroundColor: "rgba(0,0,0,0.35)" }]}>
                    {envoiCni === face ? (
                      <ActivityIndicator color={colors.white} />
                    ) : (
                      <>
                        <Icon name={cni[face] ? "check-circle" : "add-a-photo"} size={26} color={cni[face] ? colors.success : colors.white70} />
                        <Text style={styles.photoTexte}><Tr>{face === "recto" ? "Recto" : "Verso"}</Tr></Text>
                      </>
                    )}
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {etape === "visage" ? (
          <>
            <Text style={styles.texte}><Tr>{"Trois photos de votre visage permettent à la réception de vérifier votre identité."}</Tr></Text>
            <PhotosVisage hotelId={hotelId} valeur={visage} onChange={setVisage} />
          </>
        ) : null}

        {etape === "recap" ? (
          <View style={styles.chambre}>
            <Recap label="Séjour" valeur={`${dateCourte(arrivee)} → ${dateCourte(depart)} · ${nuits} ${T(nuits > 1 ? "nuits" : "nuit")}`} />
            <Recap label="Voyageurs" valeur={`${adultes} ${T(adultes > 1 ? "adultes" : "adulte")}${enfants ? ` · ${enfants} ${T(enfants > 1 ? "enfants" : "enfant")}` : ""} · ${nbChambres} ${T(nbChambres > 1 ? "chambres" : "chambre")}`} />
            <Recap label="Identité" valeur={`${prenom.trim()} ${nom.trim()} · ${telephone.trim()}`} />
            <Recap label="Documents" valeur={T("Pièce d'identité et 3 photos du visage")} />
          </View>
        ) : null}

        {erreur || envoi.isError ? <Text style={styles.erreur}>{erreur || (envoi.error instanceof ApiError ? envoi.error.message : T("Erreur réseau."))}</Text> : null}
        <View style={{ flexDirection: "row", gap: 10 }}>
          {index > 0 ? <Button label="Retour" variant="secondary" onPress={() => { setErreur(""); setEtape(ETAPES[index - 1].id); }} style={{ flex: 1 }} /> : null}
          <Button
            label={etape === "recap" ? "Envoyer" : "Continuer"}
            icon={etape === "recap" ? "send" : undefined}
            loading={envoi.isPending}
            disabled={envoiCni !== null}
            onPress={suivant}
            style={{ flex: 2 }}
          />
        </View>
      </ScrollView>

      <Sheet visible={choixPays} onClose={() => setChoixPays(false)} title="Nationalité" icon="public">
        {PAYS.map((n) => (
          <Choice key={n} label={n} selected={nationalite === n} onPress={() => { setNationalite(n); setChoixPays(false); }} />
        ))}
      </Sheet>
    </View>
  );
}

function Compteur({ label, valeur, min, max, onChange }: { label: string; valeur: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <View style={styles.compteur}>
      <Text style={[styles.label, { flex: 1 }]}><Tr>{label}</Tr></Text>
      <Pressable onPress={() => onChange(Math.max(min, valeur - 1))} disabled={valeur <= min} style={[styles.rond, valeur <= min && { opacity: 0.4 }]} accessibilityLabel="Moins">
        <Icon name="remove" size={18} />
      </Pressable>
      <Text style={styles.compteurValeur}>{valeur}</Text>
      <Pressable onPress={() => onChange(Math.min(max, valeur + 1))} disabled={valeur >= max} style={[styles.rond, valeur >= max && { opacity: 0.4 }]} accessibilityLabel="Plus">
        <Icon name="add" size={18} />
      </Pressable>
    </View>
  );
}

function Ligne({ fait, texte }: { fait: boolean; texte: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Icon name={fait ? "check-circle" : "schedule"} size={18} color={fait ? colors.success : colors.white50} />
      <Text style={[styles.texte, { textAlign: "left", flex: 1 }]}><Tr>{texte}</Tr></Text>
    </View>
  );
}

function Recap({ label, valeur }: { label: string; valeur: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={styles.muted}><Tr>{label}</Tr></Text>
      <Text style={styles.chambreTitre}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  barre: { flexDirection: "row", gap: 4, paddingHorizontal: 16, marginTop: 4 },
  barreCase: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.white10 },
  etape: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, paddingHorizontal: 16, marginTop: 8 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24, textAlign: "center" },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20, textAlign: "center" },
  ref: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  suivi: { alignSelf: "stretch", gap: 10, backgroundColor: colors.surface, borderRadius: 14, padding: 14 },
  muted: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  section: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15, marginTop: 4 },
  label: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  select: { minHeight: 50, borderRadius: 12, paddingHorizontal: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  selectTexte: { color: colors.white, fontFamily: fonts.inter, fontSize: 15 },
  compteur: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 },
  compteurValeur: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 16, minWidth: 24, textAlign: "center" },
  rond: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  chambre: { gap: 8, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  chambreTitre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  photo: { flex: 1, height: 120, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderStyle: "dashed", borderColor: colors.white20, backgroundColor: colors.surface },
  photoVoile: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", gap: 6 },
  photoTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  erreur: { color: "#FF4D55", fontFamily: fonts.interMedium, fontSize: 13 },
});
