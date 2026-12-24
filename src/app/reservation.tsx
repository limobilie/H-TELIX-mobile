import { useT } from "@/providers/LangProvider";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { useClientProfile, useHotelDetail, useHotelModeVersement } from "@/hooks/queries";
import { api, ApiError, qs } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { ajouterHeures, ajouterJours, ajouterMois, dateCourte, fcfa, isoJour, nbNuits, nombre } from "@/lib/format";
import { ouvrirPaiement, type IssuePaiement } from "@/lib/paiement";
import { prixClientReservation } from "@/lib/pricing";
import type { HotelRoom } from "@/lib/types";
import { FCFA_PAR_POINT, MIN_POINTS } from "@/lib/points";
import { SuggestionsExchange } from "@/components/reservation/SuggestionsExchange";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

// Moyens proposés par le web (ReservationPaymentSection) ; la carte bancaire
// y est affichée « bientôt » (Jèko ne prend pas les cartes).
const MOYENS = [
  { value: "wave", label: "Wave", logo: require("../../assets/images/paiement/wave.png") },
  { value: "orange_money", label: "Orange Money", logo: require("../../assets/images/paiement/orange.png") },
  { value: "mtn_momo", label: "MTN Mobile Money", logo: require("../../assets/images/paiement/mtn.svg") },
  { value: "moov_money", label: "Moov Money", logo: require("../../assets/images/paiement/moov.png") },
  { value: "djamo", label: "Djamo", logo: require("../../assets/images/paiement/djamo.png") },
] as const;

