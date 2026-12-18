import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Stars } from "@/components/ui/Stars";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { useMaintenance, useTraiterDemande, type StatutTicket, type TicketMaintenance } from "@/hooks/pro-equipe";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const STATUTS: Record<StatutTicket, { libelle: string; couleur: string }> = {
  ouvert: { libelle: "Ouvert", couleur: "#EF4444" },
  en_cours: { libelle: "En cours", couleur: colors.amber },
  resolu: { libelle: "Résolu", couleur: colors.success },
  ferme: { libelle: "Fermé", couleur: colors.white50 },
};

const ICONES: Record<string, IconName> = {
  ménage: "cleaning-services", menage: "cleaning-services", réveil: "alarm", reveille: "alarm",
  taxi: "local-taxi", feedback: "star", climatisation: "ac-unit", plomberie: "plumbing",
  "électricité": "lightbulb", électricite: "lightbulb", serrure: "lock", wifi: "wifi", tv: "tv", autre: "build",
};
const COULEURS: Record<string, string> = {
  ménage: "#3B82F6", menage: "#3B82F6", réveil: "#F59E0B", reveille: "#F59E0B", taxi: colors.success, feedback: colors.otelixRed,
};
const SERVICES = ["Tous", "Ménage", "Réveil", "Taxi", "Feedback", "Maintenance"] as const;
type Service = (typeof SERVICES)[number];
const NON_MAINTENANCE = ["ménage", "menage", "réveil", "reveille", "taxi", "feedback"];

/** Note d'un avis client ("Note : 4" dans la description, comme le site). */
const note = (description: string) => {
  const m = description.match(/Note\s*:\s*(\d)/);
  return m ? parseInt(m[1], 10) : null;
};

function ilYa(iso: string, Tauto: (t: string) => string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  const h = Math.floor(m / 60);
  const j = Math.floor(h / 24);
  if (j > 0) return `${Tauto("Il y a")} ${j}j`;
  if (h > 0) return `${Tauto("Il y a")} ${h}h`;
  if (m > 0) return `${Tauto("Il y a")} ${m}min`;
  return Tauto("À l'instant");
}

/** Demandes résolues créées dans les 7 derniers jours (KPI du site). */
function resolusRecents(tickets: TicketMaintenance[]) {
  const limite = Date.now() - 7 * 86400000;
  return tickets.filter((t) => t.statut === "resolu" && new Date(t.created_at).getTime() > limite).length;
}

function correspond(t: TicketMaintenance, s: Service) {
  const k = t.type.toLowerCase();
  if (s === "Tous") return true;
  if (s === "Maintenance") return !NON_MAINTENANCE.includes(k);
  if (s === "Ménage") return k === "ménage" || k === "menage";
  if (s === "Réveil") return k === "réveil" || k === "reveille";
  return k === s.toLowerCase();
}

/**
 * Conciergerie & support (web/app/admin/conciergerie-support) : demandes des
 * clients en temps réel (ménage, réveil, taxi, avis, pannes), satisfaction.
 */
