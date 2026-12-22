import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarteKpi, EcranComptable, PastilleCompta, RangKpi, stylesCompta, Vide } from "@/components/comptable/Commun";
import { CarteSA } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Message } from "@/components/ui/States";
import { useAnalytiquesSA, usePaiementsSA } from "@/hooks/superadmin";
import { ApiError, apiPartagerPdf } from "@/lib/api";
import { dateFr, fmt, joursDepuis, METHODE_FINANCE, STATUT_RESA_FINANCE } from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

/** Fiche financière d'un hôtel — portage de web/app/comptable/(protege)/hotels/[id]. */
export default function ComptableFicheHotel() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const paiements = usePaiementsSA();
  const analytiques = useAnalytiquesSA();
  const [pdf, setPdf] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const hotel = useMemo(() => (paiements.data?.hotels ?? []).find((h) => h.id === id) ?? null, [paiements.data, id]);
  const reservations = useMemo(() => (paiements.data?.reservations ?? []).filter((r) => r.hotel_id === id), [paiements.data, id]);
  const abonnements = useMemo(
    () => (analytiques.data?.abonnements ?? []).filter((a) => a.hotel_id === id).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [analytiques.data, id],
  );
  const prix = useMemo(() => new Map((paiements.data?.plansConfig ?? []).map((p) => [p.id, p.prix_mensuel])), [paiements.data]);

  const recu = async () => {
    if (!hotel) return;
    setPdf(true);
    setErreur(null);
    try {
      await apiPartagerPdf("/api/finance/recu", { type: "abonnement", id: hotel.id }, `recu-${hotel.nom}`);
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec de la génération du reçu."));
    } finally {
      setPdf(false);
    }
  };

  const enRetard = hotel?.statut_abonnement === "suspendu";
  const montantDu = hotel && enRetard ? prix.get(hotel.plan?.toLowerCase()) ?? 0 : 0;
  const totalPaye = reservations.filter((r) => r.statut_paiement === "paye").reduce((s, r) => s + r.montant_total, 0);
  const etat = enRetard ? { libelle: "En retard", couleur: colors.error } : hotel?.statut_abonnement === "essai" ? { libelle: "Essai", couleur: "#5B8DEF" } : { libelle: "Actif", couleur: "#10B981" };

  return (
    <EcranComptable
      titre={hotel?.nom ?? "Fiche hôtel"}
      chargement={paiements.isLoading || analytiques.isLoading}
      erreur={paiements.error ?? analytiques.error}
      onReessayer={() => { paiements.refetch(); analytiques.refetch(); }}
    >
      {!hotel ? (
        <Message icon="apartment" title="Hôtel introuvable." />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={paiements.isRefetching} onRefresh={() => { paiements.refetch(); analytiques.refetch(); }} tintColor={colors.white} />}
        >
          <View style={stylesCompta.entre}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[stylesCompta.section, { fontSize: 22 }]} numberOfLines={2}>{hotel.nom}</Text>
              <Text style={stylesCompta.detail}>{T("Plan")} {hotel.plan} · {hotel.pays}</Text>
            </View>
            <PastilleCompta libelle={etat.libelle} couleur={etat.couleur} />
          </View>

          <RangKpi>
            <CarteKpi libelle="Total encaissé (réservations)" valeur={`${fmt(totalPaye)} FCFA`} couleurValeur="#10B981" />
            <CarteKpi
              libelle="Solde dû"
              valeur={`${fmt(montantDu)} FCFA`}
              couleurValeur={enRetard ? colors.error : colors.white}
              sous={hotel.date_expiration && enRetard ? T("En retard depuis {n} jour(s)", { n: String(joursDepuis(hotel.date_expiration)) }) : undefined}
            />
            <CarteKpi libelle="Contact" valeur={hotel.email ?? "—"} sous={hotel.telephone ?? undefined} />
          </RangKpi>

          {erreur ? <Text style={stylesCompta.erreur}>{erreur}</Text> : null}
          <Button label="Télécharger le dernier reçu" icon="receipt-long" variant="secondary" onPress={recu} loading={pdf} />

          <CarteSA titre="Historique des abonnements">
            {abonnements.length === 0 ? (
              <Vide texte="Aucun abonnement enregistré." />
            ) : (
              abonnements.map((a) => (
                <View key={a.id} style={stylesCompta.ligne}>
                  <View style={{ flex: 1 }}>
                    <Text style={[stylesCompta.nom, { textTransform: "capitalize" }]}>{a.plan}</Text>
                    <Text style={stylesCompta.detail}>{dateFr(a.created_at)}</Text>
                  </View>
                  <Text style={stylesCompta.montant}>{a.montant != null ? `${fmt(a.montant)} FCFA` : "—"}</Text>
                </View>
              ))
            )}
          </CarteSA>

          <CarteSA titre="Historique des réservations">
            {reservations.length === 0 ? (
              <Vide texte="Aucune réservation enregistrée." />
            ) : (
              reservations.map((r) => {
                const m = METHODE_FINANCE[r.moyen_paiement ?? "inconnu"] ?? { libelle: r.moyen_paiement ?? "—", couleur: colors.white60 };
                const s = STATUT_RESA_FINANCE[r.statut] ?? { libelle: r.statut, couleur: colors.white60 };
                return (
                  <View key={r.id} style={[stylesCompta.ligne, { alignItems: "flex-start" }]}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={stylesCompta.rang}>
                        <Text style={[stylesCompta.detail, { color: m.couleur }]}>{T(m.libelle)}</Text>
                        <PastilleCompta libelle={s.libelle} couleur={s.couleur} />
                        <Text style={stylesCompta.detail}>{r.canal}</Text>
                      </View>
                      <Text style={stylesCompta.ref} numberOfLines={1}>{dateFr(r.created_at)} · {r.geniuspay_reference ?? "—"}</Text>
                    </View>
                    <Text style={stylesCompta.montant}>{fmt(r.montant_total)} FCFA</Text>
                  </View>
                );
              })
            )}
          </CarteSA>
        </ScrollView>
      )}
    </EcranComptable>
  );
}