const HEURES = ["08:00", "10:00", "12:00", "14:00", "16:00", "18:00", "20:00", "22:00"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Mode = "nuitee" | "heure" | "mensuel";
type Resultat = IssuePaiement;

/**
 * Réservation + paiement Jèko — même parcours que web/app/public/reservation
 * (useReservation) :
 *  - une chambre : nuitée, à l'heure (tarif_heure, 1 à 12 h) ou au mois
 *    (tarif_mensuel), avec les points OTELIX Bonus ;
 *  - plusieurs chambres (panier) : nuitée uniquement, sans points ;
 *  1. /api/public/reservations crée les réservations (le serveur recalcule les prix) ;
 *  2. /api/jeko/checkout prépare le paiement (montant relu en base), ouvert dans le navigateur ;
 *  3. Jèko renvoie vers otelix://paiement (via /api/jeko/retour-app).
 */
export default function ReservationScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ hotel: string; room?: string; checkin?: string; checkout?: string }>();
  const { session } = useAuth();
  const { data: hotel, isLoading } = useHotelDetail(params.hotel);
  const { data: modeVersement } = useHotelModeVersement(hotel?.id);
  const { data: profil } = useClientProfile();

  const chambres = useMemo(
    () => (hotel?.chambres ?? []).filter((c) => (c.tarif_nuit ?? 0) > 0 || (c.tarif_heure ?? 0) > 0 || (c.tarif_mensuel ?? 0) > 0),
    [hotel?.chambres],
  );
  const [selection, setSelection] = useState<string[]>(params.room ? [params.room] : []);
  const choisies: HotelRoom[] = chambres.filter((c) => selection.includes(c.id));
  if (choisies.length === 0 && chambres[0]) choisies.push(chambres[0]);
  const panier = choisies.length > 1;
  const chambre = choisies[0];

  const [modeVoulu, setModeVoulu] = useState<Mode>("nuitee");
  const [dureeHeures, setDureeHeures] = useState(2);
  const [dureeMois, setDureeMois] = useState(1);
  // Dates reprises d'une suggestion OTELIX Exchange (sinon aujourd'hui → demain).
  const dateParam = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= isoJour(0) ? v : null);
  const [checkin, setCheckin] = useState(() => dateParam(params.checkin) ?? isoJour(0));
  const [checkoutNuitee, setCheckoutNuitee] = useState(() => {
    const a = dateParam(params.checkin) ?? isoJour(0);
    const d = dateParam(params.checkout);
    return d && d > a ? d : ajouterJours(a, 1);
  });
  const [heure, setHeure] = useState("");
  const [guests, setGuests] = useState(1);
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [indicatif, setIndicatif] = useState("+225");
  const [tel, setTel] = useState("");
  const [notes, setNotes] = useState("");
  const [moyen, setMoyen] = useState<string>("wave");
  const [cgu, setCgu] = useState(false);
  const [utiliserPoints, setUtiliserPoints] = useState(false);

  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [resultat, setResultat] = useState<Resultat | null>(null);

  // Compte connecté : coordonnées préremplies une fois chargées (comme le web).
  const [profilApplique, setProfilApplique] = useState(false);
  if (profil && !profilApplique) {
    setProfilApplique(true);
    setPrenom((v) => v || profil.prenom);
    setNom((v) => v || profil.nom);
    setEmail((v) => v || profil.email);
    if (profil.telephone) {
      const m = profil.telephone.match(/^(\+\d{1,4})\s*(.*)$/);
      if (m) {
        setIndicatif(m[1]);
        setTel((v) => v || m[2]);
      } else setTel((v) => v || profil.telephone);
    }
  }

  // Modes heure / mois : une seule chambre dont le tarif est configuré (comme le web).
  const heureDispo = !panier && (chambre?.tarif_heure ?? 0) > 0;
  const moisDispo = !panier && (chambre?.tarif_mensuel ?? 0) > 0;
  const nuiteeDispo = choisies.every((c) => (c.tarif_nuit ?? 0) > 0);
  const mode: Mode =
    modeVoulu === "heure" && heureDispo ? "heure" : modeVoulu === "mensuel" && moisDispo ? "mensuel" : nuiteeDispo ? "nuitee" : heureDispo ? "heure" : "mensuel";

  const checkout = mode === "heure" ? checkin : mode === "mensuel" ? ajouterMois(checkin, dureeMois) : checkoutNuitee;
  const nuits = nbNuits(checkin, checkoutNuitee);

  // Disponibilité (même API que le web), demandée 400 ms après le dernier changement.
  const cle = { ids: choisies.map((c) => c.id).join(","), checkin, checkout, mode, heure, dureeHeures };
  const [cleStable, setCleStable] = useState(cle);
  const cleJson = JSON.stringify(cle);
  useEffect(() => {
    const t = setTimeout(() => setCleStable(JSON.parse(cleJson)), 400);
    return () => clearTimeout(t);
  }, [cleJson]);
  const pret =
    Boolean(cleStable.ids) &&
    (cleStable.mode === "heure" ? Boolean(cleStable.heure) : nbNuits(cleStable.checkin, cleStable.checkout) > 0);
  const dispo = useQuery({
    queryKey: ["disponibilite", cleStable],
    enabled: pret,
    staleTime: 30_000,
    queryFn: async () => {
      const reponses = await Promise.all(
        cleStable.ids.split(",").map((id) =>
          api<{ disponible?: boolean }>(
            `/api/public/chambres/${id}/disponibilite${qs(
              cleStable.mode === "heure"
                ? { checkin: cleStable.checkin, mode: "heure", heureArrivee: cleStable.heure, dureeHeures: cleStable.dureeHeures }
                : { checkin: cleStable.checkin, checkout: cleStable.checkout, mode: "nuitee" },
            )}`,
          ).then((r) => r.disponible ?? null),
        ),
      );
      if (reponses.some((d) => d === false)) return false;
      return reponses.every((d) => d === true) ? true : null;
    },
  });
  const disponible = pret ? (dispo.data ?? null) : null;
  const verifDispo = dispo.isFetching || JSON.stringify(cleStable) !== cleJson;

  if (isLoading) return <Loading />;
  if (!hotel) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="Réservation" />
        <Message icon="hotel" title="Établissement introuvable" />
      </View>
    );
  }
  if (!chambre) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="Réservation" />
        <Message icon="bed" title="Aucune chambre réservable" text="Cet établissement n'a pas encore publié de tarif." />
      </View>
    );
  }
  if (resultat) return <ResultatPaiement resultat={resultat} hotelNom={hotel.nom} />;

  // Prix : hébergement + frais de service par chambre (calcul du serveur, qui fait foi).
  const hebergements = choisies.map((c) =>
    mode === "heure" ? dureeHeures * (c.tarif_heure ?? 0) : mode === "mensuel" ? dureeMois * (c.tarif_mensuel ?? 0) : nuits * (c.tarif_nuit ?? 0),
  );
  const hebergement = hebergements.reduce((s, v) => s + v, 0);
  const fraisService = hebergements.reduce((s, v) => s + prixClientReservation(v, modeVersement).fraisService, 0);
  const totalClient = hebergement + fraisService;

  // Points OTELIX Bonus : une chambre, compte connecté, solde d'au moins 50 points.
  const solde = profil?.bonusPoints ?? 0;
  const pointsPossibles = !panier && session && solde >= MIN_POINTS;
  const points = pointsPossibles && utiliserPoints ? Math.min(solde, Math.floor(totalClient / FCFA_PAR_POINT)) : 0;
  const reduction = Math.min(totalClient, Math.round(points * FCFA_PAR_POINT));
  const totalNet = Math.max(0, totalClient - reduction);
  const capacite = Math.max(1, choisies.reduce((s, c) => s + (c.capacite ?? 2), 0));

  const basculerChambre = (id: string) => {
    if (mode !== "nuitee") return setSelection([id]);
    // Nuitée : sélection multiple (panier), au moins une chambre.
    const actuelle = choisies.map((c) => c.id);
    if (actuelle.includes(id)) {
      if (actuelle.length > 1) setSelection(actuelle.filter((x) => x !== id));
    } else if (actuelle.length < 10) setSelection([...actuelle, id]);
  };
  const changerArrivee = (delta: number) => {
    const suivante = ajouterJours(checkin, delta);
    if (suivante < isoJour(0)) return;
    setCheckin(suivante);
    if (checkoutNuitee <= suivante) setCheckoutNuitee(ajouterJours(suivante, 1));
  };
  const changerDepart = (delta: number) => {
    const suivante = ajouterJours(checkoutNuitee, delta);
    if (suivante <= checkin) return;
    setCheckoutNuitee(suivante);
  };

  const confirmer = async () => {
    setErreur(null);
    // Mêmes contrôles et messages que handleSubmit (useReservation du web).
    if (checkin < isoJour(0)) return setErreur("Merci de choisir une date à partir d'aujourd'hui.");
    if (mode === "nuitee" && nuits <= 0) return setErreur("La date de départ doit être après la date d'arrivée.");
    if (!heure) return setErreur("Veuillez indiquer votre heure d'arrivée prévue.");
    if (disponible === false) return setErreur("Cette chambre est déjà réservée sur ce créneau. Merci de choisir d'autres dates ou horaires.");
    if (!nom.trim() || !prenom.trim() || !email.trim() || !tel.trim()) return setErreur("Veuillez remplir tous les champs obligatoires.");
    if (!EMAIL.test(email.trim())) return setErreur("Format d'adresse email invalide.");
    if (!cgu) return setErreur("Merci d'accepter les conditions générales avant de confirmer.");

    setEnvoi(true);
    try {
      const telephone = `${indicatif} ${tel.trim()}`;
      const resa = await api<{ reservationIds: string[] }>("/api/public/reservations", {
        method: "POST",
        body: {
          hotelId: hotel.id,
          hotelNom: hotel.nom,
          rooms: choisies.map((c) => ({ roomId: c.id, roomType: c.type, roomNumero: c.numero, tarifNuit: c.tarif_nuit ?? 0 })),
          nom: nom.trim(),
          prenom: prenom.trim(),
          email: email.trim(),
          telephone,
          checkin,
          checkout,
          heureArrivee: heure,
          guests,
          notes: notes.trim() || undefined,
          paiement: moyen,
          modeFacturation: mode,
          ...(mode === "heure" ? { dureeHeures } : {}),
          ...(points > 0 ? { pointsBonusUtilises: points } : {}),
        },
      });

      if (totalNet <= 0) {
        // Entièrement réglé en points : rien à payer en ligne.
        setResultat("paye");
        return;
      }
      const paiement = await api<{ checkout_url: string }>("/api/jeko/checkout", {
        method: "POST",
        body: {
          montant: totalNet,
          description: `Réservation OTELIX · ${hotel.nom}`,
          client_nom: `${prenom.trim()} ${nom.trim()}`,
          client_email: email.trim(),
          client_telephone: telephone,
          reservation_id: resa.reservationIds.join(","),
          retour_app: true,
        },
      });
      setResultat(await ouvrirPaiement(paiement.checkout_url));
    } catch (e) {
      setErreur(e instanceof ApiError || e instanceof Error ? e.message : "Erreur lors de la réservation. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  const libelleHebergement =
    mode === "heure"
      ? `${fcfa(chambre.tarif_heure)} × ${dureeHeures} h`
      : mode === "mensuel"
        ? `${fcfa(chambre.tarif_mensuel)} × ${dureeMois} mois`
        : panier
          ? `${choisies.length} chambres × ${nuits} nuit${nuits > 1 ? "s" : ""}`
          : `${fcfa(chambre.tarif_nuit)} × ${nuits} nuit${nuits > 1 ? "s" : ""}`;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Réservation" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 22, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
          <View style={styles.hotel}>
            {hotel.cover_url ? <Image source={{ uri: hotel.cover_url }} style={styles.hotelImg} contentFit="cover" /> : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.hotelNom}>{hotel.nom}</Text>
              <Text style={styles.muted}>{[hotel.ville, hotel.pays].filter(Boolean).join(", ")}</Text>
            </View>
          </View>

          <Section titre={panier ? `Chambres (${choisies.length})` : "Chambre"}>
            {mode === "nuitee" && chambres.length > 1 ? (
              <Text style={styles.muted}><Tr>{"Touchez plusieurs chambres pour les réserver ensemble."}</Tr></Text>
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {chambres.map((c) => {
                const actif = choisies.some((x) => x.id === c.id);
                return (
                  <Pressable key={c.id} onPress={() => basculerChambre(c.id)} style={[styles.room, actif && styles.roomActif]} accessibilityState={{ selected: actif }}>
                    <View style={styles.roomImg}>
                      {c.photo_url ? <Image source={{ uri: c.photo_url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="bed" size={28} color={colors.white20} />}
                      {actif ? (
                        <View style={styles.roomCoche}>
                          <Icon name="check" size={16} />
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.roomType} numberOfLines={1}>
                      {c.type.replace(/_/g, " ")}
                    </Text>
                    <Text style={styles.muted} numberOfLines={1}>
                      N° {c.numero}{c.capacite ? ` · ${c.capacite} ${T("pers.")}` : ""}
                    </Text>
                    {c.tarif_nuit ? <Text style={styles.roomPrix}>{fcfa(c.tarif_nuit)} <Tr>/ nuit</Tr></Text> : null}
                    {c.tarif_heure ? <Text style={styles.roomPrixSec}>{fcfa(c.tarif_heure)} <Tr>/ heure</Tr></Text> : null}
                    {c.tarif_mensuel ? <Text style={styles.roomPrixSec}>{fcfa(c.tarif_mensuel)} <Tr>/ mois</Tr></Text> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Section>

          {heureDispo || moisDispo ? (
            <Section titre="Type de séjour">
              <View style={styles.wrap}>
                {nuiteeDispo ? <Puce label="Nuitée" actif={mode === "nuitee"} onPress={() => setModeVoulu("nuitee")} /> : null}
                {heureDispo ? <Puce label="À l’heure" actif={mode === "heure"} onPress={() => setModeVoulu("heure")} /> : null}
                {moisDispo ? <Puce label="Au mois" actif={mode === "mensuel"} onPress={() => setModeVoulu("mensuel")} /> : null}
              </View>
            </Section>
          ) : null}

          <Section titre={mode === "heure" ? "Créneau" : "Dates du séjour"}>
            <Stepper label={mode === "heure" ? "Date" : "Arrivée"} valeur={dateCourte(checkin)} onMoins={() => changerArrivee(-1)} onPlus={() => changerArrivee(1)} />
            {mode === "nuitee" ? (
              <Stepper label="Départ" valeur={dateCourte(checkoutNuitee)} onMoins={() => changerDepart(-1)} onPlus={() => changerDepart(1)} />
            ) : mode === "heure" ? (
              <Stepper label="Durée" valeur={`${dureeHeures} h`} onMoins={() => setDureeHeures((h) => Math.max(1, h - 1))} onPlus={() => setDureeHeures((h) => Math.min(12, h + 1))} />
            ) : (
              <>
                <Stepper label="Durée" valeur={`${dureeMois} mois`} onMoins={() => setDureeMois((m) => Math.max(1, m - 1))} onPlus={() => setDureeMois((m) => Math.min(12, m + 1))} />
                <Text style={styles.muted}><Tr>Départ le</Tr> {dateCourte(checkout)}</Text>
              </>
            )}
            <Stepper label="Voyageurs" valeur={String(guests)} onMoins={() => setGuests((g) => Math.max(1, g - 1))} onPlus={() => setGuests((g) => Math.min(capacite, g + 1))} />
            <Text style={styles.label}><Tr>{"Heure d’arrivée prévue *"}</Tr></Text>
            <View style={styles.wrap}>
              {HEURES.map((h) => (
                <Puce key={h} label={h} actif={heure === h} onPress={() => setHeure(h)} />
              ))}
            </View>
            {mode === "heure" && heure ? <Text style={styles.muted}><Tr>Fin du passage à</Tr> {ajouterHeures(heure, dureeHeures)}</Text> : null}
            <View style={styles.dispo}>
              {verifDispo && pret ? (
                <ActivityIndicator size="small" color={colors.white50} />
              ) : disponible === true ? (
                <>
                  <Icon name="check-circle" size={16} color={colors.success} />
                  <Text style={[styles.muted, { color: colors.success }]}>
                    {panier ? T("Toutes les chambres sont disponibles") : T("Disponible")}
                    {mode === "nuitee" ? ` · ${T(nuits > 1 ? "{n} nuits" : "{n} nuit", { n: nuits })}` : ""}
                  </Text>
                </>
              ) : disponible === false ? (
                <>
                  <Icon name="error-outline" size={16} color={colors.otelixRed} />
                  <Text style={[styles.muted, { color: colors.otelixRed }]}>
                    {panier ? T("Une des chambres est déjà réservée sur ces dates") : T("Déjà réservée sur ce créneau")}
                  </Text>
                </>
              ) : null}
            </View>
            {disponible === false && !verifDispo && hotel ? (
              <SuggestionsExchange hotelId={hotel.id} roomId={chambre?.id} checkin={checkin} checkout={checkout} />
            ) : null}
          </Section>

          <Section titre="Vos coordonnées">
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Champ label="Prénom *" value={prenom} onChange={setPrenom} style={{ flex: 1 }} autoComplete="given-name" />
              <Champ label="Nom *" value={nom} onChange={setNom} style={{ flex: 1 }} autoComplete="family-name" />
            </View>
            <Champ label="Email *" value={email} onChange={setEmail} keyboardType="email-address" autoComplete="email" />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Champ label="Indicatif" value={indicatif} onChange={setIndicatif} style={{ width: 90 }} keyboardType="phone-pad" />
              <Champ label="Téléphone *" value={tel} onChange={setTel} style={{ flex: 1 }} keyboardType="phone-pad" autoComplete="tel" />
            </View>
            <Champ label="Précisions (facultatif)" value={notes} onChange={setNotes} multiline />
          </Section>

          {pointsPossibles ? (
            <Pressable onPress={() => setUtiliserPoints((v) => !v)} style={styles.points}>
              <Icon name="stars" size={22} color={colors.hospitalityGold} />
              <View style={{ flex: 1 }}>
                <Text style={styles.pointsTitre}><Tr>{"Utiliser mes points OTELIX Bonus"}</Tr></Text>
                <Text style={styles.muted}>
                  <Tr>Solde :</Tr> {nombre(solde)} <Tr>pts · 1 pt = 0,5 FCFA</Tr>{points > 0 ? ` · ${T("{n} pts utilisés", { n: nombre(points) })}` : ""}
                </Text>
              </View>
              <View style={[styles.check, utiliserPoints && styles.checkOn]}>{utiliserPoints ? <Icon name="check" size={16} /> : null}</View>
            </Pressable>
          ) : null}

          {totalNet > 0 ? (
            <Section titre="Paiement">
              <Text style={styles.muted}><Tr>{"Paiement sécurisé via la plateforme. Choisissez votre mode de règlement (Mobile Money ou Djamo)."}</Tr></Text>
              <View style={styles.moyens}>
                {MOYENS.map((m) => (
                  <Pressable key={m.value} onPress={() => setMoyen(m.value)} style={[styles.moyen, moyen === m.value && styles.moyenActif]}>
                    <Image source={m.logo} style={styles.moyenLogo} contentFit="contain" />
                    <Text style={styles.moyenText}>{m.label}</Text>
                  </Pressable>
                ))}
                <View style={[styles.moyen, { opacity: 0.4 }]}>
                  <Icon name="credit-card" size={24} />
                  <Text style={styles.moyenText}><Tr>{"Carte bancaire · bientôt"}</Tr></Text>
                </View>
              </View>
            </Section>
          ) : null}

          <View style={styles.recap}>
            <Ligne label={libelleHebergement} valeur={fcfa(hebergement)} />
            <Ligne label="Frais de service OTELIX" valeur={fcfa(fraisService)} />
            {reduction > 0 ? <Ligne label={`Points Bonus (${nombre(points)} pts)`} valeur={`− ${fcfa(reduction)}`} /> : null}
            <View style={styles.sep} />
            <Ligne label="Total" valeur={fcfa(totalNet)} fort />
          </View>

          <Pressable onPress={() => setCgu((v) => !v)} style={styles.cgu}>
            <View style={[styles.check, cgu && styles.checkOn]}>{cgu ? <Icon name="check" size={16} /> : null}</View>
            <Text style={[styles.muted, { flex: 1 }]}>
              <Tr>J’accepte les</Tr>{" "}
              <Text style={styles.lien} onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/contrat-client`)}>
                <Tr>{"conditions générales"}</Tr></Text>
              .
            </Text>
          </Pressable>

          {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}

          <Button label={totalNet > 0 ? `Confirmer et payer · ${fcfa(totalNet)}` : "Confirmer la réservation"} onPress={confirmer} loading={envoi} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Puce({ label, actif, onPress }: { label: string; actif: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, actif && styles.chipActif]} accessibilityState={{ selected: actif }}>
      <Text style={[styles.chipText, actif && { color: colors.white }]}><Tr>{label}</Tr></Text>
    </Pressable>
  );
}

function ResultatPaiement({ resultat, hotelNom }: { resultat: Resultat; hotelNom: string }) {
  const contenu = {
    paye: { icon: "check-circle" as const, color: colors.success, titre: "Réservation confirmée", texte: `Votre paiement est validé. Un email de confirmation pour ${hotelNom} vous a été envoyé.` },
    annule: { icon: "error-outline" as const, color: colors.otelixRed, titre: "Paiement non abouti", texte: "Votre réservation est enregistrée mais le paiement n'a pas été validé. Vous pouvez réessayer depuis l'email de confirmation." },
    en_attente: { icon: "event" as const, color: colors.amber, titre: "Réservation enregistrée", texte: "Si vous avez finalisé le paiement, sa confirmation vous parviendra par email dans quelques instants." },
  }[resultat];
  return (
    <View style={styles.resultat}>
      <Icon name={contenu.icon} size={72} color={contenu.color} />
      <Text style={styles.resultatTitre}>{contenu.titre}</Text>
      <Text style={styles.resultatTexte}>{contenu.texte}</Text>
      <Button label="Mon carnet de voyage" onPress={() => router.replace("/carnet")} style={{ alignSelf: "stretch" }} />
      <Button label="Retour à l'accueil" variant="ghost" onPress={() => router.replace("/")} />
    </View>
  );
}

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.sectionTitre}><Tr>{titre}</Tr></Text>
      {children}
    </View>
  );
}

function Stepper({ label, valeur, onMoins, onPlus }: { label: string; valeur: string; onMoins: () => void; onPlus: () => void }) {
  const { T } = useT();
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}><Tr>{label}</Tr></Text>
      <Pressable onPress={onMoins} style={styles.stepBtn} accessibilityLabel={`${label} : ${T("moins")}`} hitSlop={6}>
        <Text style={styles.stepBtnText}>−</Text>
      </Pressable>
      <Text style={styles.stepperValeur}>{valeur}</Text>
      <Pressable onPress={onPlus} style={styles.stepBtn} accessibilityLabel={`${label} : ${T("plus")}`} hitSlop={6}>
        <Text style={styles.stepBtnText}>+</Text>
      </Pressable>
    </View>
  );
}

function Champ({
  label,
  value,
  onChange,
  style,
  keyboardType,
  autoComplete,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  style?: object;
  keyboardType?: KeyboardTypeOptions;
  autoComplete?: "email" | "tel" | "given-name" | "family-name";
  multiline?: boolean;
}) {
  return (
    <View style={[{ gap: 6 }, style]}>
      <Text style={styles.label}><Tr>{label}</Tr></Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType}
        autoComplete={autoComplete}
        autoCapitalize={keyboardType === "email-address" ? "none" : "words"}
        multiline={multiline}
        style={[styles.input, multiline && { minHeight: 80, textAlignVertical: "top", paddingTop: 12 }]}
        placeholderTextColor={colors.white50}
      />
    </View>
  );
}

function Ligne({ label, valeur, fort }: { label: string; valeur: string; fort?: boolean }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
      <Text style={fort ? styles.totalLabel : styles.muted}><Tr>{label}</Tr></Text>
      <Text style={fort ? styles.total : styles.valeur}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hotel: { flexDirection: "row", gap: 12, alignItems: "center" },
  hotelImg: { width: 64, height: 64, borderRadius: 12 },
  hotelNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  muted: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 18 },
  sectionTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  room: { width: 168, padding: 8, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.white08, gap: 3 },
  roomActif: { borderColor: colors.otelixRed },
  roomImg: { height: 96, borderRadius: 10, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  roomType: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14, textTransform: "capitalize" },
  roomPrix: { color: colors.hospitalityGold, fontFamily: fonts.interBold, fontSize: 13 },
  roomPrixSec: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  roomCoche: { position: "absolute", top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center" },
  points: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, backgroundColor: "rgba(201,148,58,0.10)", borderWidth: 1, borderColor: "rgba(201,148,58,0.35)" },
  pointsTitre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  stepperLabel: { flex: 1, color: colors.white70, fontFamily: fonts.interMedium, fontSize: 14 },
  stepperValeur: { minWidth: 110, textAlign: "center", color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  stepBtnText: { color: colors.white, fontSize: 20, lineHeight: 22 },
  label: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.white15, justifyContent: "center" },
  chipActif: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  chipText: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  dispo: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 20 },
  input: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.white10,
    color: colors.white,
    fontFamily: fonts.inter,
    fontSize: 15,
  },
  moyens: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  moyen: { width: "48%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.white08 },
  moyenActif: { borderColor: colors.otelixRed },
  moyenLogo: { width: 28, height: 28, borderRadius: 6 },
  moyenText: { flex: 1, color: colors.white, fontFamily: fonts.interMedium, fontSize: 13 },
  recap: { padding: 16, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08, gap: 10 },
  sep: { height: 1, backgroundColor: colors.white10 },
  valeur: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 13 },
  totalLabel: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  total: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 18 },
  cgu: { flexDirection: "row", alignItems: "center", gap: 10 },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: colors.white50, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  lien: { color: colors.white, textDecorationLine: "underline" },
  erreur: { color: "#fca5a5", fontFamily: fonts.interMedium, fontSize: 13, textAlign: "center" },
  resultat: { flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center", padding: 28, gap: 14 },
  resultatTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24, textAlign: "center" },
  resultatTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 15, lineHeight: 22, textAlign: "center", marginBottom: 12 },
});
