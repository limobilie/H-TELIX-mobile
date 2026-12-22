import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BarreRecherche, BoutonAction, CarteKpi, EcranComptable, EnteteCompta, ouvrirHotelComptable, PastilleCompta, RangKpi, stylesCompta, Vide,
} from "@/components/comptable/Commun";
import { FONDS_STATS } from "@/components/gestion/Commun";
import { Puces } from "@/components/pro/Commun";
import { CarteSA } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { marquerPayeSA, renouvelerAbonnementSA, usePaiementsSA, useSortantsSA, type HotelPaiementSA, type ReservationPaiementSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { ApiError, apiPartagerPdf } from "@/lib/api";
import { partagerCsv } from "@/lib/csv";
import {
  ABO_FINANCE, dateFr, dateHeureFr, fmt, METHODE_FINANCE, PAYOUT_STATUT_FINANCE, PAYOUT_TYPE_FINANCE, STATUT_RESA_FINANCE,
} from "@/lib/finance";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const MOYENS = ["wave", "orange", "moov", "virement", "cash"] as const;
const LIBELLE_MOYEN: Record<string, string> = { wave: "Wave", orange: "Orange Money", moov: "Moov Money", virement: "Virement", cash: "Espèces" };
const PAGE = 20;

type Onglet = "transactions" | "abonnements" | "sortants";
type Transaction = {
  r: ReservationPaiementSA;
  hotel: HotelPaiementSA | undefined;
  hotelNom: string;
  methode: string;
  reference: string;
};
const messageErreur = (e: unknown, defaut: string) => (e instanceof ApiError && e.status > 0 ? e.message : defaut);

/**
 * Paiements & Abonnements comptable — portage de web/app/comptable/(protege)/paiements.
 * Consultation et rapprochement : marquer payé, renouvellements, reçus PDF.
 * Les virements réels et la gestion des comptes hôtels restent au superadmin.
 */
export default function ComptablePaiements() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = usePaiementsSA();
  const sortants = useSortantsSA();
  const [onglet, setOnglet] = useState<Onglet>("transactions");
  const [filtreHotel, setFiltreHotel] = useState("");
  const [nbTrans, setNbTrans] = useState(PAGE);
  const [nbAbo, setNbAbo] = useState(PAGE);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [lot, setLot] = useState(false);
  const [detail, setDetail] = useState<Transaction | null>(null);
  const [renouvel, setRenouvel] = useState<HotelPaiementSA | null>(null);

  const hotels = useMemo(() => q.data?.hotels ?? [], [q.data]);
  const prix = useMemo(() => new Map((q.data?.plansConfig ?? []).map((p) => [p.id, p.prix_mensuel])), [q.data]);

  const transactions: Transaction[] = useMemo(() => {
    const parId = new Map(hotels.map((h) => [h.id, h]));
    return (q.data?.reservations ?? []).map((r) => {
      const h = parId.get(r.hotel_id);
      return {
        r,
        hotel: h,
        hotelNom: h?.nom ?? "Hôtel inconnu",
        methode: r.moyen_paiement ?? (r.statut_paiement === "non_requis" ? "especes" : "inconnu"),
        reference: r.geniuspay_reference ?? `RES-${r.id.slice(0, 8).toUpperCase()}`,
      };
    });
  }, [hotels, q.data]);
  const abonnements = useMemo(
    () =>
      hotels.map((h) => ({
        hotel: h,
        statut: h.statut_abonnement === "suspendu" ? "suspendu" : h.statut_abonnement === "essai" ? "essai" : "actif",
        mensuel: prix.get(h.plan?.toLowerCase()) ?? 0,
      })),
    [hotels, prix],
  );

  const filtrees = useMemo(() => {
    const r = filtreHotel.trim().toLowerCase();
    return r ? transactions.filter((t) => t.hotelNom.toLowerCase().includes(r)) : transactions;
  }, [transactions, filtreHotel]);
  const encaisse = useMemo(() => (q.data?.reservations ?? []).filter((r) => r.statut_paiement === "paye").reduce((s, r) => s + r.montant_total, 0), [q.data]);
  const actifs = abonnements.filter((a) => a.statut === "actif");
  const mrr = actifs.reduce((s, a) => s + a.mensuel, 0);

  const calendrier = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() + i);
        const cle = d.toISOString().slice(0, 10);
        return { jour: d.getDate(), cle, nombre: hotels.filter((h) => h.statut_abonnement === "actif" && h.date_expiration?.slice(0, 10) === cle).length, urgent: i <= 7 };
      }),
    [hotels],
  );

  const recharger = () => qc.invalidateQueries({ queryKey: ["superadmin", "paiements"] });
  const eligible = (t: Transaction) => t.r.statut_paiement !== "paye" && t.r.statut_paiement !== "non_requis";
  const basculer = (id: string) =>
    setSelection((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const marquerLot = async () => {
    setLot(true);
    let echecs = 0;
    for (const id of selection) {
      try {
        await marquerPayeSA(id);
      } catch {
        echecs++;
      }
    }
    setSelection(new Set());
    setLot(false);
    await recharger();
    if (echecs > 0) alerte("Échec", T("{n} paiement(s) n'ont pas pu être marqués.", { n: echecs }));
  };

  const exporterTransactions = () =>
    partagerCsv("paiements-transactions", [
      ["Hôtel", "Plan", "Montant FCFA", "Méthode", "Canal", "Statut", "Date", "Référence"],
      ...filtrees.map((t) => [t.hotelNom, t.hotel?.plan ?? "", t.r.montant_total, METHODE_FINANCE[t.methode]?.libelle ?? t.methode, t.r.canal, STATUT_RESA_FINANCE[t.r.statut]?.libelle ?? t.r.statut, dateFr(t.r.created_at), t.reference]),
    ]).catch(() => alerte("Export impossible"));
  const exporterAbonnements = () =>
    partagerCsv("paiements-abonnements", [
      ["Hôtel", "Plan", "Mensualité FCFA", "Statut", "Date d'inscription"],
      ...abonnements.map((a) => [a.hotel.nom, a.hotel.plan, a.mensuel, T(ABO_FINANCE[a.statut]?.libelle ?? a.statut), dateFr(a.hotel.created_at)]),
    ]).catch(() => alerte("Export impossible"));
  const payouts = sortants.data?.payouts ?? [];
  const exporterSortants = () =>
    partagerCsv("paiements-sortants", [
      ["Destinataire", "Type", "Montant FCFA", "Opérateur", "Statut", "Date"],
      ...payouts.map((p) => [p.destinataire_nom, T(PAYOUT_TYPE_FINANCE[p.type] ?? p.type), p.montant, p.operateur ?? "", T(PAYOUT_STATUT_FINANCE[p.statut]?.libelle ?? p.statut), dateHeureFr(p.created_at)]),
    ]).catch(() => alerte("Export impossible"));

  return (
    <EcranComptable titre="Paiements" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); sortants.refetch(); }} tintColor={colors.white} />}
      >
        <EnteteCompta
          titre="Paiements & Abonnements"
          sous="Consultation et rapprochement — les actions de virement réel et de gestion des comptes hôtels restent réservées au superadmin."
        />
        <RangKpi>
          <CarteKpi libelle="Encaissé (total)" valeur={`${fmt(encaisse)} FCFA`} fond={FONDS_STATS.emeraude} />
          <CarteKpi libelle="MRR abonnements" valeur={`${fmt(mrr)} FCFA`} sous="Revenu mensuel récurrent" fond={FONDS_STATS.rouge} />
          <CarteKpi libelle="Abonnements actifs" valeur={`${actifs.length}/${abonnements.length}`} fond={FONDS_STATS.bleu} />
        </RangKpi>

        <Puces<Onglet>
          valeur={onglet}
          onChange={setOnglet}
          options={[
            { cle: "transactions", libelle: "Transactions", nombre: transactions.length },
            { cle: "abonnements", libelle: "Abonnements", nombre: abonnements.length },
            { cle: "sortants", libelle: "Sortants" },
          ]}
        />

        {onglet === "transactions" ? (
          <View style={{ gap: 10 }}>
            <BarreRecherche valeur={filtreHotel} onChange={(v) => { setFiltreHotel(v); setNbTrans(PAGE); }} placeholder="Filtrer par hôtel…" />
            <View style={stylesCompta.entre}>
              <Text style={stylesCompta.nom}>{filtrees.length} {T("transaction(s)")}</Text>
              <BoutonAction libelle="Exporter CSV" icone="download" onPress={exporterTransactions} desactive={filtrees.length === 0} />
            </View>
            {selection.size > 0 ? (
              <Button label={T("Marquer payé ({n})", { n: String(selection.size) })} icon="done-all" onPress={marquerLot} loading={lot} />
            ) : null}
            {filtrees.length === 0 ? <Vide texte="Aucune réservation trouvée." /> : null}
            {filtrees.slice(0, nbTrans).map((t) => (
              <LigneTransaction
                key={t.r.id}
                t={t}
                eligible={eligible(t)}
                choisie={selection.has(t.r.id)}
                onChoisir={() => basculer(t.r.id)}
                onDetail={() => setDetail(t)}
                onPaye={recharger}
              />
            ))}
            {filtrees.length > nbTrans ? <Button label="Voir plus" variant="ghost" onPress={() => setNbTrans((n) => n + PAGE)} /> : null}
          </View>
        ) : null}

        {onglet === "abonnements" ? (
          <View style={{ gap: 12 }}>
            <CarteSA titre="Renouvellements — 30 prochains jours">
              <View style={styles.grille}>
                {calendrier.map((j) => (
                  <View
                    key={j.cle}
                    style={[styles.jour, { backgroundColor: j.nombre === 0 ? colors.white08 : j.urgent ? colors.error : "rgba(212,160,23,0.8)" }]}
                    accessibilityLabel={j.nombre > 0 ? T("{n} renouvellement(s)", { n: String(j.nombre) }) : undefined}
                  >
                    <Text style={[styles.jourTexte, j.nombre > 0 && { color: colors.white }]}>{j.jour}</Text>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: "row", gap: 16 }}>
                <Legende couleur={colors.error} libelle="≤ 7 jours" />
                <Legende couleur="rgba(212,160,23,0.8)" libelle="8-30 jours" />
              </View>
            </CarteSA>
            <View style={stylesCompta.entre}>
              <Text style={stylesCompta.nom}>{abonnements.length} {T("établissement(s)")}</Text>
              <BoutonAction libelle="Exporter CSV" icone="download" onPress={exporterAbonnements} desactive={abonnements.length === 0} />
            </View>
            {abonnements.slice(0, nbAbo).map((a) => {
              const m = ABO_FINANCE[a.statut] ?? { libelle: a.statut, couleur: colors.white60 };
              return (
                <View key={a.hotel.id} style={stylesCompta.carte}>
                  <Pressable onPress={() => ouvrirHotelComptable(a.hotel.id)} style={stylesCompta.entre}>
                    <Text style={[stylesCompta.nom, { flex: 1 }]} numberOfLines={1}>{a.hotel.nom}</Text>
                    <PastilleCompta libelle={m.libelle} couleur={m.couleur} />
                  </Pressable>
                  <View style={stylesCompta.entre}>
                    <Text style={stylesCompta.detail}>{a.hotel.plan} · {T("Inscrit le")} {dateFr(a.hotel.created_at)}</Text>
                    <Text style={stylesCompta.montant}>{fmt(a.mensuel)} FCFA</Text>
                  </View>
                  <BoutonAction libelle="Enregistrer un renouvellement" icone="autorenew" onPress={() => setRenouvel(a.hotel)} />
                </View>
              );
            })}
            {abonnements.length > nbAbo ? <Button label="Voir plus" variant="ghost" onPress={() => setNbAbo((n) => n + PAGE)} /> : null}
          </View>
        ) : null}

        {onglet === "sortants" ? (
          <View style={{ gap: 12 }}>
            {(sortants.data?.wallets ?? []).length > 0 ? (
              <RangKpi>
                {(sortants.data?.wallets ?? []).map((w) => (
                  <CarteKpi
                    key={w.id}
                    libelle="Solde portefeuille Jèko"
                    valeur={`${fmt(w.balance)} ${w.currency ?? "FCFA"}`}
                    sous={T("Disponible : {n}", { n: `${fmt(w.available_balance)} ${w.currency ?? "FCFA"}` })}
                    fond={FONDS_STATS.noir}
                  />
                ))}
              </RangKpi>
            ) : null}
            <View style={stylesCompta.entre}>
              <Text style={stylesCompta.nom}>{payouts.length} {T("paiement(s) sortant(s)")}</Text>
              <BoutonAction libelle="Exporter CSV" icone="download" onPress={exporterSortants} desactive={payouts.length === 0} />
            </View>
            {sortants.isLoading ? (
              <Vide texte="Chargement…" />
            ) : payouts.length === 0 ? (
              <Vide texte="Aucun paiement sortant pour le moment." />
            ) : (
              payouts.map((p) => {
                const m = PAYOUT_STATUT_FINANCE[p.statut] ?? { libelle: p.statut, couleur: colors.white60 };
                return (
                  <View key={p.id} style={stylesCompta.carte}>
                    <View style={stylesCompta.entre}>
                      <Text style={[stylesCompta.nom, { flex: 1 }]} numberOfLines={1}>{p.destinataire_nom}</Text>
                      <Text style={stylesCompta.montant}>{fmt(p.montant)} FCFA</Text>
                    </View>
                    <View style={stylesCompta.rang}>
                      <PastilleCompta libelle={m.libelle} couleur={m.couleur} />
                      <Text style={stylesCompta.detail}>{T(PAYOUT_TYPE_FINANCE[p.type] ?? p.type)}</Text>
                      <Text style={stylesCompta.detail}>· {p.operateur ?? "—"}</Text>
                    </View>
                    <Text style={stylesCompta.ref}>{dateHeureFr(p.created_at)}</Text>
                    {p.erreur ? <Text style={stylesCompta.erreur}>{p.erreur}</Text> : null}
                  </View>
                );
              })
            )}
          </View>
        ) : null}
      </ScrollView>

      <DetailTransaction t={detail} onClose={() => setDetail(null)} />
      <Renouvellement hotel={renouvel} onClose={() => setRenouvel(null)} onFait={recharger} />
    </EcranComptable>
  );
}

