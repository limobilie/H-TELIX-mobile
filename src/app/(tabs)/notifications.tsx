import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Loading, Message } from "@/components/ui/States";
import { useNotifications } from "@/hooks/queries";
import { api } from "@/lib/api";
import { dateCourte } from "@/lib/format";
import type { ClientNotification } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts, TAB_BAR_HEIGHT } from "@/theme";

function icone(type: string): IconName {
  if (type.includes("reservation") || type.includes("sejour")) return "event";
  if (type.includes("like")) return "favorite";
  if (type.includes("comment")) return "chat-bubble";
  if (type.includes("abonn") || type.includes("follow")) return "people";
  if (type.includes("paiement")) return "credit-card";
  return "notifications";
}

/** Notifications du voyageur (/api/client/notifications), marquées lues à l'ouverture. */
export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const { data, isLoading, isError, refetch, isRefetching } = useNotifications();

  // Comme le centre de notifications web : tout est marqué lu à la consultation.
  useFocusEffect(
    useCallback(() => {
      if (!session || !data?.unreadCount) return;
      api("/api/client/notifications", { method: "POST", body: { action: "mark_read" } })
        .then(() => queryClient.invalidateQueries({ queryKey: ["client", "notifications"] }))
        .catch(() => {});
    }, [session, data?.unreadCount, queryClient]),
  );

  if (!session) {
    return (
      <Message icon="notifications" title="Notifications" text="Connectez-vous pour suivre vos réservations." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
    );
  }
  if (isLoading) return <Loading />;
  if (isError) return <Message icon="wifi-off" title="Notifications indisponibles" actionLabel="Réessayer" onAction={() => refetch()} />;

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      data={data?.notifications ?? []}
      keyExtractor={(n) => n.id}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: TAB_BAR_HEIGHT + insets.bottom + 24, paddingHorizontal: 16, gap: 10, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); }} tintColor={colors.white} />}
      ListHeaderComponent={<Text style={styles.title}>Notifications</Text>}
      ListEmptyComponent={<Text style={styles.empty}>Aucune notification pour le moment.</Text>}
      renderItem={({ item }) => <Ligne n={item} />}
    />
  );
}

function Ligne({ n }: { n: ClientNotification }) {
  return (
    <Pressable
      disabled={!n.hotel_id}
      onPress={() => n.hotel_id && router.push(`/hotels/${n.hotel_id}`)}
      style={[styles.item, !n.is_read && styles.itemNonLu]}
    >
      <View style={styles.icon}>
        <Icon name={icone(n.type)} size={20} color={colors.otelixRed} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        {n.title ? <Text style={styles.itemTitle}>{n.title}</Text> : null}
        {n.message ? <Text style={styles.itemText}>{n.message}</Text> : null}
        <Text style={styles.date}>{dateCourte(n.created_at)}</Text>
      </View>
      {!n.is_read ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26, marginBottom: 8 },
  empty: { color: colors.white50, fontFamily: fonts.inter, textAlign: "center", marginTop: 60 },
  item: { flexDirection: "row", gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  itemNonLu: { borderColor: "rgba(229,0,10,0.4)" },
  icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(229,0,10,0.12)", alignItems: "center", justifyContent: "center" },
  itemTitle: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  itemText: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 18 },
  date: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11, marginTop: 2 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.otelixRed, marginTop: 4 },
});
