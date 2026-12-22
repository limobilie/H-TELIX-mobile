import Constants from "expo-constants";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Tr } from "@/components/ui/Tr";
import { API_URL } from "@/lib/config";
import { colors, fonts } from "@/theme";

type Lien = { icon: IconName; titre: string; detail?: string; chemin: string; ecran?: Href };

/** Pages du site (textes fr/en tenus à jour au même endroit que le web). */
const GROUPES: { titre: string; liens: Lien[] }[] = [
  {
    titre: "OTELIX",
    liens: [
      { icon: "info-outline", titre: "À propos d'OTELIX", detail: "Mission, services, écosystème", chemin: "/a-propos", ecran: { pathname: "/presentation/[page]", params: { page: "a-propos" } } },
      { icon: "apartment", titre: "Pour les hôteliers", detail: "Gérer votre établissement avec OTELIX", chemin: "/pour-les-hoteliers", ecran: { pathname: "/presentation/[page]", params: { page: "pour-les-hoteliers" } } },
      { icon: "workspace-premium", titre: "Offre Prestige", detail: "Pour les établissements haut de gamme", chemin: "/pour-les-hoteliers/prestige", ecran: { pathname: "/presentation/[page]", params: { page: "prestige" } } },
    ],
  },
  {
    titre: "Informations légales",
    liens: [
      { icon: "gavel", titre: "Conditions générales d'utilisation", chemin: "/contrat-client", ecran: { pathname: "/legal/[page]", params: { page: "contrat-client" } } },
      { icon: "privacy-tip", titre: "Politique de confidentialité", chemin: "/confidentialite", ecran: { pathname: "/legal/[page]", params: { page: "confidentialite" } } },
      { icon: "article", titre: "Mentions légales", chemin: "/mentions-legales", ecran: { pathname: "/legal/[page]", params: { page: "mentions-legales" } } },
    ],
  },
  {
    titre: "Crédits",
    liens: [{ icon: "favorite-border", titre: "Conçue et développée par Léonie", chemin: "/leonie", ecran: "/leonie" }],
  },
];

/**
 * À propos — accessible sans compte (profil, connexion) : présentation
 * d'OTELIX, offre aux hôteliers, pages légales et crédits, tous en écrans
 * natifs, plus la version de l'appli.
 */
export default function AProposScreen() {
  const insets = useSafeAreaInsets();
  const ouvrir = (chemin: string) => {
    WebBrowser.openBrowserAsync(`${API_URL}${chemin}`).catch(() => {});
  };

  return (
    <View style={styles.page}>
      <ScreenHeader title="À propos" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: insets.bottom + 32 }}>
        <View style={{ alignItems: "center", gap: 6, paddingVertical: 8 }}>
          <Image source={require("../../assets/images/otelix-logo.png")} style={{ width: 150, height: 54 }} contentFit="contain" />
          <Text style={styles.version}>
            <Tr>{"Version"}</Tr> {Constants.expoConfig?.version ?? ""}
          </Text>
        </View>
        {GROUPES.map((g) => (
          <View key={g.titre} style={{ gap: 8 }}>
            <Text style={styles.groupe}><Tr>{g.titre}</Tr></Text>
            <View style={styles.carte}>
              {g.liens.map((l, i) => (
                <Pressable key={l.chemin} onPress={() => (l.ecran ? router.push(l.ecran) : ouvrir(l.chemin))} style={[styles.ligne, i > 0 && styles.separateur]}>
                  <Icon name={l.icon} size={20} color={colors.otelixRed} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.titre}><Tr>{l.titre}</Tr></Text>
                    {l.detail ? <Text style={styles.detail}><Tr>{l.detail}</Tr></Text> : null}
                  </View>
                  <Icon name={l.ecran ? "chevron-right" : "open-in-new"} size={l.ecran ? 20 : 16} color={colors.white50} />
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  version: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  groupe: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 },
  carte: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.white08 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  separateur: { borderTopWidth: 1, borderTopColor: colors.white08 },
  titre: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 14 },
  detail: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, marginTop: 2 },
});
