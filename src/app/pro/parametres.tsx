import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import {
  useEnregistrerVersement,
  useParametresVersement,
  type CoordonneesVersement,
  type ModeVersement,
} from "@/hooks/pro-etablissement";
import { prixClientReservation } from "@/lib/pricing";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const VIDE: CoordonneesVersement = {
  operateur_paiement: null, telephone_versement: null, telephone_contact: null,
  rib_nom_prenom: null, rib_banque_nom: null, rib_banque_adresse: null,
  rib_numero_compte: null, rib_code_agence: null, rib_rib: null,
  rib_iban: null, rib_swift_bic: null, rib_pays_beneficiaire: null, rib_adresse_beneficiaire: null,
};

// Mêmes opérateurs que la page web (OPERATEURS de web/app/admin/parametres).
const OPERATEURS = [
  { value: "wave", label: "Wave" },
  { value: "orange", label: "Orange Money" },
  { value: "mtn", label: "MTN Mobile Money" },
  { value: "moov", label: "Moov Money" },
];

type ChampRib = Exclude<keyof CoordonneesVersement, "operateur_paiement" | "telephone_versement" | "telephone_contact">;

const CHAMPS_CIV: [ChampRib, string][] = [
  ["rib_nom_prenom", "Nom et prénom du bénéficiaire"],
  ["rib_banque_nom", "Nom de la banque"],
  ["rib_numero_compte", "Numéro de compte"],
  ["rib_code_agence", "Code banque / agence"],
  ["rib_rib", "RIB officiel"],
];
const CHAMPS_INTERNATIONAL: [ChampRib, string][] = [
  ["rib_numero_compte", "Numéro de compte du bénéficiaire"],
  ["rib_banque_nom", "Nom de la banque"],
  ["rib_banque_adresse", "Adresse de la banque"],
  ["rib_iban", "IBAN"],
  ["rib_swift_bic", "SWIFT / BIC de la banque"],
  ["rib_pays_beneficiaire", "Pays du bénéficiaire"],
  ["rib_adresse_beneficiaire", "Adresse du bénéficiaire"],
];

// Ambre des avertissements (#F59E0B, comme STATUTS_CHAMBRE « À nettoyer »).
const AMBRE = "#F59E0B";

const fcfa = (n: number) => `${n.toLocaleString("fr-FR")} FCFA`;

/**
 * Paramètres (web/app/admin/parametres) : moyen par lequel l'hôtel reçoit sa
 * part après chaque réservation, et barème de commission qui en découle.
 * Seule la direction voit et modifie les coordonnées (vérifié par le serveur).
 */
