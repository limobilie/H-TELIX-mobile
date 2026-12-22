import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { PAYS_INDICATIFS } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { OPERATEURS } from "@/hooks/commercial";
import { annulerDemandePinSA, creerCommercialSA, reinitialiserPinSA, type DemandePinSA } from "@/hooks/superadmin";
import { ApiError } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Éléments partagés par les écrans « équipe commerciale » du superadmin et
 * du responsable commercial (mêmes routes /api/superadmin/commerciaux/*,
 * garde requireCommercialOversight).
 */

/** Saisie d'un nouveau PIN à 4 chiffres (ResetPinForm du web). */
export function SaisiePin({ commercialId, demandeId, onFini, onAnnuler }: {
  commercialId: string | null;
  demandeId?: string;
  onFini: () => void;
  onAnnuler: () => void;
}) {
  const { T } = useT();
  const [pin, setPin] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const confirmer = async () => {
    if (!commercialId) return setErreur(T("Commercial introuvable pour ce numéro."));
    if (pin.length !== 4) return setErreur(T("4 chiffres requis."));
    setOccupe(true);
    setErreur(null);
    try {
      await reinitialiserPinSA(commercialId, pin, demandeId);
      onFini();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec de la réinitialisation."));
    } finally {
      setOccupe(false);
    }
  };

  return (
    <View style={{ gap: 6 }}>
      <View style={s.rang}>
        <TextInput
          value={pin}
          onChangeText={(v) => setPin(v.replace(/\D/g, "").slice(0, 4))}
          keyboardType="number-pad"
          maxLength={4}
          secureTextEntry
          placeholder={T("Nouveau PIN (4 chiffres)")}
          placeholderTextColor={colors.white50}
          style={s.champPin}
        />
        <BoutonEquipe libelle={occupe ? "…" : "Confirmer"} plein onPress={confirmer} desactive={occupe} />
        <BoutonEquipe libelle="Annuler" onPress={onAnnuler} />
      </View>
      {erreur ? <Text style={s.erreur}>{erreur}</Text> : null}
    </View>
  );
}

/** Une demande de réinitialisation de PIN : réinitialiser ou annuler. */
export function DemandePin({ d }: { d: DemandePinSA }) {
  const { T } = useT();
  const qc = useQueryClient();
  const [ouvert, setOuvert] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const recharger = () => qc.invalidateQueries({ queryKey: ["superadmin", "commerciaux"] });
  const annuler = async () => {
    setOccupe(true);
    try {
      await annulerDemandePinSA(d.id);
      recharger();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec."));
    } finally {
      setOccupe(false);
    }
  };

  return (
    <View style={s.demande}>
      <Text style={s.nom}>{d.telephone}</Text>
      {d.message ? <Text style={s.detail}>{d.message}</Text> : null}
      {!d.commercial_id ? (
        <Text style={s.erreur}><Tr>{"Aucun compte commercial trouvé pour ce numéro — vérifiez manuellement."}</Tr></Text>
      ) : null}
      {ouvert ? (
        <SaisiePin commercialId={d.commercial_id} demandeId={d.id} onFini={() => { setOuvert(false); recharger(); }} onAnnuler={() => setOuvert(false)} />
      ) : (
        <View style={s.rang}>
          <BoutonEquipe libelle="Réinitialiser" icone="lock-reset" plein onPress={() => setOuvert(true)} />
          <BoutonEquipe libelle={occupe ? "…" : "Annuler la demande"} icone="close" onPress={annuler} desactive={occupe} />
        </View>
      )}
      {erreur ? <Text style={s.erreur}>{erreur}</Text> : null}
    </View>
  );
}

export function BoutonEquipe({ libelle, icone, plein, onPress, desactive }: { libelle: string; icone?: IconName; plein?: boolean; onPress: () => void; desactive?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={desactive} style={[s.bouton, plein && s.boutonPlein, desactive && { opacity: 0.5 }]}>
      {icone ? <Icon name={icone} size={15} color={plein ? colors.white : colors.white70} /> : null}
      <Text style={[s.boutonTexte, plein && { color: colors.white }]}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

/**
 * Recrutement d'un commercial (CreateCommercialForm du web) :
 * POST /api/superadmin/commerciaux, mêmes validations.
 */
export function FeuilleRecrutement({ onClose, onCree }: { onClose: () => void; onCree: () => void }) {
  const { T } = useT();
  const [f, setF] = useState({
    nom: "", prenom: "", email: "", telephone: "", pays: PAYS_INDICATIFS[0].pays,
    ville: "", commune: "", operateurPaiement: "", codeParrain: "", pin: "",
  });
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [listePays, setListePays] = useState(false);
  const maj = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const indicatif = PAYS_INDICATIFS.find((p) => p.pays === f.pays)?.indicatif ?? "";

  const envoyer = async () => {
    setErreur(null);
    if (!f.prenom.trim() || !f.nom.trim()) return setErreur(T("Prénom et nom requis."));
    if (!f.telephone.trim()) return setErreur(T("Numéro de téléphone requis."));
    if (!f.ville.trim() || !f.commune.trim()) return setErreur(T("Ville et commune requises."));
    if (!f.email.trim()) return setErreur(T("Adresse email requise."));
    if (!f.operateurPaiement) return setErreur(T("Choisissez l'opérateur mobile money."));
    if (f.pin.length !== 4) return setErreur(T("Le code PIN doit contenir exactement 4 chiffres."));
    setOccupe(true);
    try {
      const r = await creerCommercialSA({
        nom: f.nom,
        prenom: f.prenom,
        telephone: `${indicatif} ${f.telephone}`,
        email: f.email,
        pays: f.pays,
        ville: f.ville,
        commune: f.commune,
        operateurPaiement: f.operateurPaiement,
        codeParrain: f.codeParrain.trim() || undefined,
        pin: f.pin,
      });
      setCode(r?.code ?? "");
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec de la création du compte commercial."));
    } finally {
      setOccupe(false);
    }
  };

  if (code !== null) {
    return (
      <Sheet visible onClose={onCree} title="Commercial recruté" icon="check-circle">
        <Text style={s.detail}><Tr>{"Communiquez son code et le PIN choisi au commercial pour qu'il puisse se connecter."}</Tr></Text>
        <View style={s.code}><Text style={s.codeTexte} selectable>{code || "—"}</Text></View>
        <Button label="Fermer" onPress={onCree} />
      </Sheet>
    );
  }

  return (
    <Sheet visible onClose={onClose} title="Recruter un commercial" icon="person-add">
      <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Prénom" value={f.prenom} onChangeText={maj("prenom")} placeholder="Aminata" /></View>
          <View style={{ flex: 1 }}><Field label="Nom" value={f.nom} onChangeText={maj("nom")} placeholder="Koné" /></View>
        </View>
        <Text style={s.etiquette}><Tr>{"Pays"}</Tr></Text>
        <Pressable onPress={() => setListePays((v) => !v)} style={s.selecteur}>
          <Text style={s.selecteurTexte}>{f.pays} ({indicatif})</Text>
          <Icon name={listePays ? "expand-less" : "expand-more"} size={20} color={colors.white70} />
        </Pressable>
        {listePays ? (
          <ScrollView style={s.liste} nestedScrollEnabled>
            {PAYS_INDICATIFS.map((p) => (
              <Pressable key={p.pays} onPress={() => { setF((x) => ({ ...x, pays: p.pays })); setListePays(false); }} style={s.option}>
                <Text style={[s.detail, f.pays === p.pays && { color: colors.white }]}>{p.pays} ({p.indicatif})</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <Field label={`${T("Téléphone")} (${indicatif})`} value={f.telephone} onChangeText={maj("telephone")} keyboardType="phone-pad" placeholder="07 00 00 00 00" />
        <Field label="Adresse email" value={f.email} onChangeText={maj("email")} keyboardType="email-address" autoCapitalize="none" placeholder="commercial@exemple.com" />
        <Text style={s.petit}><Tr>{"Utilisée uniquement pour réinitialiser son PIN en cas d'oubli."}</Tr></Text>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Ville" value={f.ville} onChangeText={maj("ville")} placeholder="Abidjan" /></View>
          <View style={{ flex: 1 }}><Field label="Commune" value={f.commune} onChangeText={maj("commune")} placeholder="Cocody" /></View>
        </View>
        <Text style={s.etiquette}><Tr>{"Opérateur mobile money"}</Tr></Text>
        <View style={s.choix}>
          {OPERATEURS.map((o) => (
            <Pressable key={o.value} onPress={() => setF((x) => ({ ...x, operateurPaiement: o.value }))} style={[s.puce, f.operateurPaiement === o.value && s.puceActive]}>
              <Text style={[s.puceTexte, f.operateurPaiement === o.value && { color: colors.white }]}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="Code parrain (optionnel)" value={f.codeParrain} onChangeText={(t) => setF((x) => ({ ...x, codeParrain: t.toUpperCase() }))} autoCapitalize="characters" placeholder="OTP-01" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="PIN initial (4 chiffres)" value={f.pin} onChangeText={(t) => setF((x) => ({ ...x, pin: t.replace(/\D/g, "").slice(0, 4) }))} keyboardType="number-pad" maxLength={4} secure />
          </View>
        </View>
        {erreur ? <Text style={s.erreur}>{erreur}</Text> : null}
        <Text style={s.detail}><Tr>{"Le compte est créé immédiatement avec le PIN choisi — communiquez-le manuellement au commercial."}</Tr></Text>
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button label="Annuler" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Recruter" icon="person-add" onPress={envoyer} loading={occupe} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  rang: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  demande: { gap: 8, padding: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, lineHeight: 18 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  erreur: { color: "#f87171", fontFamily: fonts.inter, fontSize: 12 },
  bouton: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.white15 },
  boutonPlein: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  boutonTexte: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 12 },
  champPin: { minWidth: 150, height: 40, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white15, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 15, letterSpacing: 4 },
  etiquette: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  choix: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  puce: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.white15, backgroundColor: colors.surface },
  puceActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  puceTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  selecteur: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  selecteurTexte: { color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
  liste: { maxHeight: 180, borderRadius: 14, borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.surface },
  option: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white10 },
  code: { alignItems: "center", paddingVertical: 16, borderRadius: 14, backgroundColor: "rgba(229,0,10,0.1)", borderWidth: 1, borderColor: "rgba(229,0,10,0.3)" },
  codeTexte: { color: colors.otelixRed, fontFamily: fonts.syneBold, fontSize: 22, letterSpacing: 3 },
});
