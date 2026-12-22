import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, stylesPro } from "@/components/pro/Commun";
import { OR, VERT } from "@/components/pro/Ia";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { alerte } from "@/lib/alerte";
import { api, ApiError, apiPartagerPdf } from "@/lib/api";
import { urlMedia } from "@/lib/config";
import { dateCourte, fcfa } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Etape = "accueil" | "recherche" | "dossier" | "recap" | "fini";
type Paiement = "carte" | "mobile_money";

type Resa = {
  id: string;
  ref: string;
  token: string;
  dateArrivee: string;
  dateDepart: string;
  montant: number;
  notes: string | null;
  notesEn: string | null;
  chambreNum: string;
  chambreType: string;
  prenom: string;
  nom: string;
  telephone: string | null;
  modeFacturation: string | null;
  dureeHeures: number | null;
  moyenPaiement: string | null;
};

type Dossier = {
  numero: string;
  expiration: string;
  nationalite: string;
  recto: string | null;
  verso: string | null;
  soumisLe: string | null;
  email: string | null;
};

type ReponseLookup = {
  token: string;
  reservation: {
    id: string;
    client_id: string | null;
    date_arrivee: string;
    date_depart: string;
    montant_total: number;
    notes: string | null;
    notes_en: string | null;
    mode_facturation: string | null;
    duree_heures: number | null;
    moyen_paiement: string | null;
    chambres: { numero: string | null; type: string | null } | null;
    clients: { nom: string | null; prenom: string | null; telephone: string | null } | null;
  };
};

const DOSSIER_VIDE: Dossier = { numero: "", expiration: "", nationalite: "", recto: null, verso: null, soumisLe: null, email: null };

/** Carte (« carte ») ou mobile money (orange_money, mtn_momo, wave, moov_money). */
const categoriePaiement = (m: string | null): Paiement | null => (!m ? null : m === "carte" ? "carte" : "mobile_money");

/**
 * Borne d'enregistrement (web/app/borne/check-in) : recherche de la réservation
 * par son code, contrôle du dossier transmis en ligne par le client,
 * récapitulatif, mode de paiement puis check-in enregistré par
 * /api/borne/finaliser-checkin ; facture partagée en PDF.
 */
