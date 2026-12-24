import { useT } from "@/providers/LangProvider";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AvisSheet } from "@/components/hotels/AvisSheet";
import { ReservationsAnnulables } from "@/components/reservation/ReservationsAnnulables";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Message } from "@/components/ui/States";
import { useClientStays, useMesAvis } from "@/hooks/queries";
import { capitaliser, dateCourte, fcfa } from "@/lib/format";
import type { SejourTimeline } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

type Filtre = "all" | "upcoming" | "past" | "reviews";

const STATUTS: Record<string, { label: string; color: string }> = {
  confirmee: { label: "Confirmée", color: colors.success },
  en_attente: { label: "En attente", color: colors.amber },
  en_cours: { label: "En cours", color: colors.otelixRed },
  check_in: { label: "En cours", color: colors.otelixRed },
  terminee: { label: "Terminée", color: colors.white50 },
  check_out: { label: "Terminée", color: colors.white50 },
  annulee: { label: "Annulée", color: colors.white50 },
};

// Mêmes découpages que web/app/client/carnet-voyage.
const estAVenir = (s: SejourTimeline) => ["confirmee", "en_cours", "check_in"].includes(s.statut ?? "");
const estPasse = (s: SejourTimeline) => ["terminee", "check_out"].includes(s.statut ?? "");

/**
 * Carnet de voyage — port de web/app/client/carnet-voyage : séjours réels
 * (GET /api/client/analytics), filtres À venir / Passés / À évaluer,
 * recherche, reçu de séjour et avis sur un séjour terminé.
 */
export default function CarnetScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const sejours = useClientStays();
  const avis = useMesAvis();
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [recherche, setRecherche] = useState("");
  const [recu, setRecu] = useState<SejourTimeline | null>(null);
  const [aEvaluer, setAEvaluer] = useState<SejourTimeline | null>(null);

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Carnet de voyage" />
        <Message icon="menu-book" title="Carnet de voyage" text="Connectez-vous pour retrouver vos séjours et vos avis." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }

  // Un séjour est « évalué » si un avis porte sur sa réservation, ou sur son hôtel (comme le web).
  const evalues = new Set<string>();
  for (const a of avis.data ?? []) {
    if (a.reservation_id) evalues.add(a.reservation_id);
    const hotelId = a.hotel_id ?? a.hotels?.id;
    if (hotelId) evalues.add(`hotel_${hotelId}`);
  }
  const aUnAvis = (s: SejourTimeline) => evalues.has(s.id) || (s.hotelId ? evalues.has(`hotel_${s.hotelId}`) : false);

  const tous = sejours.data?.sejours ?? [];
  const aVenir = tous.filter(estAVenir);
  const passes = tous.filter(estPasse);
  const enAttenteAvis = passes.filter((s) => !aUnAvis(s));

  const q = recherche.trim().toLowerCase();
  const liste = tous.filter((s) => {
    if (filtre === "upcoming" && !estAVenir(s)) return false;
    if (filtre === "past" && !estPasse(s)) return false;
    if (filtre === "reviews" && (!estPasse(s) || aUnAvis(s))) return false;
    if (!q) return true;
    return [s.hotelNom, s.ville, s.pays, s.chambreType].some((v) => (v ?? "").toLowerCase().includes(q));
  });

  const FILTRES: { id: Filtre; label: string; nb: number }[] = [
    { id: "all", label: "Tous", nb: tous.length },
    { id: "upcoming", label: "À venir", nb: aVenir.length },
    { id: "past", label: "Passés", nb: passes.length },
    { id: "reviews", label: "À évaluer", nb: enAttenteAvis.length },
  ];

  return (
    <View style={styles.page}>
      <ScreenHeader title="Carnet de voyage" />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={sejours.isRefetching || avis.isRefetching}
            onRefresh={() => {
              sejours.refetch();
              avis.refetch();
            }}
            tintColor={colors.white}
          />
        }
      >
        <Text style={styles.sub}><Tr>{"Vos séjours hôteliers, réservations en direct et avis."}</Tr></Text>

        <ReservationsAnnulables />

        <View style={styles.tuiles}>
          <Tuile icon="event" valeur={aVenir.length} label="À venir" />
          <Tuile icon="history" valeur={passes.length} label="Historique" />
          <Tuile icon="rate-review" valeur={enAttenteAvis.length} label="À évaluer" accent={enAttenteAvis.length > 0} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTRES.map((f) => (
            <Pressable key={f.id} onPress={() => setFiltre(f.id)} style={[styles.chip, filtre === f.id && styles.chipOn]} accessibilityRole="tab" accessibilityState={{ selected: filtre === f.id }}>
              <Text style={[styles.chipText, filtre === f.id && { color: colors.white }]}>
                {f.label} {f.nb > 0 ? `(${f.nb})` : ""}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.recherche}>
          <Icon name="search" size={18} color={colors.white60} />
          <TextInput value={recherche} onChangeText={setRecherche} placeholder={T("Hôtel, ville, type de chambre…")} placeholderTextColor={colors.white50} style={styles.input} returnKeyType="search" />
          {recherche ? (
            <Pressable onPress={() => setRecherche("")} hitSlop={8} accessibilityLabel={T("Effacer")}>
              <Icon name="close" size={16} color={colors.white50} />
            </Pressable>
          ) : null}
        </View>

        {sejours.isLoading ? (
          <ActivityIndicator color={colors.white} style={{ marginTop: 32 }} />
        ) : sejours.isError ? (
          <Message icon="error-outline" title="Carnet indisponible" actionLabel="Réessayer" onAction={() => sejours.refetch()} />
        ) : liste.length === 0 ? (
          <View style={styles.vide}>
            <Icon name="luggage" size={42} color={colors.white20} />
            <Text style={styles.videTitre}><Tr>{"Aucun séjour trouvé"}</Tr></Text>
            <Button label="Explorer les hôtels" icon="arrow-forward" onPress={() => router.push("/hotels")} />
          </View>
        ) : (
          liste.map((s) => (
            <CarteSejour key={s.id} s={s} evalue={aUnAvis(s)} onRecu={() => setRecu(s)} onAvis={() => setAEvaluer(s)} />
          ))
        )}
      </ScrollView>

      <RecuSheet sejour={recu} onClose={() => setRecu(null)} />
      {aEvaluer?.hotelId ? (
        <AvisSheet visible onClose={() => setAEvaluer(null)} hotelId={aEvaluer.hotelId} hotelNom={aEvaluer.hotelNom ?? ""} reservationId={aEvaluer.id} />
      ) : null}
    </View>
  );
}

