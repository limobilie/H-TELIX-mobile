import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { iconeMaterial } from "@/components/hotels/BadgeEtablissement";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Loading, Message } from "@/components/ui/States";
import { useClocheHotel, type ElementCloche } from "@/hooks/cloche-hotel";
import { useNotifications } from "@/hooks/queries";
import { api, ApiError } from "@/lib/api";
import { dateCourte } from "@/lib/format";
import { ecranPourCheminSite, estUuid } from "@/lib/liens";
import type { ClientNotification } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts, TAB_BAR_HEIGHT } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { useT } from "@/providers/LangProvider";

function icone(type: string): IconName {
  if (type.includes("reservation") || type.includes("sejour")) return "event";
  if (type.includes("like")) return "favorite";
  if (type.includes("comment")) return "chat-bubble";
  if (type.includes("abonn") || type.includes("follow")) return "people";
  if (type.includes("paiement")) return "credit-card";
  return "notifications";
}

/**
 * Notifications du compte (/api/client/notifications), marquées lues à
 * l'ouverture. Compte hôtel : l'activité de l'établissement (réservations,
 * arrivées, départs, tickets, room service, abonnés, avis) est regroupée dans
 * la même liste, par date (/api/hotel/cloche, comme le web).
 */
export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const { data, isLoading, isError, refetch, isRefetching } = useNotifications();
  const cloche = useClocheHotel();
  const seuilHotel = cloche.luJusquau ? new Date(cloche.luJusquau).getTime() : 0;
  const entrees: Entree[] = [
    ...(data?.notifications ?? []).map((n) => ({ kind: "client" as const, n, date: n.created_at })),
    ...cloche.elements.map((el) => ({ kind: "hotel" as const, el, date: el.date, nonLu: new Date(el.date).getTime() > seuilHotel })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const { nonLues: nonLuesHotel, toutLire: lireHotel } = cloche;

  // Comme le centre de notifications web : tout est marqué lu à la consultation.
  useFocusEffect(
    useCallback(() => {
      if (!session || !data?.unreadCount) return;
      api("/api/client/notifications", { method: "POST", body: { action: "mark_read" } })
        .then(() => queryClient.invalidateQueries({ queryKey: ["client", "notifications"] }))
        .catch(() => {});
    }, [session, data?.unreadCount, queryClient]),
  );
  // La consultation marque aussi lue l'activité de l'hôtel (date « lu jusqu'au » côté serveur).
  useFocusEffect(
    useCallback(() => {
      if (nonLuesHotel > 0) lireHotel();
    }, [nonLuesHotel, lireHotel]),
  );

  if (!session) {
    return (
      <Message icon="notifications" title="Notifications" text="Connectez-vous pour suivre vos réservations." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
    );
  }
  if (isLoading || cloche.chargement) return <Loading />;
  if (isError) return <Message icon="wifi-off" title="Notifications indisponibles" actionLabel="Réessayer" onAction={() => refetch()} />;

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      data={entrees}
      keyExtractor={(e) => (e.kind === "hotel" ? e.el.id : e.n.id)}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: TAB_BAR_HEIGHT + insets.bottom + 24, paddingHorizontal: 16, gap: 10, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); if (cloche.estHotel) cloche.actualiser(); }} tintColor={colors.white} />}
      ListHeaderComponent={<Text style={styles.title}><Tr>{"Notifications"}</Tr></Text>}
      ListEmptyComponent={<Text style={styles.empty}><Tr>{"Aucune notification pour le moment."}</Tr></Text>}
      renderItem={({ item }) => (item.kind === "hotel" ? <LigneHotel el={item.el} nonLu={item.nonLu} /> : <Ligne n={item.n} />)}
    />
  );
}

type Entree = { kind: "client"; n: ClientNotification; date: string } | { kind: "hotel"; el: ElementCloche; date: string; nonLu: boolean };