function Legende({ couleur, libelle }: { couleur: string; libelle: string }) {
  const { T } = useT();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: couleur }} />
      <Text style={stylesCompta.detail}>{T(libelle)}</Text>
    </View>
  );
}

function LigneTransaction({
  t, eligible, choisie, onChoisir, onDetail, onPaye,
}: { t: Transaction; eligible: boolean; choisie: boolean; onChoisir: () => void; onDetail: () => void; onPaye: () => void }) {
  const { T } = useT();
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const m = METHODE_FINANCE[t.methode] ?? { libelle: t.methode, couleur: colors.white60 };
  const s = STATUT_RESA_FINANCE[t.r.statut] ?? { libelle: t.r.statut, couleur: colors.white60 };
  const marquer = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      await marquerPayeSA(t.r.id);
      onPaye();
    } catch (e) {
      setErreur(messageErreur(e, T("Échec.")));
    } finally {
      setOccupe(false);
    }
  };
  return (
    <Pressable onPress={onDetail} style={[stylesCompta.carte, choisie && { borderColor: colors.otelixRed }]}>
      <View style={stylesCompta.entre}>
        {eligible ? (
          <Pressable onPress={onChoisir} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: choisie }}>
            <Icon name={choisie ? "check-box" : "check-box-outline-blank"} size={20} color={choisie ? colors.otelixRed : colors.white50} />
          </Pressable>
        ) : null}
        <Text style={[stylesCompta.nom, { flex: 1 }]} numberOfLines={1} onPress={() => t.hotel && ouvrirHotelComptable(t.hotel.id)}>{t.hotelNom}</Text>
        <Text style={stylesCompta.montant}>{fmt(t.r.montant_total)} FCFA</Text>
      </View>
      <View style={stylesCompta.rang}>
        <Text style={[stylesCompta.detail, { color: m.couleur }]}>{T(m.libelle)}</Text>
        <PastilleCompta libelle={s.libelle} couleur={s.couleur} />
        <Text style={stylesCompta.detail}>{t.r.canal}</Text>
      </View>
      <View style={stylesCompta.entre}>
        <Text style={[stylesCompta.ref, { flex: 1 }]} numberOfLines={1}>{t.reference}</Text>
        <Text style={stylesCompta.detail}>{dateFr(t.r.created_at)}</Text>
      </View>
      {eligible ? <BoutonAction libelle="Marquer payé" couleur="#10B981" onPress={marquer} occupe={occupe} /> : null}
      {erreur ? <Text style={stylesCompta.erreur}>{erreur}</Text> : null}
    </Pressable>
  );
}

