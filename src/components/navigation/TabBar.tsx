import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useNotifications } from "@/hooks/queries";
import { useNouveauxCadeaux } from "@/hooks/useNouveauxCadeaux";
import { STORIZ_URL } from "@/lib/config";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts, TAB_BAR_HEIGHT } from "@/theme";
import { Icon, type IconName } from "../ui/Icon";
import { Tr } from "@/components/ui/Tr";

type Onglet = { route: string; label: string; icon: IconName; connecte?: boolean };

/**
 * Barre d'onglets — même ordre et mêmes règles que
 * web/components/feed/FeedBottomNav.tsx : Accueil · Réel · Hôtel · Média (+) · Storiz ·
 * Notifs · Profil. Réel et Notifs n'apparaissent qu'aux comptes connectés ;
 * Storiz ouvre la boutique externe. Onglets de largeur égale, l'actif en
 * gras ; un point rouge signale des notifications non lues.
 */
const ONGLETS: Onglet[] = [
  { route: "index", label: "Accueil", icon: "home" },
  { route: "reel", label: "Réel", icon: "slow-motion-video", connecte: true },
  { route: "hotels", label: "Hôtel", icon: "apartment" },
  { route: "notifications", label: "Notifs", icon: "notifications", connecte: true },
  { route: "profil", label: "Profil", icon: "person" },
];

export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const { session } = useAuth();
  const { T } = useT();
  const { data: notifs } = useNotifications();
  const nonLues = session ? notifs?.unreadCount ?? 0 : 0;
  // Point rouge sur Profil : nouveaux cadeaux (comme FeedBottomNav du web).
  const cadeaux = useNouveauxCadeaux();
  const nouveauxCadeaux = session ? cadeaux.total : 0;
  const routeActive = state.routes[state.index]?.name;

  const bouton = (o: Onglet) => {
    const route = state.routes.find((r) => r.name === o.route);
    if (!route) return null;
    const actif = routeActive === o.route;
    return (
      <Pressable
        key={o.route}
        accessibilityRole="tab"
        accessibilityState={{ selected: actif }}
        accessibilityLabel={
          o.route === "notifications" && nonLues > 0
            ? T("Notifications ({n} non lues)", { n: nonLues })
            : o.route === "profil" && nouveauxCadeaux > 0
              ? T("Profil ({n} nouveaux cadeaux)", { n: nouveauxCadeaux })
              : T(o.label)
        }
        onPress={() => navigateToTab(route.key)}
        style={styles.tab}
      >
        <View>
          <Icon name={o.icon} size={23} color={actif ? colors.white : colors.white70} />
          {o.route === "notifications" && nonLues > 0 ? <View style={styles.dot} /> : null}
          {o.route === "profil" && nouveauxCadeaux > 0 ? <View style={styles.dot} /> : null}
        </View>
        <Text numberOfLines={1} style={[styles.label, actif && styles.labelActif]}>
          {T(o.label)}
        </Text>
      </Pressable>
    );
  };

  const visibles = ONGLETS.filter((o) => !o.connecte || session);
  const avantStoriz = visibles.filter((o) => o.route === "index" || o.route === "reel" || o.route === "hotels");
  const apresStoriz = visibles.filter((o) => o.route === "notifications" || o.route === "profil");

  return (
    <View style={[styles.bar, { height: TAB_BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom }]}>
      {avantStoriz.map(bouton)}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Média : publier une vidéo"
        onPress={() => router.push(session ? "/publier" : "/connexion")}
        style={styles.tab}
      >
        <View style={styles.media}>
          <Icon name="add" size={22} />
        </View>
        <Text style={styles.label}><Tr>{"Média"}</Tr></Text>
      </Pressable>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Storiz"
        onPress={() => WebBrowser.openBrowserAsync(STORIZ_URL).catch(() => {})}
        style={styles.tab}
      >
        <Icon name="storefront" size={23} color={colors.white70} />
        <Text style={styles.label}><Tr>{"Storiz"}</Tr></Text>
      </Pressable>
      {apresStoriz.map(bouton)}
    </View>
  );
}

const styles = StyleSheet.create({
  media: { height: 28, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.mediaRed, borderWidth: 1, borderColor: colors.white20, alignItems: "center", justifyContent: "center" },
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "stretch",
    backgroundColor: "rgba(0,0,0,0.95)",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.white10,
    paddingHorizontal: 4,
  },
  tab: { flex: 1, flexBasis: 0, alignItems: "center", justifyContent: "center", gap: 4 },
  label: { color: colors.white70, fontFamily: fonts.syneBold, fontSize: 10, letterSpacing: -0.2 },
  labelActif: { color: colors.white, fontFamily: fonts.syneExtraBold },
  dot: {
    position: "absolute",
    top: -1,
    right: -3,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.otelixRed,
    borderWidth: 1.5,
    borderColor: colors.black,
  },
});
