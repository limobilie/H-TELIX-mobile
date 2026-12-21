import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FlatList, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { majProblemeInscriptionSA, useProblemesInscriptionSA, type ProblemeInscriptionSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const STATUTS = { nouveau: "Nouveau", en_cours: "En cours", resolu: "Résolu", ignore: "Ignoré" } as const;
const PRIORITES = { basse: "Basse", normale: "Normale", haute: "Haute", urgente: "Urgente" } as const;
type FiltreStatut = "Tous" | keyof typeof STATUTS;
type FiltreType = "Tous" | "client" | "commercial" | "hotel";

/** Aides à l'inscription — portage de web/app/superadmin/aides. */
export default function SuperadminAides() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const [statut, setStatut] = useState<FiltreStatut>("nouveau");
  const [type, setType] = useState<FiltreType>("Tous");
  const q = useProblemesInscriptionSA(statut, type);
  const [choisi, setChoisi] = useState<ProblemeInscriptionSA | null>(null);
  const [note, setNote] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const liste = q.data ?? [];

  const appliquer = (maj: ProblemeInscriptionSA) => {
    setChoisi((c) => (c?.id === maj.id ? maj : c));
    qc.invalidateQueries({ queryKey: ["superadmin", "aides"] });
  };

  const ouvrir = async (p: ProblemeInscriptionSA) => {
    setChoisi(p);
    setNote(p.admin_note ?? "");
    if (!p.superadmin_seen_at) {
      try {
        const r = await majProblemeInscriptionSA(p.id, { seen: true });
        appliquer(r.issue);
      } catch {
        /* marquage « vu » non bloquant */
      }
    }
  };

  const modifier = async (changes: Record<string, string>) => {
    if (!choisi) return;
    setEnvoi(true);
    try {
      const r = await majProblemeInscriptionSA(choisi.id, changes);
      appliquer(r.issue);
      setNote(r.issue.admin_note ?? "");
    } catch (e) {
      alerte("Erreur", e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoi(false);
    }
  };

  const stats = [
    { libelle: "Nouveaux", valeur: liste.filter((i) => i.status === "nouveau").length, fond: colors.otelixRed },
    { libelle: "Urgents", valeur: liste.filter((i) => i.priority === "urgente").length, fond: "#C2650F" },
    { libelle: "En cours", valeur: liste.filter((i) => i.status === "en_cours").length, fond: "#3B6FD9" },
    { libelle: "Total", valeur: liste.length, fond: "#10B981" },
  ];

  return (
    <EcranSuperadmin titre="Aides" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={liste}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 32 }}
        refreshing={q.isRefetching}
        onRefresh={() => { q.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 4 }}>
            <View>
              <Text style={styles.h1}><Tr>{"Aides à l'inscription"}</Tr></Text>
              <Text style={styles.petit}><Tr>{"Problèmes rencontrés par les utilisateurs pendant leur inscription."}</Tr></Text>
            </View>
            <View style={styles.grille}>
              {stats.map((s) => (
                <View key={s.libelle} style={[styles.stat, { backgroundColor: s.fond }]}>
                  <Text style={styles.statValeur}>{s.valeur}</Text>
                  <Text style={styles.statLibelle}>{T(s.libelle)}</Text>
                </View>
              ))}
            </View>
            <Puces
              valeur={statut}
              onChange={setStatut}
              options={[{ cle: "Tous" as const, libelle: "Tous les statuts" }, ...(Object.keys(STATUTS) as (keyof typeof STATUTS)[]).map((k) => ({ cle: k, libelle: STATUTS[k] }))]}
            />
            <Puces
              valeur={type}
              onChange={setType}
              options={[
                { cle: "Tous" as const, libelle: "Tous les profils" },
                { cle: "client" as const, libelle: "Client" },
                { cle: "commercial" as const, libelle: "Commercial" },
                { cle: "hotel" as const, libelle: "Hôtel" },
              ]}
            />
            <Text style={styles.compte}>{liste.length} {T("problème(s)")}</Text>
          </View>
        }
        ListEmptyComponent={<Text style={[styles.petit, { textAlign: "center", paddingVertical: 30 }]}><Tr>{"Aucun problème trouvé."}</Tr></Text>}
        renderItem={({ item: i }) => (
          <Pressable onPress={() => ouvrir(i)} style={({ pressed }) => [styles.ligne, pressed && { opacity: 0.7 }]}>
            <View style={styles.entre}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                {!i.superadmin_seen_at ? <View style={styles.nonLu} /> : null}
                <Text style={styles.titre} numberOfLines={1}>{i.issue_type}</Text>
              </View>
              <Text style={styles.petit}>{T(STATUTS[i.status])}</Text>
            </View>
            <Text style={styles.petit}>{i.user_type}</Text>
            <Text style={styles.petit} numberOfLines={1}>
              {i.telephone ?? T("Téléphone non renseigné")} · {i.email ?? T("Email non renseigné")}
            </Text>
            <Text style={styles.petit}>{new Date(i.created_at).toLocaleString("fr-FR")}</Text>
          </Pressable>
        )}
      />

      <Sheet visible={Boolean(choisi)} onClose={() => setChoisi(null)} title={choisi?.issue_type ?? ""} subtitle={choisi?.user_type} icon="support">
        {choisi ? (
          <View style={{ gap: 12 }}>
            <Text style={styles.priorite}>{T(PRIORITES[choisi.priority])}</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Contact libelle="Téléphone" valeur={choisi.telephone} lien={choisi.telephone ? `tel:${choisi.telephone}` : null} />
              <Contact libelle="Email" valeur={choisi.email} lien={choisi.email ? `mailto:${choisi.email}` : null} />
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.petit}><Tr>{"Étape"}</Tr></Text>
                <Text style={styles.titre}>{choisi.step}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.petit}><Tr>{"Date"}</Tr></Text>
                <Text style={styles.texte}>{new Date(choisi.created_at).toLocaleString("fr-FR")}</Text>
              </View>
            </View>
            <Text style={styles.message} selectable>{choisi.message}</Text>
            {choisi.technical_details ? (
              <ScrollView horizontal style={styles.technique}>
                <Text style={styles.code} selectable>{JSON.stringify(choisi.technical_details, null, 2)}</Text>
              </ScrollView>
            ) : null}
            <Text style={styles.titre}><Tr>{"Statut"}</Tr></Text>
            <Puces
              valeur={choisi.status}
              onChange={(v) => { if (!envoi) modifier({ status: v }); }}
              options={(Object.keys(STATUTS) as (keyof typeof STATUTS)[]).map((k) => ({ cle: k, libelle: STATUTS[k] }))}
            />
            <Text style={styles.titre}><Tr>{"Priorité"}</Tr></Text>
            <Puces
              valeur={choisi.priority}
              onChange={(v) => { if (!envoi) modifier({ priority: v }); }}
              options={(Object.keys(PRIORITES) as (keyof typeof PRIORITES)[]).map((k) => ({ cle: k, libelle: PRIORITES[k] }))}
            />
            <TextInput
              value={note}
              onChangeText={setNote}
              multiline
              placeholder={T("Note interne...")}
              placeholderTextColor={colors.white50}
              style={styles.note}
            />
            <Button label={T("Enregistrer la note")} loading={envoi} onPress={() => modifier({ admin_note: note })} />
          </View>
        ) : null}
      </Sheet>
    </EcranSuperadmin>
  );
}