function DetailTransaction({ t, onClose }: { t: Transaction | null; onClose: () => void }) {
  const { T } = useT();
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  if (!t) return <Sheet visible={false} onClose={onClose} title="Détail du paiement">{null}</Sheet>;
  const m = METHODE_FINANCE[t.methode] ?? { libelle: t.methode, couleur: colors.white60 };
  const s = STATUT_RESA_FINANCE[t.r.statut] ?? { libelle: t.r.statut, couleur: colors.white60 };
  const c = t.r.clients;
  const recu = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      await apiPartagerPdf("/api/finance/recu", { type: "transaction", id: t.r.id }, `recu-${t.reference}`);
    } catch (e) {
      setErreur(messageErreur(e, T("Échec de la génération du reçu.")));
    } finally {
      setOccupe(false);
    }
  };
  const champs: [string, string, string?][] = [
    ["Montant", `${fmt(t.r.montant_total)} FCFA`],
    ["Méthode", T(m.libelle), m.couleur],
    ["Statut paiement", t.r.statut_paiement === "paye" ? T("Payé") : t.r.statut_paiement],
    ["Statut réservation", T(s.libelle), s.couleur],
    ["Client", c ? `${c.prenom} ${c.nom}` : "—"],
    ["Email", c?.email ?? "—"],
    ["Téléphone", c?.telephone ?? "—"],
    ["Hôtel", t.hotelNom],
    ["Canal", t.r.canal],
    ["Arrivée", dateFr(t.r.date_arrivee)],
    ["Départ", dateFr(t.r.date_depart)],
    ["Créée le", dateHeureFr(t.r.created_at)],
  ];
  return (
    <Sheet visible onClose={() => { setErreur(null); onClose(); }} title="Détail du paiement" subtitle={t.reference} icon="receipt">
      <View style={{ gap: 10 }}>
        {champs.map(([l, v, coul]) => (
          <View key={l} style={stylesCompta.entre}>
            <Text style={stylesCompta.detail}>{T(l)}</Text>
            <Text style={[styles.valeur, coul ? { color: coul } : null]} numberOfLines={2}>{v}</Text>
          </View>
        ))}
        {erreur ? <Text style={stylesCompta.erreur}>{erreur}</Text> : null}
        {t.r.statut_paiement === "paye" ? (
          <Button label="Télécharger le reçu (PDF)" icon="picture-as-pdf" variant="secondary" loading={occupe} onPress={recu} />
        ) : null}
      </View>
    </Sheet>
  );
}