export default function ParametresHotelScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const params = useParametresVersement();
  const enregistrer = useEnregistrerVersement();

  const [mode, setMode] = useState<ModeVersement>("mobile_money");
  const [c, setC] = useState<CoordonneesVersement>(VIDE);
  const [accepteFrais, setAccepteFrais] = useState(false);
  const [retour, setRetour] = useState<{ ok: boolean; texte: string } | null>(null);

  // Formulaire réinitialisé à chaque nouvelle réponse du serveur (pendant le
  // rendu, pas dans un effet : même modèle que les autres écrans pro).
  const donnees = params.data;
  const [source, setSource] = useState<typeof donnees>(undefined);
  if (donnees && donnees !== source) {
    setSource(donnees);
    setMode(donnees.mode_versement);
    setAccepteFrais(donnees.mode_versement !== "mobile_money");
    setC({ ...VIDE, ...(donnees.coordonnees ?? {}) });
  }

  const upd = (p: Partial<CoordonneesVersement>) => { setC((prev) => ({ ...prev, ...p })); setRetour(null); };
  const virement = mode !== "mobile_money";
  const peutModifier = Boolean(donnees?.peut_modifier);
  const bareme = donnees?.bareme;

  const valider = () => {
    setRetour(null);
    enregistrer.mutate(
      { mode_versement: mode, ...c, accepte_frais_virement: accepteFrais },
      {
        onSuccess: () => setRetour({ ok: true, texte: "Moyen de paiement enregistré. Il s'applique à vos prochaines réservations." }),
        onError: (e) => setRetour({ ok: false, texte: e instanceof Error ? e.message : "Erreur lors de l'enregistrement." }),
      },
    );
  };

  const exemple = 50000;
  const champsRib = mode === "virement_civ" ? CHAMPS_CIV : CHAMPS_INTERNATIONAL;

  return (
    <EcranHotel
      titre="Paramètres"
      chargement={chargement || (Boolean(hotelId) && params.isLoading)}
      hotelId={hotelId}
      erreur={params.isError || (!params.isLoading && !bareme)}
      onReessayer={() => { params.refetch(); }}
    >
      {bareme ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={stylesPro.detail}>
              <Tr>{"Indiquez comment vous souhaitez recevoir l'argent de vos réservations. OTELIX encaisse le paiement du client puis vous reverse votre part sous 4 jours."}</Tr>
            </Text>

            <View style={stylesPro.carte}>
              <View style={styles.entete}>
                <Icon name="account-balance-wallet" size={22} color={colors.otelixRed} />
                <View style={{ flex: 1 }}>
                  <Text style={stylesPro.titre}><Tr>Moyen de paiement</Tr></Text>
                  <Text style={stylesPro.petit}><Tr>Moyen utilisé pour vous reverser votre part après chaque réservation</Tr></Text>
                </View>
              </View>

              {!peutModifier ? (
                <Text style={styles.info}><Tr>{"Seule la direction de l'établissement peut consulter et modifier ces informations."}</Tr></Text>
              ) : null}

              <View style={{ gap: 8, marginTop: 6 }}>
                <Choice
                  icon="smartphone"
                  label="Mobile Money"
                  detail={`${bareme.mobile_money.pct} % par réservation, frais inclus`}
                  selected={mode === "mobile_money"}
                  disabled={!peutModifier}
                  onPress={() => { setMode("mobile_money"); setAccepteFrais(false); setRetour(null); }}
                />
                <Choice
                  icon="account-balance"
                  label="Virement bancaire (Côte d'Ivoire)"
                  detail={`${bareme.virement.pct} % + ${fcfa(bareme.virement.frais_fixes)} par réservation`}
                  selected={mode === "virement_civ"}
                  disabled={!peutModifier}
                  onPress={() => { setMode("virement_civ"); setRetour(null); }}
                />
                <Choice
                  icon="public"
                  label="Virement bancaire (à l'étranger)"
                  detail={`${bareme.virement.pct} % + ${fcfa(bareme.virement.frais_fixes)} par réservation`}
                  selected={mode === "virement_international"}
                  disabled={!peutModifier}
                  onPress={() => { setMode("virement_international"); setRetour(null); }}
                />
              </View>
            </View>

            {/* Information obligatoire sur les frais du virement bancaire (comme le site). */}
            {virement ? (
              <View style={styles.avertissement}>
                <View style={styles.entete}>
                  <Icon name="info" size={20} color={AMBRE} />
                  <Text style={[stylesPro.titre, { color: AMBRE }]}><Tr>Frais du virement bancaire</Tr></Text>
                </View>
                <Text style={stylesPro.detail}>
                  {Tauto(
                    `Notre partenaire de paiement Jèko facture un montant fixe de ${fcfa(bareme.virement.frais_transaction)} pour chaque transaction et de ${fcfa(bareme.virement.frais_reversement)} pour chaque reversement. Avec le virement bancaire, les frais de service OTELIX ajoutés au prix de chaque réservation sont donc de ${bareme.virement.pct} % + ${fcfa(bareme.virement.frais_fixes)}, au lieu de ${bareme.mobile_money.pct} % (frais inclus) en Mobile Money.`,
                  )}
                </Text>
                <Text style={stylesPro.petit}>
                  {Tauto(
                    `Exemple pour une chambre à ${fcfa(exemple)} : vous recevez ${fcfa(exemple)}, et le client paie ${fcfa(prixClientReservation(exemple, "virement_civ").prixClient)} avec le virement bancaire, contre ${fcfa(prixClientReservation(exemple, "mobile_money").prixClient)} en Mobile Money.`,
                  )}
                </Text>
                <Choice
                  icon={accepteFrais ? "check-box" : "check-box-outline-blank"}
                  label="J'ai compris et j'accepte ces frais pour le virement bancaire."
                  selected={accepteFrais}
                  disabled={!peutModifier}
                  onPress={() => setAccepteFrais((v) => !v)}
                />
              </View>
            ) : null}

            {peutModifier && mode === "mobile_money" ? (
              <View style={stylesPro.carte}>
                <Text style={stylesPro.titre}><Tr>Opérateur Mobile Money</Tr></Text>
                <View style={{ gap: 8 }}>
                  {OPERATEURS.map((o) => (
                    <Choice
                      key={o.value}
                      label={o.label}
                      brut
                      selected={c.operateur_paiement === o.value}
                      onPress={() => upd({ operateur_paiement: o.value })}
                    />
                  ))}
                </View>
                <Text style={[stylesPro.petit, { marginTop: 6 }]}><Tr>Numéro qui recevra vos reversements</Tr></Text>
                <Field
                  label={Tauto("Numéro Mobile Money")}
                  keyboardType="phone-pad"
                  placeholder={c.telephone_contact ?? undefined}
                  value={c.telephone_versement ?? ""}
                  onChangeText={(v) => upd({ telephone_versement: v })}
                />
              </View>
            ) : null}

            {peutModifier && virement ? (
              <View style={[stylesPro.carte, { gap: 10 }]}>
                {champsRib.map(([cle, libelle]) => (
                  <Field
                    key={cle}
                    label={Tauto(libelle)}
                    autoCapitalize={cle === "rib_iban" || cle === "rib_swift_bic" ? "characters" : "words"}
                    value={c[cle] ?? ""}
                    onChangeText={(v) => upd({ [cle]: v } as Partial<CoordonneesVersement>)}
                  />
                ))}
              </View>
            ) : null}

            {peutModifier ? (
              <View style={{ gap: 8 }}>
                <Button
                  label="Enregistrer"
                  onPress={valider}
                  loading={enregistrer.isPending}
                  disabled={virement && !accepteFrais}
                />
                {donnees && mode !== donnees.mode_versement ? (
                  <Text style={[stylesPro.petit, { textAlign: "center" }]}><Tr>Non enregistré</Tr></Text>
                ) : null}
                {retour ? (
                  <Text style={[styles.retour, { color: retour.ok ? colors.success : "#EF4444" }]}>{Tauto(retour.texte)}</Text>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      ) : null}
    </EcranHotel>
  );
}

const styles = StyleSheet.create({
  entete: { flexDirection: "row", alignItems: "center", gap: 10 },
  info: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, backgroundColor: colors.card, borderRadius: 12, padding: 12, marginTop: 6 },
  avertissement: { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: AMBRE, backgroundColor: "rgba(245,158,11,0.08)" },
  retour: { fontFamily: fonts.interMedium, fontSize: 13, textAlign: "center" },
});
