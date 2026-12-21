import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { CATEGORIES_SIG, dateHeureSig } from "@/components/superadmin/Signalements";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useSignalementsSA } from "@/hooks/superadmin";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Filtre = "a_traiter" | "repondu" | "clos" | "tous";

/**
 * Signalements des utilisateurs — portage de web/app/superadmin/signalements :
 * demandes envoyées depuis la section « À propos » des profils.
 */
export default function SuperadminSignalements() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useSignalementsSA();
  const [filtre, setFiltre] = useState<Filtre>("a_traiter");
  const liste = useMemo(() => q.data?.signalements ?? [], [q.data]);
  const garde = (f: Filtre, statut: string) => (f === "tous" ? true : f === "a_traiter" ? statut === "nouveau" : statut === f);
  const visibles = liste.filter((s) => garde(filtre, s.statut));
  const compte = (f: Filtre) => liste.filter((s) => garde(f, s.statut)).length;

  return (
    <EcranSuperadmin titre="Signalements" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <View>
          <Text style={styles.h1}><Tr>{"Signalements des utilisateurs"}</Tr></Text>
          <Text style={styles.sous}>
            <Tr>{"Demandes envoyées depuis la section « À propos » des profils. Votre réponse arrive dans les notifications de l'utilisateur."}</Tr>
          </Text>
        </View>
        {q.data?.avertissement ? <Text style={styles.avertissement}>{q.data.avertissement}</Text> : null}
        <Puces<Filtre>
          valeur={filtre}
          onChange={setFiltre}
          options={[
            { cle: "a_traiter", libelle: "À traiter", nombre: compte("a_traiter") },
            { cle: "repondu", libelle: "Répondus", nombre: compte("repondu") },
            { cle: "clos", libelle: "Clos", nombre: compte("clos") },
            { cle: "tous", libelle: "Tous", nombre: liste.length },
          ]}
        />
        {visibles.length === 0 ? (
          <View style={styles.vide}>
            <Icon name="inbox" size={40} color={colors.white20} />
            <Text style={styles.sous}><Tr>{"Aucun signalement ici."}</Tr></Text>
          </View>
        ) : (
          visibles.map((s) => {
            const c = CATEGORIES_SIG[s.categorie] ?? CATEGORIES_SIG.aide;
            return (
              <Pressable key={s.id} onPress={() => router.push(`/pro/superadmin/signalement/${s.id}` as never)} style={styles.carte}>
                <View style={styles.entre}>
                  <View style={[styles.pastille, { backgroundColor: `${c.couleur}22`, borderColor: `${c.couleur}55` }]}>
                    <Icon name={c.icone} size={13} color={c.couleur} />
                    <Text style={[styles.pastilleTexte, { color: c.couleur }]}>{T(c.libelle)}</Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    {s.nonLu ? <View style={styles.point} accessibilityLabel={T("Non lu")} /> : null}
                    <Text style={styles.date}>{dateHeureSig(s.createdAt)}</Text>
                  </View>
                </View>
                <Text style={styles.question} numberOfLines={1}>{s.question}</Text>
                <Text style={styles.sous} numberOfLines={1}>
                  {s.auteur.nom || s.auteur.email || T("Visiteur")}
                  {s.reponses.length > 0 ? ` · ${s.reponses.length} ${T("réponse(s)")}` : ""}
                </Text>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </EcranSuperadmin>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  avertissement: { padding: 12, borderRadius: 12, color: "#FCD34D", backgroundColor: "rgba(245,158,11,0.1)", borderWidth: 1, borderColor: "rgba(245,158,11,0.3)", fontFamily: fonts.inter, fontSize: 13 },
  vide: { alignItems: "center", gap: 8, padding: 32, borderRadius: 18, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  carte: { gap: 6, padding: 14, borderRadius: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pastille: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  pastilleTexte: { fontFamily: fonts.interBold, fontSize: 11 },
  point: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.otelixRed },
  date: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  question: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
});
