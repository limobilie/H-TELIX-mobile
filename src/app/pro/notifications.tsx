import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { useNotificationsHotel, useNotifsLues, type TypeNotif } from "@/hooks/pro-equipe";
import { hrefWeb } from "@/lib/espaces";
import { dateHeure } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const META: Record<TypeNotif, { icone: IconName; couleur: string }> = {
  reservation: { icone: "calendar-month", couleur: colors.success },
  checkin: { icone: "login", couleur: colors.otelixRed },
  checkout: { icone: "logout", couleur: colors.amber },
  maintenance: { icone: "build", couleur: "#EF4444" },
  roomservice: { icone: "room-service", couleur: "#3B82F6" },
  menage: { icone: "cleaning-services", couleur: "#3B82F6" },
  reveille: { icone: "alarm", couleur: colors.amber },
  taxi: { icone: "local-taxi", couleur: colors.success },
  feedback: { icone: "star", couleur: colors.otelixRed },
};

/**
 * Centre de notifications de l'hôtel (onglet « Centre » de
 * web/app/admin/notifications) : activité des 30 derniers jours en temps
 * réel. Les campagnes SMS / email et les messages automatiques restent sur
 * la page du site.
 */
export default function NotificationsHotelScreen() {
  const insets = useSafeAreaInsets();
  const { T, Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const notifs = useNotificationsHotel(hotelId);
  const { lues, marquer } = useNotifsLues();
  const [filtre, setFiltre] = useState<"toutes" | "non_lues">("non_lues");

  const liste = useMemo(
    () => (notifs.data ?? []).filter((n) => filtre === "toutes" || !lues.has(n.id)),
    [notifs.data, filtre, lues],
  );
  const nonLues = (notifs.data ?? []).filter((n) => !lues.has(n.id)).length;

  return (
    <EcranHotel
      titre="Notifications"
      chargement={chargement || (Boolean(hotelId) && notifs.isLoading)}
      hotelId={hotelId}
      erreur={notifs.isError}
      onReessayer={() => { notifs.refetch(); }}
      droite={
        <Pressable onPress={() => router.push(hrefWeb("/admin/notifications", "Notifications") as never)} hitSlop={10} accessibilityLabel={T("Campagnes et messages automatiques")} style={styles.rond}>
          <Icon name="campaign" size={20} />
        </Pressable>
      }
    >
      <FlatList
        data={liste}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 32 }}
        refreshing={notifs.isRefetching}
        onRefresh={() => { notifs.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 4 }}>
            <Puces
              valeur={filtre}
              onChange={setFiltre}
              options={[
                { cle: "non_lues" as const, libelle: "Non lues", nombre: nonLues },
                { cle: "toutes" as const, libelle: "Toutes", nombre: notifs.data?.length ?? 0 },
              ]}
            />
            {nonLues > 0 ? (
              <Button label="Tout marquer comme lu" icon="done-all" variant="secondary" onPress={() => marquer((notifs.data ?? []).map((n) => n.id))} />
            ) : null}
          </View>
        }
        ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{filtre === "non_lues" ? "Aucune nouvelle notification." : "Aucune activité ces 30 derniers jours."}</Tr></Text>}
        renderItem={({ item: n }) => {
          const m = META[n.type];
          const lue = lues.has(n.id);
          return (
            <Pressable
              onPress={() => { marquer([n.id]); router.push(n.ecran as never); }}
              style={({ pressed }) => [stylesPro.carte, styles.ligne, !lue && styles.nonLue, pressed && { opacity: 0.7 }]}
            >
              <View style={[styles.icone, { backgroundColor: `${m.couleur}22` }]}>
                <Icon name={m.icone} size={20} color={m.couleur} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[stylesPro.titre, lue && { fontFamily: fonts.interMedium }]}>{Tauto(n.titre)}</Text>
                <Text style={stylesPro.detail} numberOfLines={2}>{n.texte}</Text>
                <Text style={stylesPro.petit}>{dateHeure(n.date)}</Text>
              </View>
              {!lue ? <View style={styles.point} /> : null}
            </Pressable>
          );
        }}
      />
    </EcranHotel>
  );
}

const styles = StyleSheet.create({
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 12 },
  nonLue: { borderColor: colors.white20 },
  icone: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  point: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.otelixRed },
});
