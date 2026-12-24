import { useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pastille, Puces } from "@/components/pro/Commun";
import { CarteSA, EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import {
  envoyerRappelsGroupes,
  noterRappelManuel,
  nomComplet,
  relanceRecente,
  remplirMessage,
  useEnregistrerModele,
  useRappels,
  valeursPour,
  variablesDuMessage,
  VARIABLES_RAPPEL,
  type DonneesRappels,
  type FiltresRappel,
  type ModeleRappel,
  type UtilisateurInactif,
} from "@/hooks/superadmin-rappels";
import { alerte } from "@/lib/alerte";
import { dateCourte, isoJour, nombre } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const VERT = "#25D366";
type Periode = "tout" | "7" | "30" | "90" | "365";
const PERIODES: { cle: Periode; libelle: string }[] = [
  { cle: "tout", libelle: "Toute période" },
  { cle: "7", libelle: "7 derniers jours" },
  { cle: "30", libelle: "30 jours" },
  { cle: "90", libelle: "3 mois" },
  { cle: "365", libelle: "12 mois" },
];
const DUREES = ["3", "7", "14", "30", "60", "90"] as const;
type Duree = (typeof DUREES)[number];

/**
 * Message de rappel (superadmin) : relancer par WhatsApp Business les comptes
 * créés qui n'utilisent ni le site ni l'appli, par rôle et période
 * d'inscription. Envoi groupé via l'API WhatsApp Cloud si elle est configurée
 * sur le serveur, sinon conversations WhatsApp préparées une par une.
 */
export default function SuperadminRappels() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const [periode, setPeriode] = useState<Periode>("tout");
  const [duree, setDuree] = useState<Duree>("7");
  const [role, setRole] = useState("");
  const [aideOuverte, setAideOuverte] = useState(false);
  const filtres: FiltresRappel = { du: periode === "tout" ? "" : isoJour(-Number(periode)), au: "", jours: Number(duree) };
  const q = useRappels(filtres);
  const d = q.data;

  const roleActif = role && d?.roles.some((r) => r.role === role) ? role : d?.roles[0]?.role ?? "";
  const modele = d?.modeles.find((m) => m.role === roleActif);
  const membres = (d?.utilisateurs ?? []).filter((u) => u.role === roleActif);

  return (
    <EcranSuperadmin titre="Message de rappel" chargement={q.isLoading} erreur={q.error} onReessayer={() => { q.refetch(); }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <Text style={styles.intro}>
          <Tr>{"Relancez par WhatsApp les comptes créés qui n'utilisent ni le site ni l'appli, rôle par rôle."}</Tr>
        </Text>

        {d?.migrationManquante ? (
          <View style={[styles.bandeau, { borderColor: "rgba(245,158,11,0.5)", backgroundColor: "rgba(245,158,11,0.1)" }]}>
            <Text style={[styles.bandeauTexte, { color: "#FBBF24" }]}>
              <Tr>{"Base à mettre à jour : la migration rappels-whatsapp.sql n'est pas encore appliquée. Sans suivi d'activité la liste n'est pas fiable, les relances sont bloquées. Après la migration, attendez la durée choisie avant la première campagne."}</Tr>
            </Text>
          </View>
        ) : null}
        {d && !d.whatsapp.configure ? (
          <View style={[styles.bandeau, { borderColor: "rgba(37,211,102,0.4)", backgroundColor: "rgba(37,211,102,0.1)" }]}>
            <Pressable onPress={() => setAideOuverte((o) => !o)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Icon name="devices" size={16} color={VERT} />
              <Text style={[styles.nom, { color: VERT, fontSize: 13, flex: 1 }]}><Tr>{"Envoi depuis le WhatsApp Business d'OTELIX"}</Tr></Text>
              <Icon name={aideOuverte ? "expand-less" : "expand-more"} size={20} color={VERT} />
            </Pressable>
            {aideOuverte ? (
              <>
            <Text style={styles.bandeauTexte}>
              <Tr>{"Chaque relance ouvre WhatsApp avec le message déjà rédigé ; il part du compte ouvert sur ce téléphone. Reliez cet appareil au compte WhatsApp Business d'OTELIX (menu « Appareils connectés » du téléphone principal) pour que les utilisateurs reçoivent le message du numéro officiel."}</Tr>
            </Text>
            <Text style={styles.petit}>
              <Tr>{"Si WhatsApp et WhatsApp Business sont tous deux installés, choisissez WhatsApp Business quand le téléphone le demande. Sinon le message part de votre WhatsApp personnel."}</Tr>
            </Text>
</>
            ) : null}
          </View>
        ) : null}

        <Text style={styles.label}><Tr>{"Inscrits sur la période"}</Tr></Text>
        <Puces options={PERIODES} valeur={periode} onChange={setPeriode} />
        <Text style={styles.label}><Tr>{"Sans activité depuis"}</Tr></Text>
        <Puces options={DUREES.map((x) => ({ cle: x, libelle: `${x} ${Tauto("jours")}` }))} valeur={duree} onChange={setDuree} />

        {d && !d.roles.length ? (
          <Text style={styles.vide}><Tr>{"Aucun compte inactif sur cette période."}</Tr></Text>
        ) : d ? (
          <>
            {!d.roles.some((r) => r.total) ? (
              <Text style={styles.petit}><Tr>{"Aucun compte inactif sur cette période. Vous pouvez quand même préparer le message de chaque rôle."}</Tr></Text>
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {d.roles.map((r) => {
                const actif = r.role === roleActif;
                return (
                  <Pressable key={r.role} onPress={() => setRole(r.role)} style={[styles.role, actif && styles.roleActif, !r.total && !actif && { opacity: 0.5 }]}>
                    <Text style={[styles.roleNom, actif && { color: colors.white }]}>{Tauto(r.libelle)} · {nombre(r.total)}</Text>
                    <Text style={styles.petit}>{nombre(r.joignables)} {Tauto("avec WhatsApp")}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {modele ? (
              <>
                <EditeurMessage key={`${modele.role}#${modele.message}#${modele.template_nom}`} modele={modele} lien={d.lien} exemple={membres[0]} />
                <Destinataires role={roleActif} membres={membres} modele={modele} donnees={d} filtres={filtres} onFini={() => { q.refetch(); }} />
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </EcranSuperadmin>
  );
}

/* ───────────────────────── Message du rôle ───────────────────────── */

function EditeurMessage({ modele, lien, exemple }: { modele: ModeleRappel; lien: string; exemple: UtilisateurInactif | undefined }) {
  const { Tauto } = useT();
  const [message, setMessage] = useState(modele.message);
  const [templateNom, setTemplateNom] = useState(modele.template_nom ?? "");
  const [templateLangue, setTemplateLangue] = useState(modele.template_langue || "fr");
  const enregistrer = useEnregistrerModele();
  const modifie = !modele.enregistre || message !== modele.message || templateNom !== (modele.template_nom ?? "") || templateLangue !== modele.template_langue;
  const variables = variablesDuMessage(message);

  const valider = () =>
    enregistrer.mutate(
      { role: modele.role, message, template_nom: templateNom, template_langue: templateLangue },
      {
        onSuccess: () => alerte("Message enregistré"),
        onError: (e) => alerte("Enregistrement impossible", e instanceof Error ? e.message : undefined),
      },
    );

  return (
    <CarteSA titre="Message automatique" action={!modele.enregistre ? <Pastille libelle="Suggestion" couleur="#F59E0B" /> : undefined}>
      <Field label="Message" value={message} onChangeText={setMessage} multiline maxLength={1000} style={{ minHeight: 110, textAlignVertical: "top" }} />
      <View style={styles.variables}>
        {VARIABLES_RAPPEL.map((v) => (
          <Pressable key={v.cle} onPress={() => setMessage((m) => `${m}${m && !m.endsWith(" ") ? " " : ""}{${v.cle}}`)} style={styles.variable}>
            <Text style={styles.variableTexte}>{`{${v.cle}}`}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.petit}>{Tauto("Aperçu")}{exemple ? ` (${nomComplet(exemple)})` : ""}</Text>
      <View style={styles.bulle}>
        <Text style={styles.bulleTexte}>{remplirMessage(message, valeursPour(exemple, lien))}</Text>
      </View>
      <Text style={styles.petit}>
        {Tauto("Envoi groupé : modèle WhatsApp approuvé par Meta, variables {{1}}, {{2}}… dans l'ordre :")}{" "}
        {variables.length ? variables.map((v, i) => `{{${i + 1}}} = {${v}}`).join(", ") : Tauto("aucune variable")}
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field label="Nom du modèle WhatsApp" value={templateNom} onChangeText={(t) => setTemplateNom(t.toLowerCase())} autoCapitalize="none" autoCorrect={false} />
        </View>
        <View style={{ width: 80 }}>
          <Field label="Langue" value={templateLangue} onChangeText={setTemplateLangue} autoCapitalize="none" autoCorrect={false} />
        </View>
      </View>
      <Button label="Enregistrer le message" icon="save" loading={enregistrer.isPending} disabled={!modifie || message.trim().length < 5} onPress={valider} />
    </CarteSA>
  );
}

/* ───────────────────────── Destinataires ───────────────────────── */

function Destinataires({ role, membres, modele, donnees, filtres, onFini }: {
  role: string; membres: UtilisateurInactif[]; modele: ModeleRappel; donnees: DonneesRappels; filtres: FiltresRappel; onFini: () => void;
}) {
  const { Tauto } = useT();
  const [progression, setProgression] = useState<{ envoyes: number; echecs: number; erreurs: string[]; fini: boolean } | null>(null);
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  const [exclus, setExclus] = useState<Set<string>>(new Set());
  // Mode manuel : campagne en cours (tous les comptes du rôle ou la sélection), un par un.
  const [campagne, setCampagne] = useState<{ role: string; ids: string[] } | null>(null);
  const [passes, setPasses] = useState<Set<string>>(new Set());
  const eligibles = membres.filter((u) => u.numero && !relanceRecente(u));
  const choisis = eligibles.filter((u) => !exclus.has(u.id));
  const tousChoisis = eligibles.length > 0 && choisis.length === eligibles.length;
  // Mode manuel : comptes pas encore ouverts dans WhatsApp.
  const aRelancer = eligibles.filter((u) => !ouverts.has(u.id));
  const choisisARelancer = choisis.filter((u) => !ouverts.has(u.id));
  const campagneActive = campagne?.role === role ? campagne : null;
  const fileCampagne = campagneActive ? campagneActive.ids.filter((id) => !ouverts.has(id) && !passes.has(id)) : [];
  const prochain = membres.find((u) => u.id === fileCampagne[0]);
  // Sans suivi d'activité (migration absente), la liste n'est pas fiable : relances bloquées.
  const bloque = donnees.migrationManquante;
  const sansNumero = membres.filter((u) => !u.numero).length;
  const dejaRelances = membres.length - eligibles.length - sansNumero;
  const api = donnees.whatsapp.configure;
  const enCours = !!progression && !progression.fini;
  const selectionFigee = enCours || !!campagneActive;

  const basculer = (id: string) =>
    setExclus((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  /** Coche ou décoche d'un coup tous les comptes relançables du rôle. */
  const basculerTous = () => setExclus(tousChoisis ? new Set(eligibles.map((u) => u.id)) : new Set());

  const demarrerCampagne = () => {
    const file = choisisARelancer;
    if (!file.length) return;
    setCampagne({ role, ids: file.map((u) => u.id) });
    setPasses(new Set());
    ouvrir(file[0]);
  };

  const lancer = async () => {
    let etat = { envoyes: 0, echecs: 0, erreurs: [] as string[] };
    setProgression({ ...etat, fini: false });
    try {
      etat = await envoyerRappelsGroupes(role, filtres, choisis.map((u) => u.id), (e) => { etat = e; setProgression({ ...e, fini: false }); });
    } catch (e) {
      etat.erreurs.push(e instanceof Error ? e.message : Tauto("Envoi interrompu."));
    }
    setProgression({ ...etat, fini: true });
    onFini();
  };

  const confirmer = () => {
    if (!modele.enregistre) { alerte("Enregistrez d'abord le message de ce rôle."); return; }
    alerte(
      `${Tauto("Envoyer le rappel WhatsApp à")} ${choisis.length} ${Tauto(choisis.length > 1 ? "comptes" : "compte")} ?`,
      Tauto("Les messages partent immédiatement et ne peuvent pas être annulés."),
      [{ text: "Annuler", style: "cancel" }, { text: "Envoyer", onPress: () => { lancer(); } }],
    );
  };

  const ouvrir = async (u: UtilisateurInactif) => {
    const texte = remplirMessage(modele.message, valeursPour(u, donnees.lien));
    try {
      await Linking.openURL(`https://wa.me/${u.numero}?text=${encodeURIComponent(texte)}`);
    } catch {
      alerte("WhatsApp introuvable", "Impossible d'ouvrir WhatsApp sur cet appareil.");
      return;
    }
    setOuverts((s) => new Set(s).add(u.id));
    noterRappelManuel(role, filtres, u.id).catch(() => {});
  };

  return (
    <CarteSA titre={`${nombre(membres.length)} ${Tauto(membres.length > 1 ? "comptes inactifs" : "compte inactif")}`}>
      <Text style={styles.petit}>
        {nombre(eligibles.length)} {Tauto("à relancer")}
        {sansNumero ? ` · ${sansNumero} ${Tauto("sans numéro")}` : ""}
        {dejaRelances > 0 ? ` · ${dejaRelances} ${Tauto("déjà relancés (24 h)")}` : ""}
      </Text>
      {api && !bloque ? (
        <Button label={enCours ? "Envoi en cours…" : `${Tauto(tousChoisis ? "Envoyer à tous" : "Envoyer à la sélection")} · ${choisis.length}`} icon="send" loading={enCours}
          disabled={!choisis.length} onPress={confirmer} />
      ) : null}
      {bloque ? (
        <Text style={[styles.nom, { color: "#FBBF24", fontSize: 13 }]}><Tr>{"Relances bloquées tant que la migration n'est pas appliquée"}</Tr></Text>
      ) : !api && campagneActive ? (
        <View style={[styles.bandeau, { borderColor: "rgba(37,211,102,0.5)", backgroundColor: "rgba(37,211,102,0.1)", gap: 8 }]}>
          <Text style={styles.nom}>
            {Tauto("Relance en cours")} · {campagneActive.ids.length - fileCampagne.length}/{campagneActive.ids.length}
          </Text>
          <Text style={styles.bandeauTexte}>
            {prochain
              ? `${Tauto("Suivant")} : ${nomComplet(prochain)} (+${prochain.numero})`
              : Tauto("Tous les comptes choisis ont été ouverts dans WhatsApp. Pensez à appuyer sur « Envoyer » dans chaque conversation.")}
          </Text>
          {prochain ? <Button label="Ouvrir le suivant" icon="skip-next" onPress={() => { ouvrir(prochain); }} /> : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {prochain ? (
              <View style={{ flex: 1 }}>
                <Button label="Passer" variant="secondary" onPress={() => setPasses((s) => new Set(s).add(prochain.id))} />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Button label={prochain ? "Arrêter" : "Fermer"} variant="ghost" onPress={() => setCampagne(null)} />
            </View>
          </View>
        </View>
      ) : !api && aRelancer.length ? (
        <Button label={`${Tauto(tousChoisis ? "Relancer tous" : "Relancer la sélection")} · ${choisisARelancer.length}`}
          icon={tousChoisis ? "groups" : "checklist"} disabled={!choisisARelancer.length} onPress={demarrerCampagne} />
      ) : !api && eligibles.length ? (
        <Text style={[styles.nom, { color: VERT, fontSize: 13 }]}><Tr>{"Tous les comptes de ce rôle ont été relancés"}</Tr></Text>
      ) : null}
      {progression ? (
        <View style={[styles.bandeau, { borderColor: progression.echecs ? "rgba(245,158,11,0.5)" : "rgba(16,185,129,0.4)" }]}>
          <Text style={styles.nom}>
            {progression.envoyes} {Tauto("envoyé(s)")} · {progression.echecs} {Tauto("échec(s)")}{progression.fini ? "" : "…"}
          </Text>
          {progression.erreurs.map((e) => <Text key={e} style={styles.petit}>{e}</Text>)}
        </View>
      ) : null}

      {!bloque && eligibles.length ? (
        <Pressable onPress={basculerTous} disabled={selectionFigee} style={[styles.toutCocher, selectionFigee && { opacity: 0.5 }]}>
          <Icon name={tousChoisis ? "check-box" : choisis.length ? "indeterminate-check-box" : "check-box-outline-blank"} size={20} color={choisis.length ? VERT : colors.white50} />
          <Text style={styles.bandeauTexte}>
            {Tauto(tousChoisis ? "Tout désélectionner" : "Tout sélectionner")} · {choisis.length}/{eligibles.length}
          </Text>
        </Pressable>
      ) : null}

      {membres.length ? membres.map((u) => {
        const eligible = !!u.numero && !relanceRecente(u);
        const ouvert = ouverts.has(u.id);
        const coche = eligible && !exclus.has(u.id);
        return (
          <View key={u.id} style={[styles.ligneMembre, !eligible && { opacity: 0.6 }]}>
            {!bloque ? (
              <Pressable onPress={() => basculer(u.id)} disabled={!eligible || selectionFigee} hitSlop={8}>
                <Icon name={coche ? "check-box" : "check-box-outline-blank"} size={22} color={coche ? VERT : colors.white50} />
              </Pressable>
            ) : null}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.nom} numberOfLines={1}>{nomComplet(u)}</Text>
              <Text style={styles.petit} numberOfLines={1}>{u.numero ? `+${u.numero}` : Tauto("Aucun numéro")}</Text>
              <Text style={styles.petit} numberOfLines={1}>
                {Tauto("Inscrit le")} {dateCourte(u.inscrit_le)} · {u.derniere_activite ? `${Tauto("vu le")} ${dateCourte(u.derniere_activite)}` : Tauto("jamais revenu")}
                {u.dernier_rappel ? ` · ${Tauto("relancé le")} ${dateCourte(u.dernier_rappel)}` : ""}
              </Text>
            </View>
            {!api && !bloque && u.numero ? (
              <Pressable onPress={() => { ouvrir(u); }} disabled={!eligible && !ouvert} style={[styles.boutonWa, ouvert && styles.boutonWaOuvert]}>
                <Icon name={ouvert ? "done" : "chat"} size={16} color={ouvert ? VERT : colors.white} />
                <Text style={[styles.boutonWaTexte, ouvert && { color: VERT }]}>{Tauto(ouvert ? "Ouvert" : "Relancer")}</Text>
              </Pressable>
            ) : null}
          </View>
        );
      }) : (
        <Text style={styles.petit}><Tr>{"Aucun compte inactif pour ce rôle."}</Tr></Text>
      )}
    </CarteSA>
  );
}

const styles = StyleSheet.create({
  intro: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13 },
  label: { color: colors.white50, fontFamily: fonts.interMedium, fontSize: 12, marginBottom: -6 },
  bandeau: { borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.surface, borderRadius: 14, padding: 12, gap: 4 },
  bandeauTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", marginTop: 24 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  nom: { color: colors.white, fontFamily: fonts.interBold, fontSize: 14, flexShrink: 1 },
  role: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.surface, gap: 2 },
  roleActif: { borderColor: VERT, backgroundColor: "rgba(37,211,102,0.15)" },
  roleNom: { color: colors.white70, fontFamily: fonts.interBold, fontSize: 13 },
  variables: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  variable: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: colors.white10 },
  variableTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12 },
  bulle: { backgroundColor: "#005c4b", borderRadius: 14, borderTopLeftRadius: 4, padding: 12 },
  bulleTexte: { color: "#ffffff", fontFamily: fonts.inter, fontSize: 13 },
  toutCocher: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  ligneMembre: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  boutonWa: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: VERT },
  boutonWaOuvert: { backgroundColor: "transparent", borderWidth: 1, borderColor: VERT },
  boutonWaTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
});