/** Activité de l'établissement (compte hôtel) : ouvre l'écran natif concerné. */
function LigneHotel({ el, nonLu }: { el: ElementCloche; nonLu: boolean }) {
  const { Tauto } = useT();
  const couleur = el.couleur === "#FFFFFF" ? colors.otelixRed : el.couleur;
  return (
    <Pressable disabled={!el.ecranMobile} onPress={() => el.ecranMobile && router.push(el.ecranMobile as never)} style={[styles.item, nonLu && styles.itemNonLu]}>
      <View style={[styles.icon, { backgroundColor: `${couleur}22` }]}>
        <Icon name={iconeMaterial(el.icone, "notifications")} size={20} color={couleur} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.etiquette, { color: couleur }]}><Tr>{"Mon établissement"}</Tr></Text>
        <Text style={styles.itemTitle}>{Tauto(el.titre)}</Text>
        <Text style={styles.itemText}>{el.texte}</Text>
        <Text style={styles.date}>{dateCourte(el.date)}</Text>
      </View>
      {nonLu ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

/** Écran ouvert au toucher : lien de la notification, sinon vidéo, abonné ou hôtel. */
function cible(n: ClientNotification): string | null {
  const m = n.metadata ?? {};
  const lien = typeof m.lien === "string" ? ecranPourCheminSite(m.lien) : null;
  if (lien) return lien;
  if (typeof m.video_id === "string" && estUuid(m.video_id)) return `/?video=${m.video_id}`;
  if (typeof m.live_id === "string" && estUuid(m.live_id)) return `/lives/${m.live_id}`;
  if (typeof m.follower_id === "string" && estUuid(m.follower_id)) return `/voyageurs/${m.follower_id}`;
  return n.hotel_id ? `/hotels/${n.hotel_id}` : null;
}

function Ligne({ n }: { n: ClientNotification }) {
  const href = cible(n);
  return (
    <Pressable
      disabled={!href}
      onPress={() => href && router.push(href as never)}
      style={[styles.item, !n.is_read && styles.itemNonLu]}
    >
      <View style={styles.icon}>
        <Icon name={icone(n.type)} size={20} color={colors.otelixRed} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        {n.title ? <Text style={styles.itemTitle}>{n.title}</Text> : null}
        {n.message ? <Text style={styles.itemText}>{n.message}</Text> : null}
        <Text style={styles.date}>{dateCourte(n.created_at)}</Text>
        {n.type === "guest_reservation" ? <Invitation n={n} /> : null}
      </View>
      {!n.is_read ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

/**
 * Séjour offert par un proche : accepter (la réservation est rattachée au
 * compte et le Pass Séjour débloqué) ou décliner — POST /api/client/notifications
 * { action: accept | reject, notificationId }, comme le centre de notifications web.
 */
function Invitation({ n }: { n: ClientNotification }) {
  const { T } = useT();
  const queryClient = useQueryClient();
  const reponse = useMutation({
    mutationFn: (action: "accept" | "reject") =>
      api("/api/client/notifications", { method: "POST", body: { action, notificationId: n.id } }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["client", "notifications"] });
      queryClient.invalidateQueries({ queryKey: ["client", "stays"] });
    },
  });
  const statut = reponse.isSuccess ? (reponse.variables === "accept" ? "accepte" : "refuse") : n.statut;

  if (statut === "accepte") {
    return (
      <Pressable onPress={() => router.push("/carnet")} style={[styles.etat, styles.etatOk]}>
        <Icon name="check-circle" size={16} color={colors.success} />
        <Text style={[styles.etatTexte, { color: colors.success, flex: 1 }]}><Tr>{"Séjour accepté & Pass activé"}</Tr></Text>
        <Text style={[styles.etatTexte, { color: colors.success, textDecorationLine: "underline" }]}><Tr>{"Voir mon Pass"}</Tr></Text>
      </Pressable>
    );
  }
  if (statut === "refuse") {
    return (
      <View style={styles.etat}>
        <Icon name="cancel" size={16} color={colors.white50} />
        <Text style={[styles.etatTexte, { color: colors.white50 }]}><Tr>{"Invitation déclinée"}</Tr></Text>
      </View>
    );
  }
  if (statut !== "en_attente") return null;

  return (
    <View style={{ gap: 6, marginTop: 8 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable disabled={reponse.isPending} onPress={() => reponse.mutate("reject")} style={[styles.bouton, styles.boutonSecondaire, reponse.isPending && { opacity: 0.5 }]}>
          <Text style={styles.boutonTexte}><Tr>{"Décliner"}</Tr></Text>
        </Pressable>
        <Pressable disabled={reponse.isPending} onPress={() => reponse.mutate("accept")} style={[styles.bouton, { backgroundColor: colors.otelixRed }, reponse.isPending && { opacity: 0.5 }]}>
          <Icon name="check-circle" size={15} color={colors.white} />
          <Text style={[styles.boutonTexte, { fontFamily: fonts.interSemiBold }]}>
            <Tr>{reponse.isPending && reponse.variables === "accept" ? "Validation…" : "Accepter le séjour"}</Tr>
          </Text>
        </Pressable>
      </View>
      {reponse.isError ? (
        <Text style={styles.erreur}>{reponse.error instanceof ApiError ? reponse.error.message : T("Action impossible. Réessayez.")}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  etat: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, padding: 8, borderRadius: 10, backgroundColor: colors.white08 },
  etatOk: { backgroundColor: "rgba(16,185,129,0.1)" },
  etatTexte: { fontFamily: fonts.interMedium, fontSize: 12 },
  bouton: { flex: 1, minHeight: 36, borderRadius: 10, flexDirection: "row", gap: 5, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  boutonSecondaire: { backgroundColor: colors.white10 },
  boutonTexte: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 12 },
  erreur: { color: "#FF4D55", fontFamily: fonts.interMedium, fontSize: 12 },
  title: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26, marginBottom: 8 },
  empty: { color: colors.white50, fontFamily: fonts.inter, textAlign: "center", marginTop: 60 },
  item: { flexDirection: "row", gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  itemNonLu: { borderColor: "rgba(229,0,10,0.4)" },
  icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(229,0,10,0.12)", alignItems: "center", justifyContent: "center" },
  etiquette: { fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.6 },
  itemTitle: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  itemText: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 18 },
  date: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11, marginTop: 2 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.otelixRed, marginTop: 4 },
});
