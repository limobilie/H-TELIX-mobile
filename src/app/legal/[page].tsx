import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { iconeCarte } from "@/hooks/pro-carte";
import { api, ApiError } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Section = { n: string; icon: string; title: string; text: string; bullets?: string[]; after?: string[] };
type PageLegale = {
  eyebrow: string;
  titlePrefix: string;
  titleHighlight: string;
  subtitle: string;
  groups: { label: string; items: Section[] }[];
};

/** Titre de la barre du haut (le contenu, lui, vient du site). */
const TITRES: Record<string, string> = {
  "contrat-client": "Conditions générales d'utilisation",
  confidentialite: "Politique de confidentialité",
  "mentions-legales": "Mentions légales",
};

/**
 * Page légale (CGU clients, confidentialité, mentions légales) en écran natif.
 * Le texte vient de /api/legal/<page> : le même que les pages du site
 * (web/lib/legal), dans la langue de l'appli.
 */
export default function PageLegaleScreen() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const { lang } = useT();
  const insets = useSafeAreaInsets();
  const connue = typeof page === "string" && page in TITRES;

  const q = useQuery({
    queryKey: ["legal", page, lang],
    queryFn: async () => {
      const d = await api<PageLegale | null>(`/api/legal/${page}?lang=${lang}`);
      // Le site peut répondre sans JSON (route pas encore déployée, page
      // d'erreur) : on le traite comme un échec plutôt que d'afficher du vide.
      if (!d || typeof d !== "object" || !Array.isArray(d.groups)) {
        throw new Error("Cette page n'est pas encore disponible dans l'appli.");
      }
      return d;
    },
    enabled: connue,
    staleTime: 60 * 60 * 1000,
  });

  const titre = connue ? TITRES[page] : "Informations légales";

  let contenu;
  if (!connue) {
    contenu = <Message icon="article" title="Page introuvable" text="Cette page légale n'existe pas." />;
  } else if (q.isPending) {
    contenu = <Loading />;
  } else if (q.isError) {
    contenu = (
      <Message
        icon="cloud-off"
        title="Chargement impossible"
        text={q.error instanceof ApiError && q.error.status === 404 ? "Cette page n'est pas encore disponible dans l'appli." : q.error.message}
        actionLabel="Ouvrir sur le site"
        onAction={() => WebBrowser.openBrowserAsync(`${API_URL}/${page}`).catch(() => {})}
      />
    );
  } else {
    const d = q.data;
    contenu = (
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 28, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.otelixRed} />}
      >
        <View style={{ gap: 8 }}>
          <Text style={styles.surtitre}>{d.eyebrow}</Text>
          <Text style={styles.grandTitre}>
            {d.titlePrefix} <Text style={{ color: colors.otelixRed }}>{d.titleHighlight}</Text>
          </Text>
          <Text style={styles.sousTitre}>{d.subtitle}</Text>
        </View>

        {d.groups.map((g) => (
          <View key={g.label} style={{ gap: 18 }}>
            <Text style={styles.groupe}>{g.label}</Text>
            {g.items.map((s, i) => (
              <View key={`${s.n}-${i}`} style={styles.section}>
                <View style={styles.pastille}>
                  <Icon name={iconeCarte(s.icon, "article")} size={18} color={colors.otelixRed} />
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.titre}>{s.n ? `${s.n}. ` : ""}{s.title}</Text>
                  <Text style={styles.texte}>{s.text}</Text>
                  {s.bullets?.map((b, j) => (
                    <View key={j} style={styles.puce}>
                      <View style={styles.point} />
                      <Text style={[styles.texte, { flex: 1 }]}>{b}</Text>
                    </View>
                  ))}
                  {s.after?.map((p, j) => (
                    <Text key={j} style={styles.texte}>{p}</Text>
                  ))}
                </View>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    );
  }

  return (
    <View style={styles.page}>
      <ScreenHeader title={titre} />
      {contenu}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  surtitre: { color: colors.otelixRed, fontFamily: fonts.interSemiBold, fontSize: 12, textTransform: "uppercase", letterSpacing: 1 },
  grandTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26, lineHeight: 32 },
  sousTitre: { color: colors.white60, fontFamily: fonts.inter, fontSize: 14, lineHeight: 21 },
  groupe: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.white08 },
  section: { flexDirection: "row", gap: 12 },
  pastille: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(229,0,10,0.12)",
    borderWidth: 1,
    borderColor: "rgba(229,0,10,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15, lineHeight: 20 },
  texte: { color: colors.white60, fontFamily: fonts.inter, fontSize: 14, lineHeight: 21 },
  puce: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  point: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.otelixRed, marginTop: 9 },
});