function Contact({ libelle, valeur, lien }: { libelle: string; valeur: string | null; lien: string | null }) {
  const { T } = useT();
  return (
    <Pressable disabled={!lien} onPress={() => lien && Linking.openURL(lien).catch(() => {})} style={styles.contact}>
      <Text style={styles.petit}>{T(libelle)}</Text>
      <Text style={[styles.titre, !valeur && { color: colors.white50, fontFamily: fonts.inter }]} numberOfLines={1}>{valeur ?? T("Non renseigné")}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  petit: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  texte: { color: colors.white, fontFamily: fonts.inter, fontSize: 12 },
  titre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  compte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { flexGrow: 1, flexBasis: "45%", padding: 14, borderRadius: 16 },
  statValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26 },
  statLibelle: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
  ligne: { gap: 3, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(16,18,26,0.85)" },
  nonLu: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.otelixRed },
  priorite: { alignSelf: "flex-start", color: colors.otelixRed, fontFamily: fonts.interSemiBold, fontSize: 11, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(229,0,10,0.12)", overflow: "hidden" },
  contact: { flex: 1, gap: 2, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.white10 },
  message: { color: colors.white, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19, padding: 12, borderRadius: 12, backgroundColor: colors.white08 },
  technique: { maxHeight: 200, borderRadius: 12, backgroundColor: "#111113", padding: 12 },
  code: { color: colors.white70, fontSize: 11, fontFamily: fonts.inter },
  note: { minHeight: 90, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.white15, color: colors.white, fontFamily: fonts.inter, fontSize: 13, textAlignVertical: "top" },
});
