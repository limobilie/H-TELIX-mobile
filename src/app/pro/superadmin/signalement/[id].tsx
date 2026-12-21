import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CATEGORIES_SIG, dateHeureSig, STATUTS_SIG } from "@/components/superadmin/Signalements";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { actionSignalementSA, repondreSignalementSA, useSignalementsSA } from "@/hooks/superadmin";
import { ApiError } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** Détail d'un signalement : message, auteur, réponses envoyées, réponse, clore / rouvrir. */
export default function DetailSignalement() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useSignalementsSA();
  const s = q.data?.signalements.find((x) => x.id === id) ?? null;
  const [reponse, setReponse] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const marque = useRef(false);

  const recharger = () => qc.invalidateQueries({ queryKey: ["superadmin", "signalements"] });

  // À l'ouverture : marqué comme lu (retire la pastille), comme sur le web.
  useEffect(() => {
    if (!s || !s.nonLu || marque.current) return;
    marque.current = true;
    actionSignalementSA(s.id, "lu").then(recharger, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.id, s?.nonLu]);

  if (!q.isLoading && !q.error && !s) {
    return (
      <EcranSuperadmin titre="Signalement" chargement={false} erreur={null} onReessayer={() => q.refetch()}>
        <Message icon="inbox" title="Signalement introuvable." actionLabel="Retour à la liste" onAction={() => router.back()} />
      </EcranSuperadmin>
    );
  }

  const clore = async () => {
    if (!s) return;
    setOccupe(true);
    setErreur("");
    try {
      await actionSignalementSA(s.id, s.statut === "clos" ? "rouvrir" : "clore");
      await recharger();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("L'action a échoué."));
    } finally {
      setOccupe(false);
    }
  };

  const repondre = async () => {
    if (!s || !reponse.trim()) return;
    setEnvoi(true);
    setErreur("");
    setConfirmation("");
    try {
      const d = await repondreSignalementSA(s.id, reponse.trim());
      setReponse("");
      setConfirmation(
        d?.canal === "email"
          ? T("Réponse envoyée par e-mail (visiteur sans compte).")
          : T("Réponse envoyée : l'utilisateur la reçoit dans ses notifications."),
      );
      await recharger();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("L'envoi a échoué."));
    } finally {
      setEnvoi(false);
    }
  };

  const c = s ? CATEGORIES_SIG[s.categorie] ?? CATEGORIES_SIG.aide : null;
  const st = s ? STATUTS_SIG[s.statut] ?? STATUTS_SIG.nouveau : null;
  const joignable = Boolean(s?.auteur.id || s?.auteur.email);

  return (
    <EcranSuperadmin titre="Signalement" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      {s && c && st ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
        >
          <View style={{ gap: 8 }}>
            <View style={styles.rang}>
              <View style={[styles.pastille, { backgroundColor: `${c.couleur}22`, borderColor: `${c.couleur}55` }]}>
                <Icon name={c.icone} size={13} color={c.couleur} />
                <Text style={[styles.pastilleTexte, { color: c.couleur }]}>{T(c.libelle)}</Text>
              </View>
              <View style={[styles.pastille, { backgroundColor: `${st.couleur}22`, borderColor: `${st.couleur}55` }]}>
                <Text style={[styles.pastilleTexte, { color: st.couleur }]}>{T(st.libelle)}</Text>
              </View>
            </View>
            <Text style={styles.titre}>{s.question}</Text>
            <Text style={styles.petit}>{T("Reçu le")} {dateHeureSig(s.createdAt)}</Text>
            <Button
              label={s.statut === "clos" ? "Rouvrir" : "Clore"}
              icon={s.statut === "clos" ? "lock-open" : "check-circle"}
              variant="secondary"
              loading={occupe}
              onPress={clore}
            />
          </View>

          <View style={styles.bloc}>
            <Text style={styles.blocTitre}><Tr>{"Message de l'utilisateur"}</Tr></Text>
            {s.message ? (
              <Text style={styles.texte}>{s.message}</Text>
            ) : (
              <Text style={[styles.texte, { fontStyle: "italic", color: colors.white50 }]}><Tr>{"Aucune précision (question seule)."}</Tr></Text>
            )}
          </View>

          <View style={styles.bloc}>
            <Text style={styles.blocTitre}><Tr>{"Envoyé par"}</Tr></Text>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={styles.avatar}>
                {s.auteur.avatarUrl ? (
                  <Image source={{ uri: s.auteur.avatarUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <Icon name="person" size={24} color={colors.white50} />
                )}
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.nom}>{s.auteur.nom || T("Visiteur non connecté")}</Text>
                <View style={styles.rang}>
                  {s.auteur.missWe ? (
                    <View style={[styles.pastille, { backgroundColor: "#DB2777", borderColor: "#DB2777" }]}>
                      <Text style={[styles.pastilleTexte, { color: colors.white }]}>{T("Miss Wê")}</Text>
                    </View>
                  ) : null}
                  {s.auteur.createur ? (
                    <View style={[styles.pastille, { backgroundColor: "rgba(245,158,11,0.15)", borderColor: "rgba(245,158,11,0.3)" }]}>
                      <Text style={[styles.pastilleTexte, { color: "#FCD34D" }]}>{T("Créateur")} ({s.auteur.createur})</Text>
                    </View>
                  ) : null}
                </View>
                <Ligne
                  libelle="Compte"
                  valeur={`${s.auteur.connecte ? T("Connecté") : s.auteur.compteSupprime ? T("Compte supprimé depuis") : T("Visiteur sans compte")}${s.auteur.role ? ` · ${s.auteur.role}` : ""}`}
                />
                <Ligne libelle="E-mail" valeur={s.auteur.email} onPress={s.auteur.email ? () => Linking.openURL(`mailto:${s.auteur.email}`) : undefined} />
                <Ligne libelle="Téléphone" valeur={s.auteur.telephone} onPress={s.auteur.telephone ? () => Linking.openURL(`tel:${s.auteur.telephone}`) : undefined} />
                {s.auteur.ville ? <Ligne libelle="Ville" valeur={s.auteur.ville} /> : null}
                {s.auteur.inscritLe ? <Ligne libelle="Inscrit le" valeur={dateHeureSig(s.auteur.inscritLe)} /> : null}
                <Ligne
                  libelle="Profil concerné"
                  valeur={s.profilConcerne ? s.profilConcerne.nom || s.profilConcerne.id : null}
                  onPress={s.profilConcerne ? () => router.push(`/voyageurs/${s.profilConcerne?.id}` as never) : undefined}
                />
                {s.pageUrl ? <Ligne libelle="Page" valeur={s.pageUrl} /> : null}
                {s.auteur.id ? (
                  <Pressable onPress={() => router.push(`/voyageurs/${s.auteur.id}` as never)} style={[styles.rang, { marginTop: 4 }]}>
                    <Icon name="open-in-new" size={16} color={colors.otelixRed} />
                    <Text style={[styles.nom, { color: colors.otelixRed, fontSize: 13 }]}><Tr>{"Voir son profil"}</Tr></Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>

          {s.reponses.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.blocTitre}><Tr>{"Réponses envoyées"}</Tr></Text>
              {s.reponses.map((r) => (
                <View key={r.id} style={styles.reponse}>
                  <Text style={styles.texte}>{r.message}</Text>
                  <Text style={[styles.petit, { color: "#6EE7B7" }]}>
                    {dateHeureSig(r.createdAt)} · {r.canal === "email" ? T("envoyée par e-mail") : T("envoyée en notification")}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={{ gap: 8 }}>
            <Text style={styles.blocTitre}><Tr>{"Répondre"}</Tr></Text>
            <TextInput
              value={reponse}
              onChangeText={setReponse}
              multiline
              maxLength={4000}
              placeholder={T("Votre réponse à l'utilisateur…")}
              placeholderTextColor={colors.white50}
              style={styles.champ}
            />
            <Text style={styles.petit}>
              {s.auteur.id
                ? T("L'utilisateur recevra cette réponse dans ses notifications OTELIX.")
                : s.auteur.email
                  ? T("Visiteur sans compte : la réponse partira par e-mail à {email}.", { email: s.auteur.email })
                  : T("Impossible de répondre : aucun moyen de joindre ce visiteur.")}
            </Text>
            <Button label="Envoyer la réponse" icon="send" loading={envoi} disabled={!reponse.trim() || !joignable} onPress={repondre} />
            {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
            {confirmation ? <Text style={[styles.petit, { color: "#6EE7B7" }]}>{confirmation}</Text> : null}
          </View>
        </ScrollView>
      ) : null}
    </EcranSuperadmin>
  );
}

function Ligne({ libelle, valeur, onPress }: { libelle: string; valeur: string | null; onPress?: () => void }) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Text style={[styles.petit, { width: 100 }]}><Tr>{libelle}</Tr></Text>
      <Text onPress={onPress} style={[styles.valeur, onPress ? { color: colors.otelixRed } : null]}>{valeur || "—"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rang: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  pastille: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  pastilleTexte: { fontFamily: fonts.interBold, fontSize: 11 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 19 },
  bloc: { gap: 8, padding: 14, borderRadius: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  blocTitre: { color: colors.white60, fontFamily: fonts.interBold, fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase" },
  texte: { color: colors.white, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20 },
  avatar: { width: 48, height: 48, borderRadius: 24, overflow: "hidden", backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 15 },
  valeur: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 12 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  reponse: { gap: 4, padding: 12, borderRadius: 12, backgroundColor: "rgba(16,185,129,0.1)", borderWidth: 1, borderColor: "rgba(16,185,129,0.3)" },
  champ: { minHeight: 110, textAlignVertical: "top", padding: 12, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white15, color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
  erreur: { color: "#f87171", fontFamily: fonts.inter, fontSize: 12 },
});
