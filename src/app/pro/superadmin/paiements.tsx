import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { COULEURS_SA, EcranSuperadmin, fcfa } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import {
  creerPayoutSA,
  majHotelSA,
  marquerPayeSA,
  nomPlan,
  usePaiementsSA,
  useSortantsSA,
  type HotelPaiementSA,
  type PayoutSA,
} from "@/hooks/superadmin";
import { ApiError, apiPartagerPdf } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/* Libellés partagés avec le web (web/lib/finance/labels.ts). */
const METHODE: Record<string, { libelle: string; couleur: string; icone: IconName }> = {
  wave: { libelle: "Wave", couleur: "#1DC8CD", icone: "account-balance-wallet" },
  orange_money: { libelle: "Orange Money", couleur: "#FF6600", icone: "account-balance-wallet" },
  mtn_momo: { libelle: "MTN MoMo", couleur: "#E3B90E", icone: "account-balance-wallet" },
  moov_money: { libelle: "Moov Money", couleur: "#B05CC9", icone: "account-balance-wallet" },
  carte: { libelle: "Carte", couleur: "#5B8DEF", icone: "credit-card" },
  especes: { libelle: "Espèces", couleur: COULEURS_SA.emeraude, icone: "payments" },
  inconnu: { libelle: "Non renseigné", couleur: colors.white50, icone: "help-outline" },
};
const STATUT_RESA: Record<string, { libelle: string; couleur: string }> = {
  confirmee: { libelle: "Confirmée", couleur: COULEURS_SA.emeraude },
  check_in: { libelle: "Check-in", couleur: colors.otelixRed },
  check_out: { libelle: "Check-out", couleur: COULEURS_SA.violet },
  annulee: { libelle: "Annulée", couleur: colors.error },
  en_attente: { libelle: "En attente", couleur: COULEURS_SA.bleu },
};
const STATUT_PAIEMENT: Record<string, { libelle: string; couleur: string }> = {
  paye: { libelle: "Payé", couleur: COULEURS_SA.emeraude },
  echoue: { libelle: "Échoué", couleur: colors.error },
  en_attente: { libelle: "En attente", couleur: COULEURS_SA.bleu },
};
const ABO: Record<string, { libelle: string; couleur: string }> = {
  actif: { libelle: "Actif", couleur: COULEURS_SA.emeraude },
  suspendu: { libelle: "Suspendu", couleur: colors.white60 },
  essai: { libelle: "Essai", couleur: COULEURS_SA.bleu },
};
const PAYOUT_TYPE: Record<string, string> = {
  commission_commercial: "Commission commerciale",
  reversement_hotel: "Reversement hôtel",
  remboursement_reservation: "Remboursement réservation",
};
const PAYOUT_STATUT: Record<string, { libelle: string; couleur: string }> = {
  en_attente: { libelle: "En attente", couleur: COULEURS_SA.bleu },
  en_cours: { libelle: "En cours", couleur: "#E08A2E" },
  complete: { libelle: "Complété", couleur: COULEURS_SA.emeraude },
  echoue: { libelle: "Échoué", couleur: colors.error },
};
const OPERATEURS: { id: string; libelle: string }[] = [
  { id: "wave", libelle: "Wave" },
  { id: "orange", libelle: "Orange Money" },
  { id: "moov", libelle: "Moov Money" },
  { id: "mtn", libelle: "MTN Money" },
];
const libelleOperateur = (id: string) => OPERATEURS.find((o) => o.id === id)?.libelle ?? id;

type Onglet = "transactions" | "abonnements" | "sortants";
type Transaction = {
  id: string;
  hotelNom: string;
  hotelPlan: string;
  montant: number;
  methode: string;
  statut: string;
  statutPaiement: string;
  canal: string;
  creeLe: string;
  arrivee: string;
  depart: string;
  reference: string;
  referenceJeko: string | null;
  clientNom: string;
  clientEmail: string | null;
  clientTelephone: string | null;
};

const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
const moisCourant = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
};
const premierDuMoisProchain = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1, 1);
  return dateFr(d.toISOString());
};
const moisDepuis = (iso: string) => {
  const d = new Date(iso);
  const n = new Date();
  return (n.getFullYear() - d.getFullYear()) * 12 + (n.getMonth() - d.getMonth());
};
const messageErreur = (e: unknown, defaut: string) => (e instanceof ApiError && e.status > 0 ? e.message : defaut);