export default function BorneScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto, lang } = useT();
  const { chargement, hotelId } = useHotelPro();
  const hotel = useQuery({
    queryKey: ["pro", "borne", "hotel", hotelId],
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const { data } = await supabase.from("hotels").select("nom,logo_url").eq("id", hotelId!).maybeSingle();
      return (data ?? null) as { nom: string | null; logo_url: string | null } | null;
    },
  });

  const [etape, setEtape] = useState<Etape>("accueil");
  const [code, setCode] = useState("");
  const [recherche, setRecherche] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [resa, setResa] = useState<Resa | null>(null);
  const [dossier, setDossier] = useState<Dossier>(DOSSIER_VIDE);
  const [paiement, setPaiement] = useState<Paiement | null>(null);
  const [finalisation, setFinalisation] = useState(false);
  const [facture, setFacture] = useState(false);

  const recommencer = () => {
    setEtape("accueil");
    setCode("");
    setErreur(null);
    setResa(null);
    setDossier(DOSSIER_VIDE);
    setPaiement(null);
  };

  const chercher = async () => {
    const c = code.trim().toUpperCase().replace(/^#/, "");
    if (c.length < 6 || !hotelId) return;
    setRecherche(true);
    setErreur(null);
    try {
      const r = await api<ReponseLookup>(`/api/borne-lookup?code=${encodeURIComponent(c)}&hotel=${encodeURIComponent(hotelId)}`);
      const m = r.reservation;
      setResa({
        id: m.id,
        ref: m.id.slice(0, 8).toUpperCase(),
        token: r.token,
        dateArrivee: m.date_arrivee,
        dateDepart: m.date_depart,
        montant: m.montant_total ?? 0,
        notes: m.notes,
        notesEn: m.notes_en,
        chambreNum: m.chambres?.numero ?? "—",
        chambreType: (m.chambres?.type ?? "—").replace(/_/g, " "),
        prenom: m.clients?.prenom ?? "",
        nom: m.clients?.nom ?? "",
        telephone: m.clients?.telephone ?? null,
        modeFacturation: m.mode_facturation,
        dureeHeures: m.duree_heures,
        moyenPaiement: m.moyen_paiement,
      });
      // Mode de paiement déjà choisi par le client à la réservation.
      setPaiement(categoriePaiement(m.moyen_paiement));
      // Dossier pré-rempli en ligne par le client (préférences de sa fiche).
      if (m.client_id) {
        const { data } = await supabase.from("clients").select("preferences,email").eq("id", m.client_id).maybeSingle();
        const p = ((data?.preferences ?? {}) as Record<string, string | undefined>);
        setDossier({
          numero: p.cni_numero ?? "",
          expiration: p.cni_expiration ?? "",
          nationalite: p.cni_nationalite ?? "",
          recto: p.cni_photo_recto ?? null,
          verso: p.cni_photo_verso ?? null,
          soumisLe: p.client_form_filled_at ?? null,
          email: (data?.email as string | null) ?? null,
        });
      }
      setEtape("dossier");
    } catch (e) {
      setErreur(
        e instanceof ApiError && e.status === 404
          ? Tauto("Aucune réservation trouvée pour cette référence. Vérifiez le code ou présentez-vous à la réception.")
          : e instanceof Error
            ? e.message
            : String(e),
      );
    } finally {
      setRecherche(false);
    }
  };

  const finaliser = async () => {
    if (!resa || !hotelId || !paiement) return;
    setFinalisation(true);
    try {
      await api("/api/borne/finaliser-checkin", {
        method: "POST",
        body: {
          reservationId: resa.id,
          hotelId,
          token: resa.token,
          paiementMode: paiement,
          cniNumero: dossier.numero,
          cniExpiration: dossier.expiration,
          cniNationalite: dossier.nationalite,
          cniPhotoRecto: dossier.recto,
          cniPhotoVerso: dossier.verso,
        },
      });
      setEtape("fini");
    } catch (e) {
      alerte(Tauto("Check-in"), e instanceof Error ? e.message : Tauto("Erreur lors de l'enregistrement du check-in."));
    } finally {
      setFinalisation(false);
    }
  };

  const telechargerFacture = async () => {
    if (!resa) return;
    setFacture(true);
    try {
      await apiPartagerPdf("/api/admin/reservations/recu", { id: resa.id }, `facture-${resa.ref}`);
    } catch (e) {
      alerte(Tauto("Facture"), e instanceof Error ? e.message : String(e));
    } finally {
      setFacture(false);
    }
  };

  const duree = (r: Resa) => {
    if (r.modeFacturation === "heure") return `${r.dureeHeures ?? 0} h`;
    const n = Math.max(0, Math.round((Date.parse(r.dateDepart) - Date.parse(r.dateArrivee)) / 86_400_000));
    return `${n} ${Tauto(n > 1 ? "nuits" : "nuit")}`;
  };
  const nomClient = resa ? `${resa.prenom} ${resa.nom.toUpperCase()}`.trim() : "";
  const notes = resa ? (lang === "en" && resa.notesEn ? resa.notesEn : resa.notes) : null;

  return (
    <EcranHotel
      titre="Borne check-in"
      chargement={chargement}
      hotelId={hotelId}
      erreur={false}
      onReessayer={() => {}}
      droite={etape !== "accueil" && etape !== "fini" ? <Button label="Recommencer" variant="ghost" onPress={recommencer} /> : undefined}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={[styles.contenu, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
          <View style={styles.entete}>
            {urlMedia(hotel.data?.logo_url) ? <Image source={{ uri: urlMedia(hotel.data?.logo_url)! }} style={styles.logo} contentFit="contain" /> : null}
            <Text style={styles.hotel}>{hotel.data?.nom ?? "OTELIX"}</Text>
          </View>

          {etape === "accueil" ? (
            <View style={styles.centre}>
              <Rond icone="hotel" />
              <Text style={styles.titre}><Tr>Bienvenue</Tr></Text>
              <Text style={styles.sous}><Tr>Enregistrement rapide · Sécurisé · Sans attente</Tr></Text>
              <Button label="J'ai une réservation" icon="pin" onPress={() => setEtape("recherche")} style={{ alignSelf: "stretch" }} />
              <Text style={styles.sous}><Tr>Saisir le code reçu par email</Tr></Text>
            </View>
          ) : null}

          {etape === "recherche" ? (
            <View style={{ gap: 14 }}>
              <View style={styles.centre}>
                <Rond icone="search" />
                <Text style={styles.titre}><Tr>Votre référence</Tr></Text>
                <Text style={styles.sous}><Tr>Saisissez le code reçu dans l&apos;email de confirmation</Tr></Text>
              </View>
              <Field
                label="Code de réservation"
                value={code}
                onChangeText={(t) => {
                  setCode(t.toUpperCase());
                  setErreur(null);
                }}
                placeholder="Ex : A3F2B1C0"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={9}
                onSubmitEditing={chercher}
                style={styles.champCode}
              />
              {erreur ? (
                <View style={styles.alerte}>
                  <Icon name="error-outline" size={18} color={colors.otelixRed} />
                  <Text style={[styles.texte, { flex: 1 }]}>{erreur}</Text>
                </View>
              ) : null}
              <Button label="Trouver ma réservation" icon="arrow-forward" loading={recherche} disabled={code.trim().replace(/^#/, "").length < 6} onPress={chercher} />
            </View>
          ) : null}

          {etape === "dossier" && resa ? (
            <View style={{ gap: 14 }}>
              <Text style={styles.titre}><Tr>Vérification du dossier</Tr></Text>
              <Bloc icone="badge" titre="Pièce d'identité">
                <Ligne libelle="Titulaire" valeur={nomClient || "—"} />
                {dossier.soumisLe ? (
                  <>
                    <View style={styles.ok}>
                      <Icon name="verified" size={16} color={VERT} />
                      <Text style={[styles.texte, { color: VERT }]}>
                        {Tauto("Dossier soumis le")} {dateCourte(dossier.soumisLe)}
                      </Text>
                    </View>
                    <Ligne libelle="Numéro de pièce" valeur={dossier.numero || "—"} />
                    <Ligne libelle="Date d'expiration" valeur={dossier.expiration ? dateCourte(dossier.expiration) : "—"} />
                    <Ligne libelle="Nationalité" valeur={dossier.nationalite || "—"} />
                    <View style={styles.photos}>
                      {[{ uri: dossier.recto, libelle: "Recto" }, { uri: dossier.verso, libelle: "Verso" }].map((p) =>
                        urlMedia(p.uri) ? (
                          <View key={p.libelle} style={{ flex: 1, gap: 4 }}>
                            <Image source={{ uri: urlMedia(p.uri)! }} style={styles.photo} contentFit="cover" />
                            <Text style={[stylesPro.petit, { textAlign: "center" }]}><Tr>{p.libelle}</Tr></Text>
                          </View>
                        ) : null,
                      )}
                    </View>
                  </>
                ) : (
                  <View style={styles.alerte}>
                    <Icon name="info-outline" size={18} color={OR} />
                    <Text style={[styles.texte, { flex: 1 }]}>
                      <Tr>Dossier non encore complété — demandez au client de le remplir via le lien reçu par email/SMS avant son check-in.</Tr>
                    </Text>
                  </View>
                )}
              </Bloc>
              <Bloc icone="person" titre="Informations client">
                <Ligne libelle="Téléphone" valeur={resa.telephone ?? "—"} />
                <Ligne libelle="Email" valeur={dossier.email ?? "—"} />
              </Bloc>
              <Bloc icone="calendar-month" titre={`${Tauto("Réservation")} #${resa.ref}`} brut>
                <Ligne libelle="Chambre" valeur={`${resa.chambreType} · N°${resa.chambreNum}`} />
                <Ligne libelle={resa.modeFacturation === "heure" ? "Durée" : "Nuits"} valeur={duree(resa)} />
                <Ligne libelle="Arrivée" valeur={dateCourte(resa.dateArrivee)} />
                <Ligne libelle="Départ" valeur={dateCourte(resa.dateDepart)} />
                <Ligne libelle="Montant total" valeur={fcfa(resa.montant)} />
                {notes ? <Ligne libelle="Demandes spéciales" valeur={notes} /> : null}
              </Bloc>
              <Button label="Tout est correct" icon="check-circle" onPress={() => setEtape("recap")} />
            </View>
          ) : null}

          {etape === "recap" && resa ? (
            <View style={{ gap: 14 }}>
              <View style={styles.centre}>
                <Rond icone="key" />
                <Text style={styles.titre}><Tr>Récapitulatif final</Tr></Text>
                <Text style={styles.sous}><Tr>Vérifiez vos informations avant de finaliser</Tr></Text>
              </View>
              <Bloc icone="receipt-long" titre="Séjour">
                <Ligne libelle="Client" valeur={nomClient || "—"} />
                <Ligne libelle="Chambre" valeur={`${resa.chambreType} · N°${resa.chambreNum}`} />
                <Ligne libelle="Arrivée" valeur={dateCourte(resa.dateArrivee)} />
                <Ligne libelle="Départ" valeur={dateCourte(resa.dateDepart)} />
                <Ligne libelle="Total séjour" valeur={fcfa(resa.montant)} />
              </Bloc>
              <Text style={stylesPro.section}><Tr>Mode de paiement</Tr></Text>
              <Choice label="Carte bancaire" icon="credit-card" selected={paiement === "carte"} onPress={() => setPaiement("carte")} />
              <Choice label="Mobile Money" icon="smartphone" selected={paiement === "mobile_money"} onPress={() => setPaiement("mobile_money")} />
              <Button label="Finaliser le check-in" icon="how-to-reg" loading={finalisation} disabled={!paiement} onPress={finaliser} />
            </View>
          ) : null}

          {etape === "fini" && resa ? (
            <View style={styles.centre}>
              <Rond icone="check-circle" couleur={VERT} />
              <Text style={styles.titre}><Tr>Check-in réussi !</Tr></Text>
              <Text style={styles.sous}>
                {Tauto("Bienvenue")}, {resa.prenom} {resa.nom}
              </Text>
              <Text style={styles.texte}>
                {resa.chambreType} · N°{resa.chambreNum} · #{resa.ref}
              </Text>
              <Button label="Télécharger la facture" icon="receipt-long" variant="secondary" loading={facture} onPress={telechargerFacture} style={{ alignSelf: "stretch" }} />
              <Button label="Terminer" onPress={recommencer} style={{ alignSelf: "stretch" }} />
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </EcranHotel>
  );
}

function Rond({ icone, couleur = OR }: { icone: IconName; couleur?: string }) {
  return (
    <View style={[styles.rond, { borderColor: `${couleur}40`, backgroundColor: `${couleur}1A` }]}>
      <Icon name={icone} size={34} color={couleur} />
    </View>
  );
}

function Bloc({ icone, titre, brut = false, children }: { icone: IconName; titre: string; brut?: boolean; children: React.ReactNode }) {
  return (
    <View style={[stylesPro.carte, { gap: 10 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name={icone} size={18} color={OR} />
        <Text style={stylesPro.titre}>{brut ? titre : <Tr>{titre}</Tr>}</Text>
      </View>
      {children}
    </View>
  );
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <View style={styles.ligne}>
      <Text style={stylesPro.petit}><Tr>{libelle}</Tr></Text>
      <Text style={styles.valeur}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  contenu: { padding: 16, gap: 18 },
  entete: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.white08 },
  hotel: { color: colors.otelixRed, fontFamily: fonts.syneBold, fontSize: 18 },
  centre: { alignItems: "center", gap: 12, paddingVertical: 8 },
  rond: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24, textAlign: "center" },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 14, textAlign: "center", lineHeight: 20 },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  champCode: { fontFamily: fonts.syneBold, fontSize: 22, letterSpacing: 4, textAlign: "center" },
  alerte: { flexDirection: "row", gap: 8, alignItems: "flex-start", padding: 12, borderRadius: 12, backgroundColor: colors.white08 },
  ok: { flexDirection: "row", gap: 6, alignItems: "center" },
  ligne: { gap: 2 },
  valeur: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 14 },
  photos: { flexDirection: "row", gap: 10 },
  photo: { width: "100%", aspectRatio: 1.6, borderRadius: 10, backgroundColor: colors.white08 },
});
