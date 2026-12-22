import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoutonAction, EcranComptable, EnteteCompta, PastilleCompta, stylesCompta, Vide } from "@/components/comptable/Commun";
import { Barres, CarteSA } from "@/components/superadmin/Commun";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { marquerCommissionPayeeSA, useCommerciauxSA, type CommercialSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { ApiError } from "@/lib/api";
import { partagerCsv } from "@/lib/csv";
import { fmt, moisCle, ROUGE, TEAL } from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

const libelleMois = (decalage: number) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - decalage);
  return d.toLocaleDateString("fr-FR", { month: "short" });
};

/** Commissions commerciales — portage de web/app/comptable/(protege)/commerciaux. */
export default function ComptableCommerciaux() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useCommerciauxSA();
  const [enCours, setEnCours] = useState<string | null>(null);
  const [historique, setHistorique] = useState<CommercialSA | null>(null);

  const mois = moisCle();
  const moisPrecedent = moisCle(1);
  const commissions = useMemo(() => q.data?.commissions ?? [], [q.data]);
  const paiements = useMemo(() => q.data?.paiements ?? [], [q.data]);

  const lignes = useMemo(
    () =>
      (q.data?.commerciaux ?? [])
        .map((c) => {
          const gains = commissions.filter((k) => k.commercial_id === c.id && k.mois === mois).reduce((s, k) => s + k.montant_fcfa, 0);
          const avant = commissions.filter((k) => k.commercial_id === c.id && k.mois === moisPrecedent).reduce((s, k) => s + k.montant_fcfa, 0);
          return {
            c,
            gains,
            evolution: avant > 0 ? Math.round(((gains - avant) / avant) * 100) : null,
            paye: paiements.some((p) => p.commercial_id === c.id && p.mois === mois),
          };
        })
        .filter((l) => l.gains > 0)
        .sort((a, b) => b.gains - a.gains),
    [q.data, commissions, paiements, mois, moisPrecedent],
  );
  const total = lignes.reduce((s, l) => s + l.gains, 0);
  const top = lignes.slice(0, 8);

  const historique12 = useMemo(() => {
    if (!historique) return [];
    return Array.from({ length: 12 }, (_, i) => {
      const d = 11 - i;
      const cle = moisCle(d);
      return {
        libelle: libelleMois(d),
        montant: commissions.filter((k) => k.commercial_id === historique.id && k.mois === cle).reduce((s, k) => s + k.montant_fcfa, 0),
        paye: paiements.some((p) => p.commercial_id === historique.id && p.mois === cle),
      };
    });
  }, [historique, commissions, paiements]);

  const marquer = async (id: string, montant: number) => {
    setEnCours(id);
    try {
      await marquerCommissionPayeeSA(id, mois, montant);
      await qc.invalidateQueries({ queryKey: ["superadmin", "commerciaux"] });
    } catch (e) {
      alerte("Échec", e instanceof ApiError && e.status > 0 ? e.message : undefined);
    } finally {
      setEnCours(null);
    }
  };

  const exporter = () =>
    partagerCsv("commissions-commerciales", [
      ["Nom", "Téléphone", "Opérateur", "Montant FCFA", "Statut"],
      ...lignes.map((l) => [`${l.c.prenom} ${l.c.nom}`, l.c.telephone ?? "", l.c.operateur_paiement ?? "", l.gains, l.paye ? T("Payé") : T("À payer")]),
    ]).catch(() => alerte("Export impossible"));

  return (
    <EcranComptable titre="Commissions commerciales" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <EnteteCompta titre="Commissions commerciales" sous={T("Ce mois-ci — {total} FCFA de commissions au total.", { total: fmt(total) })} />

        {top.length > 0 ? (
          <CarteSA titre="Générées vs payées (top 8 du mois)">
            <Barres
              categories={top.map((l) => l.c.prenom)}
              series={[
                { cle: "generees", libelle: "Générées", couleur: TEAL, valeurs: top.map((l) => l.gains) },
                { cle: "payees", libelle: "Payées", couleur: ROUGE, valeurs: top.map((l) => (l.paye ? l.gains : 0)) },
              ]}
            />
          </CarteSA>
        ) : null}

        <CarteSA
          titre={`${lignes.length} ${T("commercial(aux) à payer")}`}
          action={lignes.length > 0 ? <BoutonAction libelle="Exporter CSV" icone="download" onPress={exporter} /> : undefined}
        >
          {lignes.length === 0 ? (
            <Vide texte="Aucune commission à verser ce mois-ci." />
          ) : (
            lignes.map((l) => (
              <View key={l.c.id} style={[stylesCompta.ligne, { alignItems: "flex-start" }]}>
                <Pressable onPress={() => setHistorique(l.c)} style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={stylesCompta.nom} numberOfLines={1}>{l.c.prenom} {l.c.nom}</Text>
                  <Text style={stylesCompta.detail}>{l.c.telephone ?? "—"} · {l.c.operateur_paiement ?? "—"}</Text>
                  {l.evolution === null ? (
                    <Text style={stylesCompta.ref}>—</Text>
                  ) : (
                    <View style={stylesCompta.rang}>
                      <Icon name={l.evolution >= 0 ? "trending-up" : "trending-down"} size={14} color={l.evolution >= 0 ? "#10B981" : colors.error} />
                      <Text style={[stylesCompta.detail, { color: l.evolution >= 0 ? "#10B981" : colors.error }]}>{l.evolution >= 0 ? "+" : ""}{l.evolution}%</Text>
                    </View>
                  )}
                </Pressable>
                <View style={{ alignItems: "flex-end", gap: 6 }}>
                  <Text style={stylesCompta.montant}>{fmt(l.gains)} FCFA</Text>
                  <PastilleCompta libelle={l.paye ? "Payé" : "À payer"} couleur={l.paye ? "#10B981" : "#5B8DEF"} />
                  {!l.paye ? <BoutonAction libelle="Marquer payé" couleur="#10B981" occupe={enCours === l.c.id} onPress={() => marquer(l.c.id, l.gains)} /> : null}
                </View>
              </View>
            ))
          )}
        </CarteSA>
      </ScrollView>

      <Sheet
        visible={Boolean(historique)}
        onClose={() => setHistorique(null)}
        title={historique ? `${historique.prenom} ${historique.nom}` : ""}
        subtitle="Historique des commissions — 12 mois"
        icon="history"
      >
        <View style={{ gap: 6 }}>
          {historique12.map((m, i) => (
            <View key={i} style={stylesCompta.entre}>
              <Text style={[stylesCompta.nom, { textTransform: "capitalize" }]}>{m.libelle}</Text>
              <View style={stylesCompta.rang}>
                <Text style={stylesCompta.montant}>{m.montant > 0 ? `${fmt(m.montant)} FCFA` : "—"}</Text>
                {m.montant > 0 ? <PastilleCompta libelle={m.paye ? "Payé" : "À payer"} couleur={m.paye ? "#10B981" : "#5B8DEF"} /> : null}
              </View>
            </View>
          ))}
        </View>
      </Sheet>
    </EcranComptable>
  );
}