/**
 * Paiements & Abonnements — portage de web/app/superadmin/paiements :
 * transactions (réservations), abonnements des hôtels et paiements sortants Jèko.
 */
export default function SuperadminPaiements() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = usePaiementsSA();
  const sortants = useSortantsSA();
  const [onglet, setOnglet] = useState<Onglet>("transactions");
  const [recherche, setRecherche] = useState("");
  const [statut, setStatut] = useState("tous");
  const [methode, setMethode] = useState("tous");
  const [detail, setDetail] = useState<Transaction | null>(null);

  const hotels = useMemo(() => q.data?.hotels ?? [], [q.data]);
  const reservations = useMemo(() => q.data?.reservations ?? [], [q.data]);

  const transactions: Transaction[] = useMemo(() => {
    const parId = new Map(hotels.map((h) => [h.id, h]));
    return reservations.map((r) => {
      const h = parId.get(r.hotel_id);
      return {
        id: r.id,
        hotelNom: h?.nom ?? "Hôtel inconnu",
        hotelPlan: h?.plan ?? "",
        montant: r.montant_total,
        // "especes" seulement si aucun paiement en ligne n'était requis — comme le web.
        methode: r.moyen_paiement ?? (r.statut_paiement === "non_requis" ? "especes" : "inconnu"),
        statut: r.statut,
        statutPaiement: r.statut_paiement,
        canal: r.canal,
        creeLe: r.created_at,
        arrivee: r.date_arrivee,
        depart: r.date_depart,
        reference: r.geniuspay_reference ?? `RES-${r.id.slice(0, 8).toUpperCase()}`,
        referenceJeko: r.geniuspay_reference,
        clientNom: r.clients ? `${r.clients.prenom} ${r.clients.nom}` : "—",
        clientEmail: r.clients?.email ?? null,
        clientTelephone: r.clients?.telephone ?? null,
      };
    });
  }, [hotels, reservations]);

  const prixPlans = useMemo(() => new Map((q.data?.plansConfig ?? []).map((p) => [p.id, p.prix_mensuel])), [q.data]);
  const abonnements = useMemo(
    () =>
      hotels.map((h) => {
        const st = h.statut_abonnement === "suspendu" ? "suspendu" : h.statut_abonnement === "essai" ? "essai" : "actif";
        return { hotel: h, statut: st, mensuel: prixPlans.get(h.plan?.toLowerCase()) ?? 0 };
      }),
    [hotels, prixPlans],
  );

  /* KPIs — mêmes formules que le web. */
  const kpi = useMemo(() => {
    const n = new Date();
    const somme = (f: (r: (typeof reservations)[number]) => boolean) => reservations.filter(f).reduce((s, r) => s + r.montant_total, 0);
    const actifs = abonnements.filter((a) => a.statut === "actif");
    const mrr = actifs.reduce((s, a) => s + a.mensuel, 0);
    const suspendus = abonnements.filter((a) => a.statut === "suspendu");
    return {
      cumul: somme((r) => r.statut !== "annulee"),
      ceMois: somme((r) => {
        const d = new Date(r.created_at);
        return r.statut !== "annulee" && d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
      }),
      attente: somme((r) => r.statut === "en_attente"),
      nbAttente: reservations.filter((r) => r.statut === "en_attente").length,
      annule: somme((r) => r.statut === "annulee"),
      nbAnnule: reservations.filter((r) => r.statut === "annulee").length,
      mrr,
      arpu: actifs.length > 0 ? Math.round(mrr / actifs.length) : 0,
      nbActifs: actifs.length,
      nbSuspendus: suspendus.length,
      risque: suspendus.reduce((s, a) => s + a.mensuel, 0),
    };
  }, [reservations, abonnements]);

  const filtrees = useMemo(() => {
    const r = recherche.trim().toLowerCase();
    return transactions.filter(
      (t) =>
        (!r || t.hotelNom.toLowerCase().includes(r) || t.reference.toLowerCase().includes(r) || t.methode.toLowerCase().includes(r)) &&
        (statut === "tous" || t.statut === statut) &&
        (methode === "tous" || t.methode === methode),
    );
  }, [transactions, recherche, statut, methode]);
  const methodes = useMemo(() => [...new Set(transactions.map((t) => t.methode))], [transactions]);
  const compte = (s: string) => transactions.filter((t) => t.statut === s).length;

  const recharger = () => qc.invalidateQueries({ queryKey: ["superadmin"] });

  return (
    <EcranSuperadmin titre="Paiements" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl
            refreshing={q.isRefetching || sortants.isRefetching}
            onRefresh={() => { q.refetch(); sortants.refetch(); }}
            tintColor={colors.white}
          />
        }
      >
        <View>
          <Text style={styles.h1}><Tr>{"Paiements & Abonnements"}</Tr></Text>
          <Text style={styles.sous}>
            {reservations.length} {T("transactions")} · {hotels.length} {T("établissements")}
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          <Kpi icone="payments" libelle="Revenus cumulés" valeur={fcfa(kpi.cumul)} fond="#0b6b4f" />
          <Kpi icone="receipt" libelle="Encaissé ce mois-ci" valeur={fcfa(kpi.ceMois)} fond="#23468f" />
          <Kpi icone="schedule" libelle="En attente" valeur={fcfa(kpi.attente)} sous={`${kpi.nbAttente} ${T("réservation(s)")}`} fond="#12141D" />
          <Kpi icone="block" libelle="Annulées" valeur={fcfa(kpi.annule)} sous={`${kpi.nbAnnule} ${T("réservation(s)")}`} fond="#8a0006" />
          <Kpi icone="sell" libelle="MRR abonnements" valeur={fcfa(kpi.mrr)} sous={T("Revenu mensuel récurrent")} fond="#0b6b4f" />
          <Kpi icone="star" libelle="ARPU" valeur={fcfa(kpi.arpu)} sous={T("Revenu moyen par hôtel actif")} fond="#23468f" />
          <Kpi
            icone="apartment"
            libelle="Abonnements actifs"
            valeur={`${kpi.nbActifs}/${abonnements.length}`}
            sous={kpi.nbSuspendus > 0 ? `${kpi.nbSuspendus} ${T("suspendu(s)")}` : T("Tous en règle")}
            fond="#12141D"
          />
          <Kpi icone="warning" libelle="MRR à risque" valeur={fcfa(kpi.risque)} sous={T("Impayés / suspendus")} fond="#8a0006" />
        </ScrollView>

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
          <View style={{ gap: 12 }}>
            <View style={styles.recherche}>
              <Icon name="search" size={18} color={colors.white50} />
              <TextInput
                value={recherche}
                onChangeText={setRecherche}
                placeholder={T("Hôtel, référence, méthode…")}
                placeholderTextColor={colors.white50}
                style={styles.rechercheTexte}
              />
            </View>
            <Puces
              valeur={statut}
              onChange={setStatut}
              options={[
                { cle: "tous", libelle: "Toutes", nombre: transactions.length },
                ...Object.entries(STATUT_RESA).map(([cle, m]) => ({ cle, libelle: m.libelle, nombre: compte(cle) })),
              ]}
            />
            {methodes.length > 1 ? (
              <Puces
                valeur={methode}
                onChange={setMethode}
                options={[{ cle: "tous", libelle: "Toutes méthodes" }, ...methodes.map((m) => ({ cle: m, libelle: METHODE[m]?.libelle ?? m }))]}
              />
            ) : null}
            {filtrees.length === 0 ? (
              <Text style={styles.vide}><Tr>{"Aucune transaction."}</Tr></Text>
            ) : (
              filtrees.map((t) => <LigneTransaction key={t.id} t={t} onPress={() => setDetail(t)} onPaye={recharger} />)
            )}
          </View>
        ) : null}

        {onglet === "abonnements" ? (
          <View style={{ gap: 10 }}>
            {abonnements.length === 0 ? (
              <Text style={styles.vide}><Tr>{"Aucun abonnement."}</Tr></Text>
            ) : (
              abonnements.map((a) => <LigneAbonnement key={a.hotel.id} {...a} onReactive={recharger} />)
            )}
          </View>
        ) : null}

        {onglet === "sortants" ? <Sortants /> : null}
      </ScrollView>

      <DetailTransaction t={detail} onClose={() => setDetail(null)} />
    </EcranSuperadmin>
  );
}

