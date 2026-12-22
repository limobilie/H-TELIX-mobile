import { useMemo, useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BarreRecherche, BoutonAction, EcranComptable, EnteteCompta, stylesCompta, Vide } from "@/components/comptable/Commun";
import { Icon } from "@/components/ui/Icon";
import { useLogsSA } from "@/hooks/superadmin";
import { ApiError, apiPartagerPdf } from "@/lib/api";
import { dateHeureFr } from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

type MetaRecu = { type: string; id: string; reference?: string };
const metaRecu = (m: Record<string, unknown> | null | undefined): MetaRecu | null =>
  m && typeof m.type === "string" && typeof m.id === "string"
    ? { type: m.type, id: m.id, reference: typeof m.reference === "string" ? m.reference : undefined }
    : null;

/** Historique des reçus — portage de web/app/comptable/(protege)/recus. */
export default function ComptableRecus() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useLogsSA();
  const [recherche, setRecherche] = useState("");
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const recus = useMemo(
    () =>
      (q.data?.systemLogs ?? [])
        .filter((l) => l.action === "Reçu PDF généré")
        .map((l) => ({ ...l, recu: metaRecu(l.meta) }))
        .filter((l): l is typeof l & { recu: MetaRecu } => l.recu !== null),
    [q.data],
  );
  const filtres = useMemo(() => {
    const r = recherche.trim().toLowerCase();
    return recus.filter((l) => !r || l.detail.toLowerCase().includes(r) || l.recu.reference?.toLowerCase().includes(r));
  }, [recus, recherche]);

  const telecharger = async (id: string, recu: MetaRecu) => {
    setEnCours(id);
    setErreur(null);
    try {
      await apiPartagerPdf("/api/finance/recu", { type: recu.type, id: recu.id }, `recu-${recu.reference ?? id}`);
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec du téléchargement."));
    } finally {
      setEnCours(null);
    }
  };

  return (
    <EcranComptable titre="Historique des reçus" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={filtres}
        keyExtractor={(l) => l.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 6 }}>
            <EnteteCompta titre="Historique des reçus" sous="Tous les reçus PDF déjà générés — retéléchargeables à tout moment." />
            <BarreRecherche valeur={recherche} onChange={setRecherche} placeholder="Rechercher une référence…" />
            {erreur ? <Text style={stylesCompta.erreur}>{erreur}</Text> : null}
            <Text style={stylesCompta.nom}>{filtres.length} {T("reçu(s)")}</Text>
          </View>
        }
        ListEmptyComponent={<Vide texte="Aucun reçu généré pour le moment." />}
        renderItem={({ item: l }) => (
          <View style={[stylesCompta.carte, { flexDirection: "row", alignItems: "center", gap: 12 }]}>
            <Icon name="receipt-long" size={20} color={colors.otelixRed} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={stylesCompta.nom} numberOfLines={2}>{l.detail}</Text>
              <Text style={stylesCompta.ref}>{dateHeureFr(l.created_at)} · {l.actor_name}</Text>
            </View>
            <BoutonAction libelle="Retélécharger" icone="download" occupe={enCours === l.id} onPress={() => telecharger(l.id, l.recu)} />
          </View>
        )}
      />
    </EcranComptable>
  );
}
