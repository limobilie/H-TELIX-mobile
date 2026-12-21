import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { COULEURS_SA, EcranSuperadmin } from "@/components/superadmin/Commun";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useLogsSA, type DonneesLogsSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { partagerCsv } from "@/lib/csv";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Niveau = "info" | "success" | "warning" | "error";
type Categorie = "reservation" | "hotel" | "abonnement" | "utilisateur" | "maintenance" | "room_service" | "systeme";
type Log = { id: string; ts: string; categorie: Categorie; action: string; detail: string; acteur: string; niveau: Niveau; meta?: string };

const AVERTISSEMENT = "#F97316";
const CATEGORIES: Record<Categorie, { libelle: string; icone: IconName; couleur: string }> = {
  reservation: { libelle: "Réservation", icone: "calendar-month", couleur: colors.white },
  hotel: { libelle: "Hôtel", icone: "apartment", couleur: COULEURS_SA.bleu },
  abonnement: { libelle: "Abonnement", icone: "receipt-long", couleur: colors.otelixRed },
  utilisateur: { libelle: "Utilisateur", icone: "person", couleur: COULEURS_SA.violet },
  maintenance: { libelle: "Maintenance", icone: "build", couleur: colors.error },
  room_service: { libelle: "Room Service", icone: "room-service", couleur: COULEURS_SA.emeraude },
  systeme: { libelle: "Système", icone: "terminal", couleur: colors.white60 },
};
const NIVEAUX: Record<Niveau, string> = { info: colors.white, success: COULEURS_SA.emeraude, warning: AVERTISSEMENT, error: colors.error };
const NIVEAU_RESA: Record<string, Niveau> = { confirmee: "success", check_in: "success", check_out: "info", annulee: "error", en_attente: "warning" };
const NIVEAU_TICKET: Record<string, Niveau> = { ouvert: "warning", en_cours: "info", resolu: "success", ferme: "info" };
const NIVEAU_PRIORITE: Record<string, Niveau> = { critique: "error", haute: "warning", moyenne: "info", basse: "info" };
const PAS = 20;

