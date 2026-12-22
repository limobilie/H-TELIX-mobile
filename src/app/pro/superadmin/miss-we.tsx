import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { stylesGestion } from "@/components/gestion/Commun";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { creerMissWeSA, majMissWeSA, useMissWeSA, type MissWeSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const LOGO = require("../../../../assets/images/misswe-logo.jpg");
const VIDE = { prenom: "", nom: "", email: "", telephone: "", titre: "" };
const VERT = "#10B981";
type Creation = { email: string; motDePasse: string | null; compteExistant: boolean; reinitialisation?: boolean; nom?: string };

/** Comptes Miss Wê — portage de web/app/superadmin/miss-we. */
export default function SuperadminMissWe() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useMissWeSA();
  const [formOuvert, setFormOuvert] = useState(false);
  const [form, setForm] = useState(VIDE);
  const [envoi, setEnvoi] = useState(false);
  const [erreurForm, setErreurForm] = useState("");
  const [creation, setCreation] = useState<Creation | null>(null);
  const [copie, setCopie] = useState(false);
  const [edition, setEdition] = useState<{ id: string; titre: string } | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);

  const liste = q.data?.miss ?? [];
  // Nom complet uniquement : le nom d'utilisateur n'est plus affiché (règle AGENTS).
  const nomComplet = (p: MissWeSA["profil"]) => [p?.prenom, p?.nom].filter(Boolean).join(" ") || T("Sans nom");
  const rafraichir = () => qc.invalidateQueries({ queryKey: ["superadmin", "miss-we"] });
  const formValide = Boolean(form.prenom.trim() && form.nom.trim() && form.email.trim() && form.titre.trim().length >= 2);

  const creer = async () => {
    setEnvoi(true);
    setErreurForm("");
    try {
      const d = await creerMissWeSA({ ...form, email: form.email.trim() });
      setCreation({ email: d.email, motDePasse: d.motDePasse ?? null, compteExistant: Boolean(d.compteExistant) });
      setForm(VIDE);
      setFormOuvert(false);
      rafraichir();
    } catch (e) {
      setErreurForm(e instanceof Error ? e.message : T("La création a échoué."));
    } finally {
      setEnvoi(false);
    }
  };

  const modifier = async (id: string, maj: { titre?: string; actif?: boolean }) => {
    setEnCours(id);
    try {
      await majMissWeSA(id, maj);
      setEdition(null);
      await rafraichir();
    } catch (e) {
      alerte("La modification a échoué.", e instanceof Error ? e.message : undefined);
    } finally {
      setEnCours(null);
    }
  };

  const nouveauMotDePasse = (m: MissWeSA) => {
    const nom = [m.profil?.prenom, m.profil?.nom].filter(Boolean).join(" ") || m.profil?.email || "";
    alerte(`${T("Générer un nouveau mot de passe provisoire pour")} ${nom} ?`, T("Son mot de passe actuel ne fonctionnera plus."), [
      { text: "Annuler", style: "cancel" },
      {
        text: "Générer",
        onPress: async () => {
          setEnCours(m.profile_id);
          try {
            const d = await majMissWeSA(m.profile_id, { reinitialiserMotDePasse: true });
            setCreation({ email: d.email ?? m.profil?.email ?? "", motDePasse: d.motDePasse ?? null, compteExistant: false, reinitialisation: true, nom });
          } catch (e) {
            alerte("La réinitialisation a échoué.", e instanceof Error ? e.message : undefined);
          } finally {
            setEnCours(null);
          }
        },
      },
    ]);
  };

  const basculer = (m: MissWeSA) =>
    alerte(
      m.actif ? "Suspendre" : "Réactiver",
      m.actif
        ? T("Suspendre le statut Miss Wê ? Son titre et ses statistiques ne seront plus affichés (son compte voyageur reste actif).")
        : T("Réactiver le statut Miss Wê ?"),
      [
        { text: "Annuler", style: "cancel" },
        { text: m.actif ? "Suspendre" : "Réactiver", style: m.actif ? "destructive" : "default", onPress: () => modifier(m.profile_id, { actif: !m.actif }) },
      ],
    );

  const copier = async () => {
    await Clipboard.setStringAsync(creation?.motDePasse ?? "");
    setCopie(true);
    setTimeout(() => setCopie(false), 2000);
  };

  return (
    <EcranSuperadmin titre="Miss Wê" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={liste}
        keyExtractor={(m) => m.profile_id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        refreshing={q.isRefetching}
        onRefresh={() => { q.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Image source={LOGO} style={styles.logo} contentFit="cover" />
              <Text style={[stylesGestion.h1, { flex: 1 }]}><Tr>{"Comptes Miss Wê"}</Tr></Text>
            </View>
            <Text style={stylesGestion.petit}><Tr>{"Créez le compte d'une Miss, donnez-lui son titre et suivez son classement par likes."}</Tr></Text>
            <Button label={T("Inscrire une Miss")} icon="person-add" onPress={() => { setFormOuvert(true); setErreurForm(""); }} />
            {creation ? (
              <View style={styles.creation}>
                <View style={stylesGestion.entre}>
                  <Text style={[styles.creationTitre, { flex: 1 }]}>
                    {creation.reinitialisation ? `${T("Nouveau mot de passe provisoire")}${creation.nom ? ` — ${creation.nom}` : ""}` : T("Compte Miss Wê créé")}
                  </Text>
                  <Pressable onPress={() => setCreation(null)} hitSlop={8} accessibilityLabel={T("Fermer")}>
                    <Icon name="close" size={20} color={colors.white70} />
                  </Pressable>
                </View>
                {creation.compteExistant ? (
                  <Text style={styles.texte}>
                    {T("Cet e-mail avait déjà un compte OTELIX : le statut Miss Wê y a été ajouté. Elle se connecte avec son mot de passe habituel.")}
                  </Text>
                ) : (
                  <>
                    <Text style={styles.texte}>{T("Transmettez ces identifiants à la Miss. Le mot de passe ne sera plus affiché après fermeture de ce message.")}</Text>
                    <Text style={styles.texte}>
                      <Text style={{ color: colors.white60 }}>{T("E-mail")} : </Text>
                      <Text style={{ fontFamily: fonts.interBold }} selectable>{creation.email}</Text>
                    </Text>
                    <View style={stylesGestion.rang}>
                      <Text style={[styles.texte, { color: colors.white60 }]}>{T("Mot de passe provisoire")} :</Text>
                      <Text style={styles.code} selectable>{creation.motDePasse}</Text>
                      <Pressable onPress={copier} style={styles.copier}>
                        <Text style={{ color: VERT, fontFamily: fonts.interSemiBold, fontSize: 12 }}>{copie ? T("Copié ✓") : T("Copier")}</Text>
                      </Pressable>
                    </View>
                    <Text style={stylesGestion.petit}>{T("Elle pourra le changer depuis ses paramètres après sa première connexion.")}</Text>
                    <Text style={stylesGestion.petit}>{T("Page de connexion Miss Wê")} <Tr>: /miss-we/connexion</Tr></Text>
                  </>
                )}
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={<Text style={[stylesGestion.petit, { textAlign: "center", paddingVertical: 30 }]}><Tr>{"Aucune Miss Wê inscrite pour le moment."}</Tr></Text>}
        renderItem={({ item: m }) => {
          const occupe = enCours === m.profile_id;
          return (
            <View style={[styles.carte, !m.actif && { opacity: 0.65 }]}>
              <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                <View style={styles.avatar}>
                  {m.profil?.avatar_url ? <Image source={{ uri: m.profil.avatar_url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="person" size={22} color={colors.white60} />}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={stylesGestion.titre} numberOfLines={1}>{nomComplet(m.profil)}</Text>
                  {edition?.id !== m.profile_id ? (
                    <Text style={styles.titreMiss}>🏅 {m.titre}</Text>
                  ) : null}
                  <Text style={stylesGestion.petit} numberOfLines={1}>{m.profil?.email}{m.profil?.telephone ? ` · ${m.profil.telephone}` : ""}</Text>
                </View>
              </View>
              {edition?.id === m.profile_id ? (
                <View style={{ gap: 8 }}>
                  <TextInput value={edition.titre} onChangeText={(t) => setEdition({ id: m.profile_id, titre: t })} maxLength={160} style={styles.saisie} placeholderTextColor={colors.white50} />
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Button label={T("Enregistrer")} onPress={() => modifier(m.profile_id, { titre: edition.titre })} loading={occupe} disabled={edition.titre.trim().length < 2} style={{ flex: 1 }} />
                    <Button label={T("Annuler")} variant="secondary" onPress={() => setEdition(null)} style={{ flex: 1 }} />
                  </View>
                </View>
              ) : null}
              <View style={stylesGestion.rang}>
                <Text style={styles.puce}>{m.actif && m.rang ? `${T("Rang")} ${m.rang}/${q.data?.totalActives ?? 0}` : T("Hors classement")}</Text>
                <Text style={styles.puce}>❤️ {m.likes ?? 0}</Text>
                {!m.actif ? <Text style={[styles.puce, { backgroundColor: "rgba(220,38,38,0.8)", color: colors.white }]}>{T("Suspendue")}</Text> : null}
              </View>
              <View style={stylesGestion.rang}>
                <Action libelle="Profil" onPress={() => router.push(`/voyageurs/${m.profile_id}` as never)} />
                {edition?.id !== m.profile_id ? <Action libelle="Modifier le titre" onPress={() => setEdition({ id: m.profile_id, titre: m.titre })} /> : null}
                <Action libelle="Nouveau mot de passe" icone="key" onPress={() => nouveauMotDePasse(m)} desactive={occupe} />
                <Action
                  libelle={m.actif ? "Suspendre" : "Réactiver"}
                  onPress={() => basculer(m)}
                  desactive={occupe}
                  couleur={m.actif ? "rgba(239,68,68,0.6)" : VERT}
                  plein={!m.actif}
                />
              </View>
            </View>
          );
        }}
      />

      <Sheet visible={formOuvert} onClose={() => setFormOuvert(false)} title={T("Inscrire une Miss Wê")} icon="person-add">
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field label={`${T("Prénom")} *`} value={form.prenom} onChangeText={(t) => setForm((f) => ({ ...f, prenom: t }))} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label={`${T("Nom")} *`} value={form.nom} onChangeText={(t) => setForm((f) => ({ ...f, nom: t }))} />
            </View>
          </View>
          <Field label={`${T("E-mail")} *`} value={form.email} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} onChangeText={(t) => setForm((f) => ({ ...f, email: t }))} />
          <Field label={T("Téléphone")} value={form.telephone} keyboardType="phone-pad" placeholder="+225…" onChangeText={(t) => setForm((f) => ({ ...f, telephone: t }))} />
          <View style={{ gap: 4 }}>
            <Field label={`${T("Titre")} *`} value={form.titre} maxLength={160} placeholder={T("Ex. : 1ère Dauphine Guiglo-Miss Wê 2026")} onChangeText={(t) => setForm((f) => ({ ...f, titre: t }))} />
            <Text style={stylesGestion.petit}><Tr>{"Affiché sur son profil, sous son nom."}</Tr></Text>
          </View>
          <Text style={stylesGestion.petit}>
            <Tr>{"Un mot de passe provisoire sera généré et affiché une seule fois. Si l'e-mail a déjà un compte voyageur, le statut Miss Wê y sera simplement ajouté."}</Tr>
          </Text>
          {erreurForm ? <Text style={{ color: colors.error, fontFamily: fonts.interSemiBold, fontSize: 12 }}>{erreurForm}</Text> : null}
          <Button label={envoi ? T("Création…") : T("Créer le compte")} loading={envoi} disabled={!formValide} onPress={creer} />
        </View>
      </Sheet>
    </EcranSuperadmin>
  );
}

function Action({
  libelle, onPress, icone, desactive = false, couleur, plein = false,
}: { libelle: string; onPress: () => void; icone?: "key"; desactive?: boolean; couleur?: string; plein?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive}
      style={[styles.action, couleur ? { borderColor: couleur } : null, plein && couleur ? { backgroundColor: couleur } : null, desactive && { opacity: 0.5 }]}
    >
      {icone ? <Icon name="vpn-key" size={14} color={colors.white} /> : null}
      <Text style={styles.actionTexte}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  logo: { width: 44, height: 44, borderRadius: 22 },
  creation: { gap: 8, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: "rgba(16,185,129,0.5)", backgroundColor: "rgba(16,185,129,0.12)" },
  creationTitre: { color: VERT, fontFamily: fonts.interSemiBold, fontSize: 14 },
  texte: { color: colors.white, fontFamily: fonts.inter, fontSize: 13, lineHeight: 18 },
  code: { color: colors.white, fontFamily: fonts.interBold, fontSize: 15, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, borderColor: "rgba(16,185,129,0.4)", backgroundColor: "rgba(0,0,0,0.3)", overflow: "hidden" },
  copier: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: "rgba(16,185,129,0.5)" },
  carte: { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(16,18,26,0.85)" },
  avatar: { width: 48, height: 48, borderRadius: 24, overflow: "hidden", backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  titreMiss: { color: colors.hospitalityGold, fontFamily: fonts.interSemiBold, fontSize: 12 },
  saisie: { height: 42, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.white15, color: colors.white, fontFamily: fonts.inter, fontSize: 13 },
  puce: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 11, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.white08, overflow: "hidden" },
  action: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: colors.white15 },
  actionTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 11 },
});