function Tuile({ icon, valeur, label, accent = false }: { icon: IconName; valeur: number; label: string; accent?: boolean }) {
  return (
    <View style={[styles.tuile, accent && { borderColor: "rgba(229,0,10,0.4)" }]}>
      <Icon name={icon} size={18} color={accent ? colors.otelixRed : colors.white60} />
      <Text style={styles.tuileValeur}>{valeur}</Text>
      <Text style={styles.tuileLabel}><Tr>{label}</Tr></Text>
    </View>
  );
}

function CarteSejour({ s, evalue, onRecu, onAvis }: { s: SejourTimeline; evalue: boolean; onRecu: () => void; onAvis: () => void }) {
  const { T } = useT();
  const statut = STATUTS[s.statut ?? ""] ?? { label: s.statut ?? "", color: colors.white50 };
  const lieu = [capitaliser(s.ville), capitaliser(s.pays)].filter(Boolean).join(", ");
  return (
    <View style={styles.carte}>
      <Pressable disabled={!s.hotelId} onPress={() => s.hotelId && router.push(`/hotels/${s.hotelId}`)} style={styles.carteHaut}>
        <View style={styles.carteImg}>
          {s.coverUrl ? <Image source={{ uri: s.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="hotel" size={28} color={colors.white20} />}
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.nom} numberOfLines={1}>{s.hotelNom || T("Établissement")}</Text>
          {lieu ? <Text style={styles.muted} numberOfLines={1}>{lieu}</Text> : null}
          <Text style={styles.dates}>
            {dateCourte(s.dateArrivee)} → {dateCourte(s.dateDepart)}
            {s.nuits ? ` · ${T(s.nuits > 1 ? "{n} nuits" : "{n} nuit", { n: s.nuits })}` : ""}
          </Text>
          <View style={styles.ligne}>
            <Text style={[styles.badge, { color: statut.color, borderColor: statut.color }]}>{statut.label}</Text>
            {typeof s.montantTotal === "number" ? <Text style={styles.montant}>{fcfa(s.montantTotal)}</Text> : null}
          </View>
        </View>
      </Pressable>
      <View style={styles.actions}>
        <Pressable onPress={onRecu} style={styles.action} accessibilityRole="button">
          <Icon name="receipt-long" size={16} color={colors.white70} />
          <Text style={styles.actionText}><Tr>{"Reçu de séjour"}</Tr></Text>
        </Pressable>
        {estPasse(s) ? (
          evalue ? (
            <View style={styles.action}>
              <Icon name="check-circle" size={16} color={colors.success} />
              <Text style={[styles.actionText, { color: colors.success }]}><Tr>{"Avis déposé"}</Tr></Text>
            </View>
          ) : s.hotelId ? (
            <Pressable onPress={onAvis} style={[styles.action, styles.actionAvis]} accessibilityRole="button">
              <Icon name="rate-review" size={16} color={colors.white} />
              <Text style={[styles.actionText, { color: colors.white }]}><Tr>{"Laisser un avis"}</Tr></Text>
            </Pressable>
          ) : null
        ) : null}
      </View>
    </View>
  );
}

function RecuSheet({ sejour: s, onClose }: { sejour: SejourTimeline | null; onClose: () => void }) {
  if (!s) return null;
  const lieu = [capitaliser(s.ville), capitaliser(s.pays)].filter(Boolean).join(", ");
  const chambre = [s.chambreType, s.chambreNumero ? `n°${s.chambreNumero}` : ""].filter(Boolean).join(" ");
  const lignes: [string, string][] = [
    ["Établissement", s.hotelNom || "—"],
    ["Destination", lieu || "—"],
    ["Arrivée", dateCourte(s.dateArrivee)],
    ["Départ", dateCourte(s.dateDepart)],
    ["Durée", s.nuits ? `${s.nuits} nuit${s.nuits > 1 ? "s" : ""}` : "—"],
    ["Chambre", chambre || "—"],
    ["Statut", STATUTS[s.statut ?? ""]?.label ?? s.statut ?? "—"],
  ];
  const total = typeof s.montantTotal === "number" ? fcfa(s.montantTotal) : "—";
  const partager = () =>
    Share.share({
      message: [`Reçu de séjour OTELIX — réf. ${s.id.slice(0, 8).toUpperCase()}`, ...lignes.map(([k, v]) => `${k} : ${v}`), `Montant total : ${total}`].join("\n"),
    }).catch(() => {});

  return (
    <Sheet visible onClose={onClose} title="Reçu de séjour" subtitle={`Réf. ${s.id.slice(0, 8).toUpperCase()}`} icon="receipt-long">
      <View style={styles.recu}>
        {lignes.map(([k, v]) => (
          <View key={k} style={styles.recuLigne}>
            <Text style={styles.recuCle}>{k}</Text>
            <Text style={styles.recuVal} numberOfLines={2}>{v}</Text>
          </View>
        ))}
        <View style={[styles.recuLigne, styles.recuTotal]}>
          <Text style={styles.recuTotalCle}><Tr>{"Montant total"}</Tr></Text>
          <Text style={styles.recuTotalVal}>{total}</Text>
        </View>
      </View>
      <Button label="Partager le reçu" icon="share" onPress={partager} />
      <Button label="Fermer" variant="secondary" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  sub: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  tuiles: { flexDirection: "row", gap: 10 },
  tuile: { flex: 1, alignItems: "center", gap: 3, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  tuileValeur: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 22 },
  tuileLabel: { color: colors.white60, fontFamily: fonts.interMedium, fontSize: 11 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  chipOn: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  chipText: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 12 },
  recherche: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  input: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 14, paddingVertical: 10 },
  vide: { alignItems: "center", gap: 10, paddingVertical: 40 },
  videTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  carte: { borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08, overflow: "hidden" },
  carteHaut: { flexDirection: "row", gap: 12, padding: 12 },
  carteImg: { width: 84, height: 84, borderRadius: 12, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.white08 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  muted: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  dates: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  ligne: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  badge: { fontFamily: fonts.interSemiBold, fontSize: 11, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1, overflow: "hidden" },
  montant: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13 },
  actions: { flexDirection: "row", borderTopWidth: 1, borderTopColor: colors.white08 },
  action: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 11 },
  actionAvis: { backgroundColor: colors.otelixRed },
  actionText: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 12 },
  recu: { borderRadius: 14, borderWidth: 1, borderColor: colors.white10, overflow: "hidden" },
  recuLigne: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.white08 },
  recuCle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  recuVal: { flex: 1, textAlign: "right", color: colors.white, fontFamily: fonts.interMedium, fontSize: 13 },
  recuTotal: { borderBottomWidth: 0, backgroundColor: colors.white08 },
  recuTotalCle: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  recuTotalVal: { color: colors.otelixRed, fontFamily: fonts.syneBold, fontSize: 16 },
});