const dateComplete = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function construireLogs(d: DonneesLogsSA, T: (t: string, v?: Record<string, string | number>) => string): Log[] {
  const hotels = new Map(d.hotels.map((h) => [h.id, h]));
  const plan = (p: string) => (p === "prestige" ? T("OTELIX PRESTIGE") : T("OTELIX PRIVILÈGE"));
  const nomHotel = (id: string | null | undefined) => (id ? hotels.get(id)?.nom : undefined);
  const e: Log[] = [];

  const statutResa: Record<string, string> = {
    confirmee: T("confirmée"), check_in: T("check-in effectué"), check_out: T("check-out effectué"), annulee: T("annulée"), en_attente: T("en attente"),
  };
  d.reservations.forEach((r) =>
    e.push({
      id: `res-${r.id}`, ts: r.updated_at ?? r.created_at, categorie: "reservation",
      action: T("Réservation {statut}", { statut: statutResa[r.statut] ?? r.statut }),
      detail: `${nomHotel(r.hotel_id) ?? T("Hôtel inconnu")} · ${(r.montant_total ?? 0).toLocaleString("fr-FR")} FCFA · ${T("via")} ${r.canal}`,
      acteur: nomHotel(r.hotel_id) ?? T("Système"), niveau: NIVEAU_RESA[r.statut] ?? "info", meta: r.id,
    }),
  );
  d.hotels.forEach((h) => {
    e.push({
      id: `hotel-created-${h.id}`, ts: h.created_at, categorie: "hotel", action: T("Hôtel inscrit sur la plateforme"),
      detail: `${h.nom} · ${h.pays} · ${T("plan")} ${plan(h.plan)}`, acteur: T("Super Admin"), niveau: "success", meta: h.id,
    });
    if (h.statut === "suspendu")
      e.push({
        id: `hotel-suspended-${h.id}`, ts: h.updated_at ?? h.created_at, categorie: "hotel", action: T("Hôtel suspendu"),
        detail: `${h.nom} · ${T("accès à la plateforme bloqué")}`, acteur: T("Super Admin"), niveau: "error", meta: h.id,
      });
  });
  d.abonnements.forEach((a) => {
    const nom = nomHotel(a.hotel_id) ?? T("Hôtel inconnu");
    e.push({
      id: `abo-created-${a.id}`, ts: a.created_at, categorie: "abonnement", action: T("Abonnement souscrit"),
      detail: `${nom} · ${plan(a.plan)} · ${a.montant?.toLocaleString("fr-FR") ?? "—"} FCFA`, acteur: T("Super Admin"), niveau: "success", meta: a.id,
    });
    if (a.expires_at && new Date(a.expires_at) < new Date())
      e.push({
        id: `abo-expired-${a.id}`, ts: a.expires_at, categorie: "abonnement", action: T("Abonnement expiré"),
        detail: `${nom} · ${plan(a.plan)} · ${T("expiré le")} ${new Date(a.expires_at).toLocaleDateString("fr-FR")}`, acteur: T("Système"), niveau: "warning", meta: a.id,
      });
    if (a.statut === "suspendu")
      e.push({
        id: `abo-suspended-${a.id}`, ts: a.created_at, categorie: "abonnement", action: T("Abonnement suspendu"),
        detail: `${nom} · ${plan(a.plan)}`, acteur: T("Système"), niveau: "error", meta: a.id,
      });
  });
  const roles: Record<string, string> = { superadmin: T("Super Admin"), hotel_admin: T("Propriétaire"), hotel_staff: T("Staff hôtel"), client: T("Client") };
  d.profiles.forEach((p) => {
    const h = nomHotel(p.hotel_id);
    e.push({
      id: `profile-${p.id}`, ts: p.created_at, categorie: "utilisateur", action: T("Nouveau compte créé"),
      detail: `${p.prenom} ${p.nom} · ${roles[p.role] ?? p.role}${h ? ` · ${h}` : ""}`, acteur: T("Super Admin"), niveau: "info", meta: p.id,
    });
  });
  d.tickets.forEach((t) => {
    const niveau = t.priorite === "critique" || t.priorite === "haute" ? NIVEAU_PRIORITE[t.priorite] : NIVEAU_TICKET[t.statut] ?? "info";
    const statut = t.statut === "resolu" ? T("résolu") : t.statut === "en_cours" ? T("en cours") : T("ouvert");
    e.push({
      id: `ticket-${t.id}`, ts: t.updated_at ?? t.created_at, categorie: "maintenance", action: T("Ticket maintenance {statut}", { statut }),
      detail: `${nomHotel(t.hotel_id) ?? T("Hôtel inconnu")} · ${t.type}${t.zone ? ` · ${t.zone}` : ""} · ${T("priorité")} ${t.priorite}`,
      acteur: nomHotel(t.hotel_id) ?? T("Système"), niveau, meta: t.id,
    });
  });
  const statutCmd: Record<string, string> = {
    en_attente: T("en attente"), en_preparation: T("en préparation"), en_livraison: T("en livraison"), livre: T("livrée"), annule: T("annulée"),
  };
  d.commandes.forEach((c) =>
    e.push({
      id: `cmd-${c.id}`, ts: c.updated_at ?? c.created_at, categorie: "room_service",
      action: T("Commande room service {statut}", { statut: statutCmd[c.statut] ?? c.statut }),
      detail: `${nomHotel(c.hotel_id) ?? T("Hôtel inconnu")} · ${(c.montant_total ?? 0).toLocaleString("fr-FR")} FCFA`,
      acteur: nomHotel(c.hotel_id) ?? T("Système"), niveau: c.statut === "annule" ? "error" : c.statut === "livre" ? "success" : "info", meta: c.id,
    }),
  );
  // Journal système : actions superadmin réellement enregistrées.
  d.systemLogs.forEach((s) =>
    e.push({ id: `sys-${s.id}`, ts: s.created_at, categorie: "systeme", action: s.action, detail: s.detail, acteur: s.actor_name, niveau: s.level, meta: s.id }),
  );
  return e.sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime());
}