function Kpi({ icone, libelle, valeur, sous, fond }: { icone: IconName; libelle: string; valeur: string; sous?: string; fond: string }) {
  return (
    <View style={[styles.kpi, { backgroundColor: fond }]}>
      <View style={styles.kpiRond}><Icon name={icone} size={18} color={colors.white} /></View>
      <Text style={styles.kpiValeur} numberOfLines={1}>{valeur}</Text>
      <Text style={styles.kpiLibelle}><Tr>{libelle}</Tr></Text>
      {sous ? <Text style={styles.kpiSous}>{sous}</Text> : null}
    </View>
  );
}

function Pastille({ libelle, couleur }: { libelle: string; couleur: string }) {
  return (
    <View style={[styles.pastille, { backgroundColor: `${couleur}22` }]}>
      <Text style={[styles.pastilleTexte, { color: couleur }]}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

function LigneTransaction({ t, onPress, onPaye }: { t: Transaction; onPress: () => void; onPaye: () => void }) {
  const { T } = useT();
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const m = METHODE[t.methode] ?? { libelle: t.methode, couleur: colors.white60, icone: "account-balance-wallet" as IconName };
  const s = STATUT_RESA[t.statut] ?? { libelle: t.statut, couleur: colors.white60 };
  const peutMarquer = t.statutPaiement !== "paye" && t.statutPaiement !== "non_requis";

  const marquer = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      await marquerPayeSA(t.id);
      onPaye();
    } catch (e) {
      setErreur(messageErreur(e, T("Échec.")));
    } finally {
      setOccupe(false);
    }
  };

  return (
    <Pressable onPress={onPress} style={styles.carte}>
      <View style={styles.entre}>
        <Text style={[styles.nom, { flex: 1 }]} numberOfLines={1}>{t.hotelNom}</Text>
        <Text style={[styles.montant, t.statut === "annulee" && { color: colors.error, textDecorationLine: "line-through" }]}>{fcfa(t.montant)}</Text>
      </View>
      <View style={styles.rang}>
        <Icon name={m.icone} size={14} color={m.couleur} />
        <Text style={[styles.detail, { color: m.couleur }]}><Tr>{m.libelle}</Tr></Text>
        <Pastille libelle={s.libelle} couleur={s.couleur} />
        {t.hotelPlan ? <Text style={styles.detail}>{nomPlan(t.hotelPlan)}</Text> : null}
      </View>
      <View style={styles.entre}>
        <Text style={styles.ref} numberOfLines={1}>{t.reference}</Text>
        <Text style={styles.detail}>{dateFr(t.creeLe)}</Text>
      </View>
      {peutMarquer ? (
        <Pressable onPress={marquer} disabled={occupe} style={[styles.boutonPetit, { borderColor: COULEURS_SA.emeraude, opacity: occupe ? 0.5 : 1 }]}>
          <Text style={[styles.boutonPetitTexte, { color: COULEURS_SA.emeraude }]}>{occupe ? "…" : T("Marquer payé")}</Text>
        </Pressable>
      ) : null}
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
    </Pressable>
  );
}