function Renouvellement({ hotel, onClose, onFait }: { hotel: HotelPaiementSA | null; onClose: () => void; onFait: () => void }) {
  const { T } = useT();
  const [moyen, setMoyen] = useState<string>("wave");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const confirmer = async () => {
    if (!hotel) return;
    setOccupe(true);
    setErreur(null);
    try {
      await renouvelerAbonnementSA(hotel.id, moyen);
      onFait();
      onClose();
    } catch (e) {
      setErreur(messageErreur(e, T("Échec.")));
    } finally {
      setOccupe(false);
    }
  };
  return (
    <Sheet visible={Boolean(hotel)} onClose={() => { setErreur(null); onClose(); }} title="Enregistrer un renouvellement" subtitle={hotel?.nom} icon="autorenew">
      <View style={{ gap: 10 }}>
        {MOYENS.map((m) => (
          <Choice key={m} label={LIBELLE_MOYEN[m]} selected={moyen === m} onPress={() => setMoyen(m)} />
        ))}
        {erreur ? <Text style={stylesCompta.erreur}>{erreur}</Text> : null}
        <Button label="Confirmer" onPress={confirmer} loading={occupe} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
  jour: { width: "8.6%", aspectRatio: 1, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  jourTexte: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 10 },
  valeur: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13, flexShrink: 1, textAlign: "right" },
});
