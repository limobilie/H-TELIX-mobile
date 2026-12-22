import { useMemo } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoutonAction, CarteKpi, EcranComptable, EnteteCompta, ouvrirHotelComptable, PastilleCompta, RangKpi, stylesCompta, Vide } from "@/components/comptable/Commun";
import { FONDS_STATS } from "@/components/gestion/Commun";
import { CarteSA } from "@/components/superadmin/Commun";
import { usePaiementsSA, type HotelPaiementSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { partagerCsv } from "@/lib/csv";
import { dateFr, fmt, joursAvant, joursDepuis } from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

const TRANCHES = [
  { id: "0-30", libelle: "0–30 jours", min: 0, max: 30, couleur: "#C2650F" },
  { id: "31-60", libelle: "31–60 jours", min: 31, max: 60, couleur: "#E5000A" },
  { id: "61-90", libelle: "61–90 jours", min: 61, max: 90, couleur: "#B02020" },
  { id: "90+", libelle: "+90 jours", min: 91, max: Infinity, couleur: "#7A1414" },
] as const;

type Creance = HotelPaiementSA & { montantDu: number; jours: number };

/** Créances — portage de web/app/comptable/(protege)/creances. */
export default function ComptableCreances() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = usePaiementsSA();

  const { enRetard, bientot, vieillissement, total } = useMemo(() => {
    const hotels = q.data?.hotels ?? [];
    const prix = new Map((q.data?.plansConfig ?? []).map((p) => [p.id, p.prix_mensuel]));
    const du = (h: HotelPaiementSA) => prix.get(h.plan?.toLowerCase()) ?? 0;
    const retard: Creance[] = hotels
      .filter((h) => h.statut_abonnement === "suspendu")
      .map((h) => ({ ...h, montantDu: du(h), jours: h.date_expiration ? joursDepuis(h.date_expiration) : 0 }))
      .sort((a, b) => b.jours - a.jours);
    const proche: Creance[] = hotels
      .filter((h) => h.statut_abonnement === "actif" && h.date_expiration && joursAvant(h.date_expiration) <= 7 && joursAvant(h.date_expiration) > 0)
      .map((h) => ({ ...h, montantDu: du(h), jours: h.date_expiration ? joursAvant(h.date_expiration) : 0 }))
      .sort((a, b) => a.jours - b.jours);
    return {
      enRetard: retard,
      bientot: proche,
      total: retard.reduce((s, h) => s + h.montantDu, 0),
      vieillissement: TRANCHES.map((t) => {
        const l = retard.filter((h) => h.jours >= t.min && h.jours <= t.max);
        return { ...t, nombre: l.length, total: l.reduce((s, h) => s + h.montantDu, 0) };
      }),
    };
  }, [q.data]);

  const relancer = (h: Creance) => {
    if (!h.email) return;
    const sujet = encodeURIComponent(`OTELIX — Abonnement en retard de paiement (${h.jours} jours)`);
    const corps = encodeURIComponent(
      `Bonjour,\n\nNous vous informons que l'abonnement OTELIX de ${h.nom} (plan ${h.plan}) est en retard de paiement depuis ${h.jours} jour(s) (échéance du ${h.date_expiration ? dateFr(h.date_expiration) : "—"}).\n\nMontant dû : ${fmt(h.montantDu)} FCFA.\n\nMerci de régulariser votre abonnement dans les meilleurs délais pour retrouver un accès complet à votre espace de gestion.\n\nCordialement,\nL'équipe OTELIX`,
    );
    Linking.openURL(`mailto:${h.email}?subject=${sujet}&body=${corps}`).catch(() => alerte("Aucune application e-mail disponible"));
  };

  const exporter = () =>
    partagerCsv("creances-hotels", [
      ["Hôtel", "Plan", "Montant dû FCFA", "Jours de retard", "Expiré le", "Email", "Téléphone"],
      ...enRetard.map((h) => [h.nom, h.plan, h.montantDu, h.jours, h.date_expiration ? dateFr(h.date_expiration) : "", h.email ?? "", h.telephone ?? ""]),
    ]).catch(() => alerte("Export impossible"));

  const maxTranche = Math.max(1, ...vieillissement.map((t) => t.total));

  return (
    <EcranComptable titre="Créances" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <EnteteCompta titre="Créances" sous="Hôtels en retard de paiement d'abonnement, à relancer en priorité." />
        <RangKpi>
          <CarteKpi libelle="Total en retard" valeur={`${fmt(total)} FCFA`} fond={FONDS_STATS.rouge} />
          <CarteKpi libelle="Hôtel(s) en retard" valeur={String(enRetard.length)} fond={FONDS_STATS.noir} />
        </RangKpi>

        {enRetard.length > 0 ? (
          <CarteSA titre="Vieillissement des créances">
            {vieillissement.map((t) => (
              <View key={t.id} style={{ gap: 4 }}>
                <View style={stylesCompta.entre}>
                  <View style={styles.rang}>
                    <View style={[styles.point, { backgroundColor: t.couleur }]} />
                    <Text style={stylesCompta.nom}>{T(t.libelle)}</Text>
                    <Text style={stylesCompta.detail}>· {t.nombre}</Text>
                  </View>
                  <Text style={[stylesCompta.montant, { color: colors.error }]}>{fmt(t.total)} FCFA</Text>
                </View>
                <View style={styles.fond}>
                  <View style={[styles.barre, { width: `${(t.total / maxTranche) * 100}%`, backgroundColor: t.couleur }]} />
                </View>
              </View>
            ))}
          </CarteSA>
        ) : null}

        <CarteSA
          titre={`${enRetard.length} ${T("en retard")}`}
          action={enRetard.length > 0 ? <BoutonAction libelle="Exporter CSV" icone="download" onPress={exporter} /> : undefined}
        >
          {enRetard.length === 0 ? (
            <Vide texte="Aucun hôtel en retard de paiement." />
          ) : (
            enRetard.map((h) => (
              <View key={h.id} style={[stylesCompta.ligne, { alignItems: "flex-start" }]}>
                <Pressable onPress={() => ouvrirHotelComptable(h.id)} style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={stylesCompta.nom} numberOfLines={1}>{h.nom}</Text>
                  <Text style={stylesCompta.detail}>{h.plan} · {T("Expiré le")} {h.date_expiration ? dateFr(h.date_expiration) : "—"}</Text>
                  <Text style={stylesCompta.ref} numberOfLines={1}>{[h.email, h.telephone].filter(Boolean).join(" · ") || "—"}</Text>
                </Pressable>
                <View style={{ alignItems: "flex-end", gap: 6 }}>
                  <Text style={[stylesCompta.montant, { color: colors.error }]}>{fmt(h.montantDu)} FCFA</Text>
                  <PastilleCompta libelle={`${h.jours} ${T(h.jours > 1 ? "jours" : "jour")}`} couleur={colors.error} />
                  <BoutonAction libelle="Relance" icone="mail" onPress={() => relancer(h)} desactive={!h.email} />
                </View>
              </View>
            ))
          )}
        </CarteSA>

        {bientot.length > 0 ? (
          <CarteSA titre={`${bientot.length} ${T("expire(nt) dans moins de 7 jours")}`}>
            {bientot.map((h) => (
              <Pressable key={h.id} onPress={() => ouvrirHotelComptable(h.id)} style={stylesCompta.ligne}>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={stylesCompta.nom} numberOfLines={1}>{h.nom}</Text>
                  <Text style={stylesCompta.ref} numberOfLines={1}>{[h.plan, h.email, h.telephone].filter(Boolean).join(" · ")}</Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <Text style={stylesCompta.montant}>{fmt(h.montantDu)} FCFA</Text>
                  <PastilleCompta libelle={`${h.jours} ${T(h.jours > 1 ? "jours" : "jour")}`} couleur="#5B8DEF" />
                </View>
              </Pressable>
            ))}
          </CarteSA>
        ) : null}
      </ScrollView>
    </EcranComptable>
  );
}

const styles = StyleSheet.create({
  rang: { flexDirection: "row", alignItems: "center", gap: 6 },
  point: { width: 10, height: 10, borderRadius: 5 },
  fond: { height: 8, borderRadius: 4, backgroundColor: colors.white08, overflow: "hidden" },
  barre: { height: "100%", borderRadius: 4 },
});