function DetailTransaction({ t, onClose }: { t: Transaction | null; onClose: () => void }) {
  const { T } = useT();
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  if (!t) return <Sheet visible={false} onClose={onClose} title="Détail du paiement">{null}</Sheet>;
  const m = METHODE[t.methode] ?? { libelle: t.methode, couleur: colors.white60, icone: "account-balance-wallet" as IconName };
  const sp = STATUT_PAIEMENT[t.statutPaiement] ?? { libelle: "Non requis", couleur: colors.white60 };
  const sr = STATUT_RESA[t.statut] ?? { libelle: t.statut, couleur: colors.white60 };

  const recu = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      await apiPartagerPdf("/api/finance/recu", { type: "transaction", id: t.id }, `recu-${t.reference}`);
    } catch (e) {
      setErreur(messageErreur(e, T("Échec de la génération du reçu.")));
    } finally {
      setOccupe(false);
    }
  };

  return (
    <Sheet visible onClose={() => { setErreur(null); onClose(); }} title="Détail du paiement" subtitle={t.reference} icon="receipt">
      <View style={{ gap: 14 }}>
        <Section titre="Informations principales">
          <Champ libelle="Montant" valeur={fcfa(t.montant)} />
          <Champ libelle="Méthode" valeur={T(m.libelle)} couleur={m.couleur} />
          <Champ libelle="Statut paiement" valeur={T(sp.libelle)} couleur={sp.couleur} />
          <Champ libelle="Statut réservation" valeur={T(sr.libelle)} couleur={sr.couleur} />
        </Section>
        <Section titre="Client">
          <Champ libelle="Nom" valeur={t.clientNom} />
          <Champ libelle="Email" valeur={t.clientEmail ?? "—"} />
          <Champ libelle="Téléphone" valeur={t.clientTelephone ?? "—"} />
        </Section>
        <Section titre="Réservation">
          <Champ libelle="Hôtel" valeur={t.hotelNom} />
          <Champ libelle="Canal" valeur={t.canal} />
          <Champ libelle="Arrivée" valeur={dateFr(t.arrivee)} />
          <Champ libelle="Départ" valeur={dateFr(t.depart)} />
          <Champ libelle="Créée le" valeur={new Date(t.creeLe).toLocaleString("fr-FR")} />
          {t.referenceJeko ? <Champ libelle="Référence Jèko" valeur={t.referenceJeko} /> : null}
        </Section>
        {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
        <Button label="Télécharger le reçu (PDF)" icon="picture-as-pdf" variant="secondary" loading={occupe} onPress={recu} />
      </View>
    </Sheet>
  );
}

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.sectionTitre}><Tr>{titre}</Tr></Text>
      <View style={styles.section}>{children}</View>
    </View>
  );
}