/** Journal d'activité — portage de web/app/superadmin/logs. */
export default function SuperadminLogs() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useLogsSA();
  const [recherche, setRecherche] = useState("");
  const [categorie, setCategorie] = useState<Categorie | "tous">("tous");
  const [niveau, setNiveau] = useState<Niveau | "tous">("tous");
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [limite, setLimite] = useState(PAS);

  const logs = useMemo(() => (q.data ? construireLogs(q.data, T) : []), [q.data, T]);
  const filtres = useMemo(() => {
    const r = recherche.toLowerCase();
    return logs.filter(
      (l) =>
        (!r || l.action.toLowerCase().includes(r) || l.detail.toLowerCase().includes(r) || l.acteur.toLowerCase().includes(r)) &&
        (categorie === "tous" || l.categorie === categorie) &&
        (niveau === "tous" || l.niveau === niveau),
    );
  }, [logs, recherche, categorie, niveau]);
  const visibles = useMemo(() => filtres.slice(0, limite), [filtres, limite]);
  const compte = (fn: (l: Log) => boolean) => logs.filter(fn).length;

  const exporter = async () => {
    try {
      await partagerCsv("OTELIX_Logs", [["Date", "Action", "Détail", "Niveau", "Acteur"], ...filtres.map((l) => [dateComplete(l.ts), l.action, l.detail, l.niveau, l.acteur])]);
    } catch {
      alerte("Export impossible");
    }
  };

  const kpis: { icone: IconName; libelle: string; valeur: number; fond: string }[] = [
    { icone: "list-alt", libelle: "Événements total", valeur: logs.length, fond: "#1a1d26" },
    { icone: "check-circle", libelle: "Succès", valeur: compte((l) => l.niveau === "success"), fond: "#0b7a57" },
    { icone: "warning", libelle: "Avertissements", valeur: compte((l) => l.niveau === "warning"), fond: AVERTISSEMENT },
    { icone: "error", libelle: "Erreurs", valeur: compte((l) => l.niveau === "error"), fond: "#a3000a" },
    { icone: "calendar-month", libelle: "Réservations", valeur: compte((l) => l.categorie === "reservation"), fond: "#2c55ad" },
    { icone: "apartment", libelle: "Hôtels", valeur: compte((l) => l.categorie === "hotel"), fond: "#1a1d26" },
    { icone: "receipt-long", libelle: "Abonnements", valeur: compte((l) => l.categorie === "abonnement"), fond: "#a3000a" },
    { icone: "build", libelle: "Maintenance", valeur: compte((l) => l.categorie === "maintenance"), fond: "#0b7a57" },
  ];

  return (
    <EcranSuperadmin titre="Journal d'activité" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={visibles}
        keyExtractor={(l) => l.id}
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        refreshing={q.isRefetching}
        onRefresh={() => { q.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 4 }}>
            <View style={styles.entre}>
              <View style={{ flex: 1 }}>
                <Text style={styles.h1}><Tr>{"Journal d'activité"}</Tr></Text>
                <Text style={styles.petit}>{logs.length} {T("événements · toutes sources confondues")}</Text>
              </View>
              <Pressable onPress={exporter} style={styles.csv}>
                <Icon name="table-view" size={16} color={colors.white} />
                <Text style={styles.csvTexte}>CSV</Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {kpis.map((k) => (
                <View key={k.libelle} style={[styles.kpi, { backgroundColor: k.fond }]}>
                  <Icon name={k.icone} size={18} color={colors.white} />
                  <Text style={styles.kpiValeur}>{k.valeur}</Text>
                  <Text style={styles.kpiLibelle}>{T(k.libelle)}</Text>
                </View>
              ))}
            </ScrollView>
            <View style={styles.recherche}>
              <Icon name="search" size={18} color={colors.white60} />
              <TextInput
                value={recherche}
                onChangeText={(t) => { setRecherche(t); setLimite(PAS); }}
                placeholder={T("Rechercher dans les logs…")}
                placeholderTextColor={colors.white50}
                style={styles.saisie}
              />
            </View>
            <Puces
              valeur={categorie}
              onChange={(v) => { setCategorie(v); setLimite(PAS); }}
              options={[
                { cle: "tous" as const, libelle: "Toutes catégories" },
                ...(Object.keys(CATEGORIES) as Categorie[]).map((c) => ({ cle: c, libelle: CATEGORIES[c].libelle, nombre: compte((l) => l.categorie === c) })),
              ]}
            />
            <Puces
              valeur={niveau}
              onChange={(v) => { setNiveau(v); setLimite(PAS); }}
              options={[
                { cle: "tous" as const, libelle: "Tous", nombre: logs.length },
                ...(["success", "info", "warning", "error"] as const).map((n) => ({ cle: n, libelle: n, nombre: compte((l) => l.niveau === n) })),
              ]}
            />
            <View style={styles.entre}>
              <Text style={styles.compte}>{filtres.length} {T("événement(s)")} · {T("Tri : plus récent en premier")}</Text>
              {ouvert ? (
                <Pressable onPress={() => setOuvert(null)}>
                  <Text style={styles.petit}><Tr>{"Tout réduire"}</Tr></Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={{ alignItems: "center", paddingVertical: 40, gap: 8 }}>
            <Icon name="manage-search" size={44} color={colors.white20} />
            <Text style={styles.petit}>{logs.length === 0 ? T("Aucune donnée disponible pour le moment.") : T("Aucun log ne correspond à ces filtres.")}</Text>
          </View>
        }
        ListFooterComponent={
          filtres.length > limite ? (
            <Pressable onPress={() => setLimite((l) => l + PAS)} style={styles.plus}>
              <Text style={styles.csvTexte}>{T("Voir plus")} ({filtres.length - limite})</Text>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item: l }) => {
          const c = CATEGORIES[l.categorie];
          const deplie = ouvert === l.id;
          return (
            <Pressable onPress={() => setOuvert(deplie ? null : l.id)} style={[styles.log, deplie && { backgroundColor: colors.white08 }]}>
              <View style={[styles.point, { backgroundColor: NIVEAUX[l.niveau] }]} />
              <View style={[styles.icone, { backgroundColor: `${c.couleur}1f` }]}>
                <Icon name={c.icone} size={15} color={c.couleur} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.rang}>
                  <Text style={styles.action}>{l.action}</Text>
                  <Text style={[styles.badge, { color: NIVEAUX[l.niveau], backgroundColor: `${NIVEAUX[l.niveau]}1a` }]}>{l.niveau}</Text>
                  <Text style={styles.badge}>{T(c.libelle)}</Text>
                </View>
                <Text style={styles.petit} numberOfLines={deplie ? undefined : 1}>{l.detail}</Text>
                <Text style={styles.horodatage}>{l.acteur} · {dateComplete(l.ts)}</Text>
                {deplie ? (
                  <View style={styles.details}>
                    <Detail libelle={T("Acteur :")} valeur={l.acteur} />
                    <Detail libelle={T("Détail :")} valeur={l.detail} />
                    {l.meta ? <Detail libelle={T("ID :")} valeur={l.meta} mono /> : null}
                    <Detail libelle={T("Horodatage :")} valeur={dateComplete(l.ts)} />
                  </View>
                ) : null}
              </View>
              <Icon name={deplie ? "expand-less" : "expand-more"} size={18} color={colors.white50} />
            </Pressable>
          );
        }}
      />
    </EcranSuperadmin>
  );
}

function Detail({ libelle, valeur, mono = false }: { libelle: string; valeur: string; mono?: boolean }) {
  return (
    <Text style={styles.detailTexte}>
      <Text style={{ color: colors.white60, fontFamily: fonts.interSemiBold }}>{libelle} </Text>
      <Text style={mono ? { fontSize: 11 } : null} selectable>{valeur}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  petit: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  rang: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  csv: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.white15 },
  csvTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  kpi: { width: 128, gap: 4, padding: 12, borderRadius: 16 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22, marginTop: 4 },
  kpiLibelle: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
  recherche: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.white15 },
  saisie: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
  compte: { flex: 1, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  log: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(16,18,26,0.85)" },
  point: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  icone: { width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  action: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  badge: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 10, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: colors.white08, overflow: "hidden" },
  horodatage: { color: colors.white50, fontFamily: fonts.inter, fontSize: 10 },
  details: { gap: 4, marginTop: 6, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.white10 },
  detailTexte: { color: colors.white, fontFamily: fonts.inter, fontSize: 12 },
  plus: { alignItems: "center", paddingVertical: 12, marginTop: 6, borderRadius: 12, borderWidth: 1, borderColor: colors.white15 },
});