export default function ConciergerieScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const donnees = useMaintenance(hotelId);
  const [service, setService] = useState<Service>("Tous");
  const [statut, setStatut] = useState<StatutTicket | "Tous">("Tous");
  const [recherche, setRecherche] = useState("");
  const [traiter, setTraiter] = useState<TicketMaintenance | null>(null);

  const tickets = useMemo(() => donnees.data?.tickets ?? [], [donnees.data]);
  const lieu = (t: TicketMaintenance) => {
    const ch = donnees.data?.chambres.find((c) => c.id === t.chambre_id);
    return ch ? `${Tauto("Chambre")} ${ch.numero}` : t.zone ?? Tauto("Zone commune");
  };
  const liste = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return tickets.filter((t) => {
      const ch = donnees.data?.chambres.find((c) => c.id === t.chambre_id);
      const zone = ch ? `chambre ${ch.numero}` : t.zone ?? "";
      return (
        (statut === "Tous" || t.statut === statut) &&
        correspond(t, service) &&
        (!q || t.description.toLowerCase().includes(q) || t.type.toLowerCase().includes(q) || zone.toLowerCase().includes(q))
      );
    });
  }, [tickets, statut, service, recherche, donnees.data]);

  const avis = tickets.filter((t) => t.type.toLowerCase() === "feedback");
  const notes = avis.map((t) => note(t.description)).filter((n): n is number => Boolean(n));
  const satisfaction = notes.length ? (notes.reduce((a, b) => a + b, 0) / notes.length).toFixed(1) : "—";
  const urgents = tickets.filter((t) => (t.statut === "ouvert" || t.statut === "en_cours") && t.priorite === "haute").length;

  return (
    <EcranHotel
      titre="Conciergerie"
      chargement={chargement || (Boolean(hotelId) && donnees.isLoading)}
      hotelId={hotelId}
      erreur={donnees.isError}
      onReessayer={() => { donnees.refetch(); }}
    >
      <FlatList
        data={liste}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        refreshing={donnees.isRefetching}
        onRefresh={() => { donnees.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            {urgents ? (
              <View style={styles.urgent}>
                <Icon name="priority-high" size={18} color="#EF4444" />
                <Text style={styles.urgentTexte}>{urgents} {Tauto("demande(s) urgente(s)")}</Text>
              </View>
            ) : null}
            <View style={styles.kpis}>
              <Kpi libelle="Ouverts" valeur={String(tickets.filter((t) => t.statut === "ouvert").length)} couleur="#EF4444" />
              <Kpi libelle="En cours" valeur={String(tickets.filter((t) => t.statut === "en_cours").length)} couleur={colors.amber} />
              <Kpi libelle="Résolus (7j)" valeur={String(resolusRecents(tickets))} couleur={colors.success} />
            </View>
            <View style={styles.kpis}>
              <Kpi libelle="Satisfaction" valeur={satisfaction} couleur={colors.otelixRed} />
              <Kpi libelle="Avis clients" valeur={String(avis.length)} couleur={colors.otelixRed} />
            </View>
            <Field label="Description, chambre…" value={recherche} onChangeText={setRecherche} autoCapitalize="none" />
            <Puces valeur={service} onChange={setService} options={SERVICES.map((s) => ({ cle: s, libelle: s }))} />
            <Puces
              valeur={statut}
              onChange={setStatut}
              options={[
                { cle: "Tous" as const, libelle: "Tous statuts" },
                ...(Object.keys(STATUTS) as StatutTicket[]).map((s) => ({ cle: s, libelle: STATUTS[s].libelle })),
              ]}
            />
            <Text style={stylesPro.section}>{Tauto("Demandes")} ({liste.length})</Text>
          </View>
        }
        ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucune demande dans cette catégorie"}</Tr></Text>}
        renderItem={({ item: t }) => {
          const k = t.type.toLowerCase();
          const couleur = COULEURS[k] ?? "#EF4444";
          const s = STATUTS[t.statut] ?? STATUTS.ouvert;
          const n = k === "feedback" ? note(t.description) : null;
          return (
            <View style={[stylesPro.carte, styles.rangee]}>
              <View style={[styles.icone, { backgroundColor: `${couleur}22` }]}>
                <Icon name={ICONES[k] ?? "build"} size={20} color={couleur} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={stylesPro.ligne}>
                  <Text style={[styles.type, { color: couleur }]}>{t.type} · <Text style={stylesPro.petit}>{lieu(t)}</Text></Text>
                  <Pastille libelle={s.libelle} couleur={s.couleur} />
                </View>
                <Text style={stylesPro.detail}>{t.description}</Text>
                {n ? <Stars count={n} size={14} /> : null}
                {t.notes ? <Text style={styles.note}>📝 {t.notes}</Text> : null}
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.petit}>{t.id.slice(0, 8).toUpperCase()} · {ilYa(t.created_at, Tauto)}</Text>
                  {t.statut !== "ferme" ? (
                    <Pressable onPress={() => setTraiter(t)} hitSlop={8} style={styles.traiter} accessibilityLabel={Tauto("Traiter")}>
                      <Icon name="reply" size={16} />
                      <Text style={styles.traiterTexte}><Tr>{"Traiter"}</Tr></Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </View>
          );
        }}
      />
      {traiter ? <Traiter ticket={traiter} hotelId={hotelId} onClose={() => setTraiter(null)} /> : null}
    </EcranHotel>
  );
}

function Kpi({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]}>{valeur}</Text>
      <Text style={stylesPro.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

function Traiter({ ticket, hotelId, onClose }: { ticket: TicketMaintenance; hotelId: string | null; onClose: () => void }) {
  const { Tauto } = useT();
  const traiter = useTraiterDemande(hotelId);
  const [statut, setStatut] = useState<StatutTicket>(ticket.statut);
  const [notes, setNotes] = useState(ticket.notes ?? "");
  return (
    <Sheet visible onClose={onClose} title="Traiter la demande" subtitle={`${ticket.type} · ${ticket.description.slice(0, 60)}`} icon="support-agent">
      <Text style={stylesPro.section}><Tr>{"Changer le statut"}</Tr></Text>
      <View style={styles.options}>
        {(Object.keys(STATUTS) as StatutTicket[]).map((s) => (
          <Pressable key={s} onPress={() => setStatut(s)} style={[styles.option, statut === s && styles.optionActive]}>
            <Text style={[styles.optionTexte, statut === s && { color: colors.white }]}>{Tauto(STATUTS[s].libelle)}</Text>
          </Pressable>
        ))}
      </View>
      <Field label="Note interne / réponse" value={notes} onChangeText={setNotes} multiline placeholder="Ex: Pris en charge par Marie, intervention prévue à 14h…" />
      <Button
        label="Enregistrer"
        icon="check"
        loading={traiter.isPending}
        onPress={() =>
          traiter.mutate(
            { id: ticket.id, statut, notes },
            { onSuccess: onClose, onError: (e) => alerte("Action impossible", e instanceof Error ? e.message : undefined) },
          )
        }
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  urgent: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 14, backgroundColor: "rgba(239,68,68,0.12)" },
  urgentTexte: { color: "#EF4444", fontFamily: fonts.interBold, fontSize: 14 },
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 2 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 20 },
  rangee: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  icone: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  type: { fontFamily: fonts.interBold, fontSize: 13, flexShrink: 1 },
  note: { color: colors.white60, fontFamily: fonts.interMedium, fontSize: 12, fontStyle: "italic" },
  traiter: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.white10 },
  traiterTexte: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 12 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  optionActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  optionTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
});