function Champ({ libelle, valeur, couleur = colors.white }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={styles.entre}>
      <Text style={styles.detail}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.champValeur, { color: couleur }]} numberOfLines={2}>{valeur}</Text>
    </View>
  );
}

function LigneAbonnement({ hotel, statut, mensuel, onReactive }: { hotel: HotelPaiementSA; statut: string; mensuel: number; onReactive: () => void }) {
  const { T } = useT();
  const [reactivation, setReactivation] = useState(false);
  const [pdf, setPdf] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const meta = ABO[statut] ?? { libelle: statut, couleur: colors.white60 };
  const anciennete = moisDepuis(hotel.created_at);

  const reactiver = async () => {
    setReactivation(true);
    setErreur(null);
    try {
      await majHotelSA(hotel.id, { statut_abonnement: "actif" });
      onReactive();
    } catch (e) {
      setErreur(messageErreur(e, T("Échec de la réactivation.")));
    } finally {
      setReactivation(false);
    }
  };
  const recu = async () => {
    setPdf(true);
    setErreur(null);
    try {
      await apiPartagerPdf("/api/finance/recu", { type: "abonnement", id: hotel.id }, `recu-abonnement-${hotel.nom}`);
    } catch (e) {
      setErreur(messageErreur(e, T("Échec.")));
    } finally {
      setPdf(false);
    }
  };

  return (
    <View style={styles.carte}>
      <View style={styles.entre}>
        <View style={{ flex: 1 }}>
          <Text style={styles.nom} numberOfLines={1}>{hotel.nom}</Text>
          <Text style={styles.detail} numberOfLines={1}>{[hotel.pays, hotel.email].filter(Boolean).join(" · ")}</Text>
        </View>
        <Pastille libelle={meta.libelle} couleur={meta.couleur} />
      </View>
      <View style={styles.rang}>
        <Text style={[styles.detail, hotel.plan === "prestige" && { color: colors.otelixRed }]}>{nomPlan(hotel.plan)}</Text>
        <Text style={styles.montant}>{fcfa(mensuel)} <Text style={styles.detail}>/ {T("mois")}</Text></Text>
      </View>
      <View style={styles.rang}>
        <Text style={styles.detail}>{T("Inscrit le")} {dateFr(hotel.created_at)}</Text>
        <Text style={styles.detail}>· {anciennete} {T("mois")}</Text>
        <Text style={styles.detail}>· {T("Prochain")} : {statut === "actif" ? premierDuMoisProchain() : "—"}</Text>
      </View>
      <View style={styles.rang}>
        {statut === "suspendu" ? (
          <Pressable onPress={reactiver} disabled={reactivation} style={[styles.boutonPetit, { borderColor: COULEURS_SA.emeraude, opacity: reactivation ? 0.5 : 1 }]}>
            <Text style={[styles.boutonPetitTexte, { color: COULEURS_SA.emeraude }]}>{reactivation ? "…" : T("Réactiver")}</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={recu} disabled={pdf} style={[styles.boutonPetit, { opacity: pdf ? 0.5 : 1 }]}>
          <Icon name="picture-as-pdf" size={14} color={colors.white70} />
          <Text style={styles.boutonPetitTexte}>{pdf ? T("Génération…") : T("Reçu")}</Text>
        </Pressable>
      </View>
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
    </View>
  );
}

/* ── Paiements sortants (Jèko) ─────────────────────────────────────── */

function Sortants() {
  const { T } = useT();
  const qc = useQueryClient();
  const s = useSortantsSA();
  const p = usePaiementsSA();
  const [envoi, setEnvoi] = useState<string | null>(null);
  const [echec, setEchec] = useState<string | null>(null);
  const [edition, setEdition] = useState<string | null>(null);
  const [operateur, setOperateur] = useState("");
  const [telephone, setTelephone] = useState("");

  const mois = moisCourant();
  const d = s.data;
  const payouts = useMemo(() => d?.payouts ?? [], [d]);

  const commerciauxAPayer = useMemo(
    () =>
      (d?.commerciaux ?? [])
        .map((c) => ({
          ...c,
          gains: (d?.commissions ?? []).filter((k) => k.commercial_id === c.id && k.mois === mois).reduce((t, k) => t + k.montant_fcfa, 0),
          dejaPaye: (d?.paiementsCommissions ?? []).some((x) => x.commercial_id === c.id && x.mois === mois),
        }))
        .filter((c) => c.gains > 0 && !c.dejaPaye)
        .sort((a, b) => b.gains - a.gains),
    [d, mois],
  );

  // Filet de rattrapage : réservations payées non reversées et sans payout en cours/complété.
  const hotelsAReverser = useMemo(() => {
    const traites = new Set(
      payouts
        .filter((x) => x.type === "reversement_hotel" && (x.statut === "en_cours" || x.statut === "complete"))
        .flatMap((x) => (x.reference_interne ? x.reference_interne.split(",").map((v) => v.trim()) : [])),
    );
    const parId = new Map((p.data?.hotels ?? []).map((h) => [h.id, h]));
    const groupes = new Map<string, { hotel: HotelPaiementSA; montant: number; ids: string[] }>();
    for (const r of p.data?.reservations ?? []) {
      if (!r.montant_hotel || r.statut_paiement !== "paye" || r.reverse_a_hotel || traites.has(r.id)) continue;
      const hotel = parId.get(r.hotel_id);
      if (!hotel) continue;
      const g = groupes.get(hotel.id) ?? { hotel, montant: 0, ids: [] };
      g.montant += r.montant_hotel;
      g.ids.push(r.id);
      groupes.set(hotel.id, g);
    }
    return [...groupes.values()].sort((a, b) => b.montant - a.montant);
  }, [payouts, p.data]);

  const apres = () => qc.invalidateQueries({ queryKey: ["superadmin"] });

  const payerCommercial = async (c: (typeof commerciauxAPayer)[number]) => {
    setEnvoi(c.id);
    setEchec(null);
    try {
      await creerPayoutSA({
        type: "commission_commercial",
        destinataireId: c.id,
        destinataireNom: `${c.prenom} ${c.nom}`,
        destinataireTelephone: c.telephone,
        operateur: c.operateur_paiement,
        montant: c.gains,
        referenceInterne: `${c.id}:${mois}`,
        description: `Commission ${mois} — ${c.prenom} ${c.nom}`,
      });
      apres();
    } catch {
      setEchec(c.id);
    } finally {
      setEnvoi(null);
    }
  };

  const payerHotel = async (item: (typeof hotelsAReverser)[number]) => {
    const op = item.hotel.operateur_paiement || operateur;
    const tel = item.hotel.telephone_versement || item.hotel.telephone || telephone.trim();
    if (!op || !tel) {
      setEdition(item.hotel.id);
      return;
    }
    setEnvoi(item.hotel.id);
    setEchec(null);
    try {
      await creerPayoutSA({
        type: "reversement_hotel",
        destinataireId: item.hotel.id,
        destinataireNom: item.hotel.nom,
        destinataireTelephone: tel,
        operateur: op,
        montant: item.montant,
        referenceInterne: item.ids.join(","),
        description: `Reversement — ${item.hotel.nom} — ${item.ids.length} réservation(s)`,
      });
      setEdition(null);
      setOperateur("");
      setTelephone("");
      apres();
    } catch {
      setEchec(item.hotel.id);
    } finally {
      setEnvoi(null);
    }
  };

  if (s.isLoading) return <Text style={styles.vide}><Tr>{"Chargement…"}</Tr></Text>;

  return (
    <View style={{ gap: 16 }}>
      {!d?.walletConfigure ? (
        <View style={styles.avertissement}>
          <Icon name="warning" size={20} color="#E08A2E" />
          <View style={{ flex: 1 }}>
            <Text style={[styles.nom, { color: "#E08A2E" }]}><Tr>{"API Jèko non configurée"}</Tr></Text>
            <Text style={styles.detail}>
              <Tr>{"Les paiements sortants (commissions, reversements) seront actifs dès que les clés API Jèko seront ajoutées."}</Tr>
            </Text>
          </View>
        </View>
      ) : (
        (d?.wallets ?? []).map((w) => (
          <View key={w.id} style={[styles.kpi, { backgroundColor: "#0b6b4f", minWidth: undefined }]}>
            <Text style={styles.kpiLibelle}><Tr>{"Solde disponible"}</Tr></Text>
            <Text style={styles.kpiValeur}>
              {w.available_balance.toLocaleString("fr-FR")} {w.currency ?? "XOF"}
            </Text>
            <Text style={styles.kpiSous}>{T("Solde total")} : {w.balance.toLocaleString("fr-FR")}</Text>
          </View>
        ))
      )}

      <View style={{ gap: 10 }}>
        <Text style={styles.sectionTitre}><Tr>{"Commissions à payer ce mois"}</Tr></Text>
        {commerciauxAPayer.length === 0 ? (
          <Text style={styles.detail}><Tr>{"Aucune commission en attente ce mois-ci."}</Tr></Text>
        ) : (
          commerciauxAPayer.map((c) => {
            const manque = !c.operateur_paiement || !c.telephone;
            return (
              <View key={c.id} style={styles.carte}>
                <View style={styles.entre}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nom}>{c.prenom} {c.nom}</Text>
                    <Text style={styles.detail}>
                      {c.telephone ?? T("téléphone manquant")} · {c.operateur_paiement ? libelleOperateur(c.operateur_paiement) : T("opérateur manquant")}
                    </Text>
                  </View>
                  <Text style={styles.montant}>{fcfa(c.gains)}</Text>
                </View>
                <Button
                  label={manque ? "Coordonnées manquantes" : "Payer maintenant"}
                  loading={envoi === c.id}
                  disabled={manque || !d?.walletConfigure || envoi !== null}
                  onPress={() => payerCommercial(c)}
                />
                {echec === c.id ? <Text style={styles.erreur}><Tr>{"Échec du paiement — vérifiez la configuration Jèko."}</Tr></Text> : null}
              </View>
            );
          })
        )}
      </View>

      <View style={{ gap: 10 }}>
        <Text style={styles.sectionTitre}><Tr>{"Reversements hôtels en attente"}</Tr></Text>
        <Text style={styles.detail}>
          <Tr>{"Normalement reversé automatiquement au paiement du client — n'apparaît ici que si ça a échoué (opérateur manquant, Jèko indisponible…)."}</Tr>
        </Text>
        {hotelsAReverser.length === 0 ? (
          <Text style={styles.detail}><Tr>{"Aucun reversement en attente."}</Tr></Text>
        ) : (
          hotelsAReverser.map((item) => {
            const tel = item.hotel.telephone_versement || item.hotel.telephone;
            const manque = !item.hotel.operateur_paiement || !tel;
            const enEdition = edition === item.hotel.id;
            return (
              <View key={item.hotel.id} style={styles.carte}>
                <View style={styles.entre}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nom}>{item.hotel.nom}</Text>
                    <Text style={styles.detail}>
                      {item.ids.length} {T("réservation(s)")} · {tel ?? T("téléphone manquant")} ·{" "}
                      {item.hotel.operateur_paiement ? libelleOperateur(item.hotel.operateur_paiement) : T("opérateur manquant")}
                    </Text>
                  </View>
                  <Text style={styles.montant}>{fcfa(item.montant)}</Text>
                </View>
                {enEdition ? (
                  <View style={{ gap: 8 }}>
                    <View style={styles.rang}>
                      {OPERATEURS.map((o) => (
                        <Pressable key={o.id} onPress={() => setOperateur(o.id)} style={[styles.puce, operateur === o.id && styles.puceActive]}>
                          <Text style={[styles.boutonPetitTexte, operateur === o.id && { color: colors.white }]}>{o.libelle}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <TextInput
                      value={telephone}
                      onChangeText={setTelephone}
                      placeholder={T("Téléphone")}
                      placeholderTextColor={colors.white50}
                      keyboardType="phone-pad"
                      style={[styles.recherche, styles.rechercheTexte]}
                    />
                    <Button
                      label="Confirmer"
                      loading={envoi === item.hotel.id}
                      disabled={!operateur || !telephone.trim() || envoi !== null}
                      onPress={() => payerHotel(item)}
                    />
                  </View>
                ) : (
                  <Button
                    label={manque ? "Compléter" : "Payer maintenant"}
                    loading={envoi === item.hotel.id}
                    disabled={!d?.walletConfigure || envoi !== null}
                    onPress={() => payerHotel(item)}
                  />
                )}
                {echec === item.hotel.id ? <Text style={styles.erreur}><Tr>{"Échec du paiement — vérifiez la configuration Jèko."}</Tr></Text> : null}
              </View>
            );
          })
        )}
      </View>

      <View style={{ gap: 10 }}>
        <Text style={styles.sectionTitre}><Tr>{"Historique des paiements sortants"}</Tr></Text>
        {payouts.length === 0 ? (
          <Text style={styles.detail}><Tr>{"Aucun paiement sortant."}</Tr></Text>
        ) : (
          payouts.map((x) => <LignePayout key={x.id} p={x} />)
        )}
      </View>
    </View>
  );
}

function LignePayout({ p }: { p: PayoutSA }) {
  const st = PAYOUT_STATUT[p.statut] ?? { libelle: p.statut, couleur: colors.white60 };
  return (
    <View style={styles.carte}>
      <View style={styles.entre}>
        <View style={{ flex: 1 }}>
          <Text style={styles.nom} numberOfLines={1}>{p.destinataire_nom}</Text>
          <Text style={styles.detail}>{p.destinataire_telephone} · {p.operateur ? libelleOperateur(p.operateur) : "—"}</Text>
        </View>
        <Text style={styles.montant}>{fcfa(p.montant)}</Text>
      </View>
      <View style={styles.rang}>
        <Text style={styles.detail}><Tr>{PAYOUT_TYPE[p.type] ?? p.type}</Tr></Text>
        <Pastille libelle={st.libelle} couleur={st.couleur} />
        <Text style={styles.detail}>{dateFr(p.created_at)}</Text>
      </View>
      {p.erreur ? <Text style={styles.erreur}>{p.erreur}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, marginTop: 2 },
  kpi: { minWidth: 150, borderRadius: 18, padding: 14, gap: 4 },
  kpiRond: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  kpiLibelle: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12 },
  kpiSous: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  recherche: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, height: 44, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  rechercheTexte: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
  carte: { gap: 8, padding: 14, borderRadius: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  rang: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  montant: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  ref: { flexShrink: 1, color: colors.white50, fontFamily: fonts.interMedium, fontSize: 11, letterSpacing: 0.3 },
  pastille: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 10 },
  boutonPetit: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: colors.white15 },
  boutonPetitTexte: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 12 },
  puce: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: colors.white15, backgroundColor: colors.surface },
  puceActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  sectionTitre: { color: colors.white50, fontFamily: fonts.interSemiBold, fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase" },
  section: { gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.white08 },
  champValeur: { flexShrink: 1, textAlign: "right", fontFamily: fonts.interMedium, fontSize: 13 },
  avertissement: { flexDirection: "row", gap: 12, padding: 14, borderRadius: 16, backgroundColor: "rgba(224,138,46,0.1)", borderWidth: 1, borderColor: "rgba(224,138,46,0.3)" },
  erreur: { color: "#f87171", fontFamily: fonts.inter, fontSize: 12 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", marginTop: 24 },
});
