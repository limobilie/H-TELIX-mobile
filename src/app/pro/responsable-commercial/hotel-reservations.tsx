import { useMemo, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BarreRecherche, CarteKpi, RangKpi, Vide, stylesCompta } from "@/components/comptable/Commun";
import { Puces } from "@/components/pro/Commun";
import { BandeauHotel, EcranHotelRC } from "@/components/responsable-commercial/Commun";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { useReservationsRC, type HotelSelectionRC, type ReservationRC } from "@/hooks/responsable-commercial";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** Libellés de web/app/responsable-commercial/(protege)/hotel/reservations. */
const STATUTS: Record<string, { libelle: string; couleur: string }> = {
  confirmee: { libelle: "Confirmée", couleur: "#E5000A" },
  check_in: { libelle: "Arrivé", couleur: "#10B981" },
  check_out: { libelle: "Parti", couleur: "rgba(255,255,255,0.6)" },
  terminee: { libelle: "Terminée", couleur: "rgba(255,255,255,0.6)" },
  annulee: { libelle: "Annulée", couleur: "#f87171" },
  en_attente: { libelle: "En attente", couleur: "#C9943A" },
};
const CANAUX: Record<string, string> = { direct: "Direct", booking: "Booking.com", expedia: "Expedia", walk_in: "Walk-in", phone: "Téléphone", airbnb: "Airbnb" };
const MOYENS: Record<string, string> = {
  especes: "Espèces", orange_money: "Orange Money", mtn_momo: "MTN MoMo", wave: "Wave", moov_money: "Moov Money", carte: "Carte bancaire",
};
const PAIEMENTS: Record<string, { libelle: string; couleur: string }> = {
  paye: { libelle: "Payé", couleur: "#10B981" },
  echoue: { libelle: "Échoué", couleur: "#f87171" },
  en_attente: { libelle: "En attente", couleur: "#C9943A" },
};
const ORDRE = ["confirmee", "check_in", "check_out", "en_attente", "annulee"];
const fcfa = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n)} FCFA`;
const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
const nomChambre = (t: string) => t.replace(/[-_]/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
const nomClient = (r: ReservationRC) => (r.clients ? `${r.clients.prenom} ${r.clients.nom}` : "—");

/** Réservations (consultation seule) — web/app/responsable-commercial/(protege)/hotel/reservations. */
export default function HotelReservationsRC() {
  return <EcranHotelRC titre="Réservations">{(h, changer) => <Contenu hotelRef={h} changer={changer} />}</EcranHotelRC>;
}

function Contenu({ hotelRef, changer }: { hotelRef: HotelSelectionRC; changer: () => void }) {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useReservationsRC(hotelRef.id);
  const [rech, setRech] = useState("");
  const [filtre, setFiltre] = useState("toutes");
  const [detail, setDetail] = useState<ReservationRC | null>(null);
  const resas = useMemo(() => q.data ?? [], [q.data]);

  const stats = useMemo(() => ({
    total: resas.length,
    enCours: resas.filter((r) => r.statut === "check_in").length,
    annulees: resas.filter((r) => r.statut === "annulee").length,
    ca: resas.filter((r) => r.statut !== "annulee").reduce((s, r) => s + (r.montant_total || 0), 0),
  }), [resas]);

  const filtrees = useMemo(() => {
    const r = rech.toLowerCase().trim();
    return resas.filter(
      (x) => (filtre === "toutes" || x.statut === filtre) && (!r || nomClient(x).toLowerCase().includes(r) || (x.chambres?.numero ?? "").toLowerCase().includes(r)),
    );
  }, [resas, rech, filtre]);

  if (q.isLoading) return <Loading />;
  if (q.error) return <Message icon="cloud-off" title="Erreur de chargement." text={q.error instanceof Error ? q.error.message : undefined} actionLabel="Réessayer" onAction={() => q.refetch()} />;

  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <BandeauHotel hotel={hotelRef} onChanger={changer} />
        <RangKpi>
          <CarteKpi libelle="Total" valeur={String(stats.total)} />
          <CarteKpi libelle="En cours" valeur={String(stats.enCours)} />
          <CarteKpi libelle="Annulées" valeur={String(stats.annulees)} />
          <CarteKpi libelle="CA cumulé" valeur={fcfa(stats.ca)} />
        </RangKpi>
        <BarreRecherche valeur={rech} onChange={setRech} placeholder="Rechercher un client, une chambre…" />
        <Puces valeur={filtre} onChange={setFiltre} options={[{ cle: "toutes", libelle: "Toutes" }, ...ORDRE.map((st) => ({ cle: st, libelle: STATUTS[st].libelle }))]} />
        {filtrees.length === 0 ? (
          <Vide texte={resas.length === 0 ? "Aucune réservation pour cet hôtel." : "Aucune réservation ne correspond à ce filtre."} />
        ) : (
          filtrees.map((r) => {
            const st = STATUTS[r.statut];
            return (
              <Pressable key={r.id} onPress={() => setDetail(r)} style={stylesCompta.carte}>
                <View style={stylesCompta.entre}>
                  <Text style={[stylesCompta.nom, { flex: 1 }]} numberOfLines={1}>{nomClient(r)}</Text>
                  <Pastille libelle={st?.libelle ?? r.statut} couleur={st?.couleur ?? colors.white60} />
                </View>
                <Text style={stylesCompta.detail}>
                  {T("Ch.")} {r.chambres?.numero ?? "—"} · {dateFr(r.date_arrivee)} → {dateFr(r.date_depart)}
                </Text>
                <View style={stylesCompta.entre}>
                  <Text style={stylesCompta.montant}>{fcfa(r.montant_total)}</Text>
                  <Text style={[stylesCompta.ref, { textTransform: "capitalize" }]}>{(r.statut_paiement ?? "").replace(/_/g, " ")}</Text>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
      {detail ? <Detail r={detail} onClose={() => setDetail(null)} /> : null}
    </>
  );
}

function Detail({ r, onClose }: { r: ReservationRC; onClose: () => void }) {
  const { T } = useT();
  const st = STATUTS[r.statut];
  const pay = r.statut_paiement ? PAIEMENTS[r.statut_paiement] : undefined;
  return (
    <Sheet visible onClose={onClose} title="Détail réservation" subtitle={`#${r.id.slice(0, 8).toUpperCase()}`} icon="event">
      <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: 12 }}>
        <Bloc icone="person" titre="Client">
          <Ligne libelle="Nom complet" valeur={nomClient(r)} />
          <Ligne
            libelle="Catégorie"
            valeur={r.clients?.tier && r.clients.tier !== "standard" ? <Pastille libelle={r.clients.tier} couleur={colors.otelixRed} /> : T("Standard")}
          />
          {r.clients?.email ? <Ligne libelle="Email" valeur={r.clients.email} /> : null}
          {r.clients?.telephone ? <Ligne libelle="Téléphone" valeur={r.clients.telephone} /> : null}
        </Bloc>
        <Bloc icone="bed" titre="Séjour">
          <Ligne libelle="Chambre" valeur={r.chambres ? `${nomChambre(r.chambres.type)} · N°${r.chambres.numero}` : "—"} />
          <Ligne libelle="Canal" valeur={r.canal ? CANAUX[r.canal] ?? r.canal : "—"} />
          <Ligne libelle="Arrivée" valeur={dateFr(r.date_arrivee)} />
          <Ligne libelle="Départ" valeur={dateFr(r.date_depart)} />
          {r.mode_facturation && r.mode_facturation !== "nuitee" ? (
            <Ligne libelle="Facturation" valeur={<Pastille libelle={r.mode_facturation === "mensuel" ? "Mensuelle" : "À l'heure (passager)"} couleur={colors.otelixRed} />} />
          ) : null}
          <Ligne libelle="Montant total" valeur={<Text style={{ color: colors.success, fontFamily: fonts.interBold }}>{fcfa(r.montant_total)}</Text>} />
          {r.statut_paiement && r.statut_paiement !== "non_requis" ? (
            <Ligne libelle="Paiement en ligne" valeur={<Pastille libelle={pay?.libelle ?? r.statut_paiement} couleur={pay?.couleur ?? colors.white60} />} />
          ) : null}
          {r.geniuspay_reference ? <Ligne libelle="Référence de transaction" valeur={r.geniuspay_reference} /> : null}
          <Ligne libelle="Moyen de paiement" valeur={r.moyen_paiement ? MOYENS[r.moyen_paiement] ?? r.moyen_paiement : T("Non renseigné")} />
          <Ligne libelle="Statut" valeur={<Pastille libelle={st?.libelle ?? r.statut} couleur={st?.couleur ?? colors.white60} />} />
        </Bloc>
        {r.notes ? (
          <Bloc icone="notes" titre="Notes">
            <Text style={[stylesCompta.detail, { color: colors.white }]}>{r.notes}</Text>
          </Bloc>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

function Bloc({ icone, titre, children }: { icone: IconName; titre: string; children: ReactNode }) {
  return (
    <View style={s.bloc}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name={icone} size={15} color={colors.white60} />
        <Text style={s.blocTitre}><Tr>{titre}</Tr></Text>
      </View>
      {children}
    </View>
  );
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: ReactNode }) {
  return (
    <View style={s.ligne}>
      <Text style={s.libelle}><Tr>{libelle}</Tr></Text>
      {typeof valeur === "string" ? <Text style={s.valeur} selectable>{valeur}</Text> : valeur}
    </View>
  );
}

function Pastille({ libelle, couleur }: { libelle: string; couleur: string }) {
  const { T } = useT();
  return (
    <View style={[s.pastille, { backgroundColor: `${couleur}22` }]}>
      <Text style={[s.pastilleTexte, { color: couleur }]}>{T(libelle)}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  bloc: { gap: 8, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.white10 },
  blocTitre: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.6 },
  ligne: { gap: 3 },
  libelle: { color: colors.white50, fontFamily: fonts.inter, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5 },
  valeur: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 14 },
  pastille: { alignSelf: "flex-start", paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 11, textTransform: "capitalize" },
});
