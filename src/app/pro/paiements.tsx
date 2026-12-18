import { useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Field } from "@/components/ui/Field";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro, type StatutReservation } from "@/hooks/pro";
import { usePaiements } from "@/hooks/pro-finances";
import { dateCourte, fcfa } from "@/lib/format";
import { colors, fonts } from "@/theme";

const STATUTS: Partial<Record<StatutReservation, { libelle: string; couleur: string }>> = {
  confirmee: { libelle: "Confirmée", couleur: colors.success },
  check_in: { libelle: "Check-in", couleur: "#3B82F6" },
  check_out: { libelle: "Check-out", couleur: colors.white50 },
  en_attente: { libelle: "En attente", couleur: colors.otelixRed },
  annulee: { libelle: "Annulée", couleur: "#EF4444" },
};

/** Paiements (web/app/admin/paiements) : suivi des encaissements. */
export default function PaiementsScreen() {
  const insets = useSafeAreaInsets();
  const { chargement, hotelId } = useHotelPro();
  const pai = usePaiements(hotelId);
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<StatutReservation | "tous">("tous");
  const resas = useMemo(() => pai.data?.reservations ?? [], [pai.data]);
  const client = (id: string | null) => pai.data?.clients.find((c) => c.id === id);

  // Même règles que le site : payées = montant > 0 et non annulées.
  const maintenant = new Date();
  const memeMois = (iso: string) => { const d = new Date(iso); return d.getMonth() === maintenant.getMonth() && d.getFullYear() === maintenant.getFullYear(); };
  const memeJour = (iso: string) => memeMois(iso) && new Date(iso).getDate() === maintenant.getDate();
  const payees = resas.filter((r) => r.montant_total > 0 && r.statut !== "annulee");
  const somme = (l: typeof payees) => l.reduce((s, r) => s + r.montant_total, 0);

  const liste = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return resas
      .filter((r) => r.montant_total > 0)
      .filter((r) => filtre === "tous" || r.statut === filtre)
      .filter((r) => {
        if (!q) return true;
        const c = pai.data?.clients.find((x) => x.id === r.client_id);
        return `${c?.nom ?? ""} ${c?.prenom ?? ""}`.toLowerCase().includes(q) || r.id.toLowerCase().includes(q);
      });
  }, [resas, filtre, recherche, pai.data]);

  return (
    <EcranHotel
      titre="Paiements"
      chargement={chargement || (Boolean(hotelId) && pai.isLoading)}
      hotelId={hotelId}
      erreur={pai.isError}
      onReessayer={() => { pai.refetch(); }}
    >
      <FlatList
        data={liste}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        refreshing={pai.isRefetching}
        onRefresh={() => { pai.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <View style={styles.kpis}>
              <Kpi libelle="CA total" valeur={fcfa(somme(payees))} couleur={colors.success} />
              <Kpi libelle="CA ce mois" valeur={fcfa(somme(payees.filter((r) => memeMois(r.created_at))))} />
            </View>
            <View style={styles.kpis}>
              <Kpi libelle="CA aujourd'hui" valeur={fcfa(somme(payees.filter((r) => memeJour(r.created_at))))} couleur="#D4AF37" />
              <Kpi libelle="Clients en ce moment" valeur={String(resas.filter((r) => r.statut === "check_in").length)} />
            </View>
            <Field label="Rechercher…" value={recherche} onChangeText={setRecherche} autoCapitalize="none" />
            <Puces
              valeur={filtre}
              onChange={setFiltre}
              options={[
                { cle: "tous" as const, libelle: "Tous" },
                { cle: "check_in" as const, libelle: "Check-in" },
                { cle: "confirmee" as const, libelle: "Confirmées" },
                { cle: "check_out" as const, libelle: "Check-out" },
              ]}
            />
          </View>
        }
        ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{recherche ? "Aucun résultat" : "Aucune transaction"}</Tr></Text>}
        renderItem={({ item: r }) => {
          const s = STATUTS[r.statut] ?? { libelle: r.statut, couleur: colors.white50 };
          const c = client(r.client_id);
          return (
            <View style={stylesPro.carte}>
              <View style={stylesPro.ligne}>
                <Text style={styles.reference}>{r.id.slice(0, 8).toUpperCase()}</Text>
                <Pastille libelle={s.libelle} couleur={s.couleur} />
              </View>
              <Text style={stylesPro.titre}>{c ? `${c.prenom} ${c.nom}`.trim() : "—"}</Text>
              <View style={stylesPro.ligne}>
                <Text style={stylesPro.petit}>
                  {dateCourte(r.date_arrivee)} → {dateCourte(r.date_depart)}{r.nb_nuits ? ` · ${r.nb_nuits}n` : ""}
                </Text>
                <Text style={stylesPro.titre}>{fcfa(r.montant_total)}</Text>
              </View>
            </View>
          );
        }}
      />
    </EcranHotel>
  );
}

function Kpi({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={stylesPro.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 2 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 18 },
  reference: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 13 },
});
