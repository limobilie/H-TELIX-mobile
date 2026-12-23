import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import {
  envoyerVoteMiss,
  normaliserReference,
  numeroLisible,
  operateursOuverts,
  referenceValide,
  urlPhotoMiss,
  useVoteMissWe,
  type CandidateMiss,
  type Formule,
  type ReglagesVote,
} from "@/lib/missWeVote";
import { nombre } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const LOGO = require("../../assets/images/misswe-logo.jpg");
const OR = "#d4af37";
const OR_CLAIR = "#fcf6ba";
const VERT = "#004225";
const xof = (n: number) => `${nombre(n)} F`;
type Etape = "montant" | "paiement" | "merci";

/**
 * Vote Miss Wê intégré à OTELIX (ouvert depuis le logo Miss Wê du profil) :
 * même parcours que misswe.ci — montant, transfert Mobile Money au numéro du
 * comité, référence du SMS, vote « en attente » compté après vérification.
 */
export default function MissVoteScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const q = useVoteMissWe();
  const [choisie, setChoisie] = useState<CandidateMiss | null>(null);
  const d = q.data;
  const ouvert = Boolean(d && operateursOuverts(d.reglages.numeros).length && d.formules.length);

  return (
    <View style={styles.root}>
      <ScreenHeader title="Votez pour une Miss" />
      {q.isLoading ? (
        <Loading />
      ) : q.isError || !d ? (
        <Message icon="cloud-off" title="Chargement impossible" text={q.error instanceof Error ? q.error.message : "Vérifiez votre connexion."} actionLabel="Réessayer" onAction={() => { q.refetch(); }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={OR} />}
        >
          <View style={styles.entete}>
            <Image source={LOGO} style={styles.logo} contentFit="cover" />
            <Text style={styles.titre}><Tr>{"Votez pour votre Miss"}</Tr></Text>
            <Text style={styles.sous}>
              <Tr>{"Soutenez votre candidate préférée par Mobile Money. Vos voix comptent dès que le comité Miss Wê a vérifié votre paiement."}</Tr>
            </Text>
          </View>

          {!ouvert || !d.candidates.length ? (
            <View style={styles.ferme}>
              <Icon name="schedule" size={44} color={OR} />
              <Text style={styles.titre}><Tr>{"Vote bientôt ouvert"}</Tr></Text>
              <Text style={styles.sous}><Tr>{"Le vote en ligne n'est pas encore ouvert. Revenez très vite pour soutenir votre candidate !"}</Tr></Text>
            </View>
          ) : (
            <View style={styles.grille}>
              {d.candidates.map((c) => {
                const photo = urlPhotoMiss(c.photoUrl);
                return (
                  <Pressable key={c.id} onPress={() => setChoisie(c)} accessibilityRole="button" style={({ pressed }) => [styles.carte, pressed && { opacity: 0.8 }]}>
                    <View style={styles.photo}>
                      {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="person" size={48} color={OR} />}
                      <Text style={styles.voix}>{nombre(c.voix)} {Tauto("voix")}</Text>
                    </View>
                    <View style={{ padding: 10, gap: 2 }}>
                      <Text style={styles.nom} numberOfLines={1}>{c.prenom} {c.nom}</Text>
                      <Text style={styles.ville} numberOfLines={1}>MISS {c.villeRepresentee.toUpperCase()}</Text>
                      <View style={styles.voter}>
                        <Icon name="how-to-vote" size={16} color={OR} />
                        <Text style={styles.voterTexte}><Tr>{"Voter"}</Tr></Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
          <Text style={styles.mention}><Tr>{"Vote organisé par le comité Miss Wê. Un vote ne compte qu'après la confirmation du paiement."}</Tr></Text>
        </ScrollView>
      )}

      {choisie && d ? (
        <FenetreVote key={choisie.id} candidate={choisie} formules={d.formules} reglages={d.reglages} onFermer={() => setChoisie(null)} />
      ) : null}
    </View>
  );
}

function FenetreVote({ candidate, formules, reglages, onFermer }: { candidate: CandidateMiss; formules: Formule[]; reglages: ReglagesVote; onFermer: () => void }) {
  const { Tauto } = useT();
  const operateurs = operateursOuverts(reglages.numeros);
  const [etape, setEtape] = useState<Etape>("montant");
  const [formule, setFormule] = useState<Formule>(formules[0]);
  const [operateurId, setOperateurId] = useState(operateurs[0]?.id ?? "");
  const [telephone, setTelephone] = useState("");
  const [reference, setReference] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState("");
  const op = operateurs.find((o) => o.id === operateurId) ?? operateurs[0];

  const envoyer = async () => {
    setMessage("");
    const tel = telephone.replace(/[\s.-]/g, "");
    if (!/^\d{10}$/.test(tel)) return setMessage(Tauto("Entrez le numéro qui a payé (10 chiffres)."));
    if (!referenceValide(reference)) return setMessage(Tauto("Recopiez la référence de la transaction reçue par SMS."));
    setEnvoi(true);
    try {
      await envoyerVoteMiss({ candidateId: candidate.id, telephone: tel, montant: formule.montant, operateur: op.id, reference: normaliserReference(reference) });
      setEtape("merci");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : Tauto("Impossible d'enregistrer le vote."));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Sheet visible onClose={onFermer} title={`${Tauto("Soutenir")} ${candidate.prenom}`} subtitle={`Miss ${candidate.villeRepresentee}`} icon="how-to-vote">
      {etape === "montant" ? (
        <View style={{ gap: 12 }}>
          <Text style={styles.consigne}><Tr>{"Choisissez le montant de votre soutien."}</Tr></Text>
          <View style={styles.formules}>
            {formules.map((f) => {
              const actif = f.montant === formule.montant;
              return (
                <Pressable key={f.montant} onPress={() => setFormule(f)} accessibilityRole="radio" accessibilityState={{ selected: actif }}
                  style={[styles.formule, actif && { borderColor: OR, backgroundColor: "rgba(212,175,55,0.14)" }]}>
                  <Text style={[styles.formuleMontant, actif && { color: OR_CLAIR }]}>{xof(f.montant)}</Text>
                  <Text style={[styles.formuleVoix, actif && { backgroundColor: OR, color: "#000" }]}>{f.voix} {Tauto(f.voix > 1 ? "votes" : "vote")}</Text>
                  <Text style={styles.formuleLibelle}><Tr>{f.libelle}</Tr></Text>
                </Pressable>
              );
            })}
          </View>
          <Button label="Continuer" onPress={() => setEtape("paiement")} />
        </View>
      ) : null}

      {etape === "paiement" && op ? (
        <View style={{ gap: 12 }}>
          <Text style={styles.consigne}><Tr>{"Choisissez votre moyen de paiement."}</Tr></Text>
          <View style={styles.formules}>
            {operateurs.map((o) => {
              const actif = o.id === op.id;
              return (
                <Pressable key={o.id} onPress={() => setOperateurId(o.id)} accessibilityRole="radio" accessibilityState={{ selected: actif }}
                  style={[styles.operateur, { borderColor: actif ? o.couleur : colors.white15, backgroundColor: actif ? `${o.couleur}26` : colors.white08 }]}>
                  <Text style={[styles.operateurTexte, { color: actif ? o.couleur : colors.white70 }]}>{o.libelle}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.instructions, { borderColor: `${op.couleur}77` }]}>
            <View style={styles.etapeLigne}>
              <Text style={styles.puce}>1</Text>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.texte}>{Tauto("Envoyez")} <Text style={{ color: OR_CLAIR, fontFamily: fonts.interBold }}>{xof(formule.montant)}</Text> {Tauto("par")} {op.libelle} {Tauto("au")} :</Text>
                <Text selectable style={styles.numero}>{numeroLisible(op.numero)}</Text>
                {reglages.beneficiaire ? <Text style={styles.petit}>{Tauto("Bénéficiaire")} : {reglages.beneficiaire}</Text> : null}
              </View>
            </View>
            <View style={styles.etapeLigne}>
              <Text style={styles.puce}>2</Text>
              <Text style={[styles.texte, { flex: 1 }]}><Tr>{"Recopiez ci-dessous la référence de la transaction reçue par SMS."}</Tr></Text>
            </View>
            {reglages.consigne ? <Text style={[styles.petit, styles.separateur]}>{reglages.consigne}</Text> : null}
          </View>

          <Field label="Numéro qui a payé" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" placeholder="07 00 00 00 00" maxLength={14} autoComplete="tel" />
          <Field
            label="Référence de la transaction (SMS)"
            value={reference}
            onChangeText={(t) => setReference(normaliserReference(t))}
            placeholder="ex. MP241216.1530.C12345"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={60}
          />
          <View style={styles.resume}>
            <Ligne libelle="Candidate" valeur={`${candidate.prenom} ${candidate.nom}`} />
            <Ligne libelle="Votes" valeur={String(formule.voix)} />
            <View style={[styles.ligne, styles.separateur]}>
              <Text style={[styles.texte, { fontFamily: fonts.interBold }]}><Tr>{"Montant envoyé"}</Tr></Text>
              <Text style={styles.total}>{xof(formule.montant)}</Text>
            </View>
          </View>
          {message ? <Text style={styles.erreur}>{message}</Text> : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button label="Retour" variant="secondary" onPress={() => setEtape("montant")} style={{ flex: 1 }} />
            <Button label="Envoyer mon vote" loading={envoi} onPress={envoyer} style={{ flex: 1.4 }} />
          </View>
        </View>
      ) : null}

      {etape === "merci" ? (
        <View style={{ gap: 12, alignItems: "center", paddingVertical: 12 }}>
          <Icon name="check-circle" size={56} color="#10B981" />
          <Text style={styles.titre}><Tr>{"Merci pour votre vote !"}</Tr></Text>
          <Text style={[styles.texte, { textAlign: "center" }]}>
            {Tauto("Vos")} {formule.voix} {Tauto(formule.voix > 1 ? "votes" : "vote")} {Tauto("pour")} {candidate.prenom} {Tauto("sont enregistrés. Ils seront comptés dès que le comité aura vérifié votre paiement.")}
          </Text>
          <Text style={styles.petit}>{Tauto("Votre référence")} : <Text selectable style={{ color: OR_CLAIR }}>{normaliserReference(reference)}</Text></Text>
          <Button label="Fermer" onPress={onFermer} style={{ alignSelf: "stretch" }} />
        </View>
      ) : null}
    </Sheet>
  );
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <View style={styles.ligne}>
      <Text style={styles.petit}><Tr>{libelle}</Tr></Text>
      <Text style={styles.texte}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#00140b" },
  entete: { alignItems: "center", gap: 8 },
  logo: { width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderColor: OR },
  titre: { color: OR_CLAIR, fontFamily: fonts.syneExtraBold, fontSize: 24, textAlign: "center" },
  sous: { color: "rgba(230,197,122,0.85)", fontFamily: fonts.inter, fontSize: 13, textAlign: "center" },
  ferme: { alignItems: "center", gap: 10, padding: 24, borderRadius: 20, borderWidth: 1, borderColor: "rgba(191,149,63,0.5)", backgroundColor: "rgba(255,255,255,0.03)" },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  carte: { width: "47%", flexGrow: 1, borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: "rgba(191,149,63,0.45)", backgroundColor: VERT },
  photo: { aspectRatio: 3 / 4, backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center" },
  voix: { position: "absolute", top: 8, right: 8, color: OR_CLAIR, fontFamily: fonts.interBold, fontSize: 11, backgroundColor: "rgba(0,0,0,0.7)", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  nom: { color: OR_CLAIR, fontFamily: fonts.syneBold, fontSize: 15 },
  ville: { color: OR, fontFamily: fonts.interMedium, fontSize: 10, letterSpacing: 1 },
  voter: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  voterTexte: { color: OR, fontFamily: fonts.interBold, fontSize: 13 },
  mention: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11, textAlign: "center" },
  consigne: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, textAlign: "center" },
  formules: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  formule: { width: "47%", flexGrow: 1, alignItems: "center", gap: 6, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.white15, backgroundColor: colors.white08 },
  formuleMontant: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 20 },
  formuleVoix: { color: colors.white70, fontFamily: fonts.interBold, fontSize: 11, backgroundColor: colors.white10, paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  formuleLibelle: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  operateur: { width: "47%", flexGrow: 1, alignItems: "center", paddingVertical: 12, borderRadius: 12, borderWidth: 1.5 },
  operateurTexte: { fontFamily: fonts.interBold, fontSize: 13 },
  instructions: { gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, backgroundColor: "rgba(0,0,0,0.25)" },
  etapeLigne: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  puce: { width: 24, height: 24, borderRadius: 12, backgroundColor: OR, color: "#000", textAlign: "center", lineHeight: 24, fontFamily: fonts.interBold, fontSize: 12, overflow: "hidden" },
  texte: { color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
  numero: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 26, letterSpacing: 1 },
  petit: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  separateur: { borderTopWidth: 1, borderTopColor: colors.white10, paddingTop: 8 },
  resume: { gap: 6, padding: 14, borderRadius: 16, backgroundColor: colors.white08 },
  ligne: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  total: { color: OR_CLAIR, fontFamily: fonts.syneExtraBold, fontSize: 20 },
  erreur: { color: "#EF4444", fontFamily: fonts.interMedium, fontSize: 13 },
});
