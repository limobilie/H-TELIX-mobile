import { useMemo, useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BarreRecherche, BoutonAction, EcranComptable, EnteteCompta, PastilleCompta, stylesCompta, Vide } from "@/components/comptable/Commun";
import { Puces } from "@/components/pro/Commun";
import { useLogsSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { partagerCsv } from "@/lib/csv";
import { dateHeureFr, NIVEAU_LOG } from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

/** Logs — piste d'audit financière (web/app/comptable/(protege)/logs). */
export default function ComptableLogs() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useLogsSA();
  const [recherche, setRecherche] = useState("");
  const [niveau, setNiveau] = useState("tous");

  const filtres = useMemo(() => {
    const r = recherche.trim().toLowerCase();
    return (q.data?.systemLogs ?? [])
      .filter((l) => niveau === "tous" || l.level === niveau)
      .filter((l) => !r || l.action.toLowerCase().includes(r) || l.detail.toLowerCase().includes(r) || l.actor_name.toLowerCase().includes(r));
  }, [q.data, recherche, niveau]);

  const exporter = () =>
    partagerCsv("logs-financiers", [
      ["Date", "Acteur", "Action", "Détail", "Niveau"],
      ...filtres.map((l) => [dateHeureFr(l.created_at), l.actor_name, l.action, l.detail, T(NIVEAU_LOG[l.level]?.libelle ?? l.level)]),
    ]).catch(() => alerte("Export impossible"));

  return (
    <EcranComptable titre="Logs" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={filtres}
        keyExtractor={(l) => l.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 6 }}>
            <EnteteCompta titre="Logs" sous="Piste d'audit des actions financières — paiements, renouvellements, commissions, reçus." />
            <BarreRecherche valeur={recherche} onChange={setRecherche} placeholder="Rechercher…" />
            <Puces
              valeur={niveau}
              onChange={setNiveau}
              options={[{ cle: "tous", libelle: "Tous niveaux" }, ...Object.entries(NIVEAU_LOG).map(([cle, m]) => ({ cle, libelle: m.libelle }))]}
            />
            <View style={stylesCompta.entre}>
              <Text style={stylesCompta.nom}>{filtres.length} {T("évènement(s)")}</Text>
              <BoutonAction libelle="Exporter CSV" icone="download" onPress={exporter} desactive={filtres.length === 0} />
            </View>
          </View>
        }
        ListEmptyComponent={<Vide texte="Aucun évènement trouvé." />}
        renderItem={({ item: l }) => {
          const m = NIVEAU_LOG[l.level] ?? { libelle: l.level, couleur: colors.white60 };
          return (
            <View style={stylesCompta.carte}>
              <View style={stylesCompta.entre}>
                <Text style={[stylesCompta.nom, { flex: 1 }]} numberOfLines={2}>{l.action}</Text>
                <PastilleCompta libelle={m.libelle} couleur={m.couleur} />
              </View>
              <Text style={stylesCompta.detail}>{l.detail}</Text>
              <Text style={stylesCompta.ref}>{dateHeureFr(l.created_at)} · {l.actor_name}</Text>
            </View>
          );
        }}
      />
    </EcranComptable>
  );
}
