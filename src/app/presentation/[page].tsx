import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { iconeCarte } from "@/hooks/pro-carte";
import { api, ApiError } from "@/lib/api";
import { API_URL, urlMedia } from "@/lib/config";
import { ecranPourCheminSite } from "@/lib/liens";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

// Même forme que web/lib/presentation/types.ts.
type Bouton = { label: string; lien: string; principal?: boolean };
type Carte = { icon: string; titre: string; desc?: string };
type Plan = { nom: string; sousTitre: string; prix?: string; prixLibelle?: string; note?: string; misEnAvant?: string; features: string[]; boutons: Bouton[] };
type Lien = { nom: string; logo: string; url: string | null; texte?: string };
type Section =
  | { type: "hero"; eyebrow?: string; titre: string[]; accent?: string; sousTitre?: string; detail?: string; boutons?: Bouton[] }
  | { type: "texte"; eyebrow?: string; titre: string; texte: string; accroche?: string }
  | { type: "cartes"; eyebrow?: string; titre?: string; sousTitre?: string; cartes: Carte[]; boutons?: Bouton[] }
  | { type: "etapes"; eyebrow?: string; titre: string; sousTitre?: string; etapes: Carte[]; boutons?: Bouton[] }
  | { type: "puces"; titre: string; puces: string[] }
  | { type: "tarifs"; titre: string; sousTitre?: string; plans: Plan[]; garanties: Carte[] }
  | { type: "liens"; eyebrow?: string; titre?: string; texte?: string; liens: Lien[]; pied?: string }
  | { type: "cta"; eyebrow?: string; titre: string; sousTitre?: string; note?: string; boutons: Bouton[] };
type PagePresentation = { titre: string; sections: Section[] };

/** Titre de la barre du haut avant le chargement. */
const TITRES: Record<string, string> = {
  "a-propos": "À propos d'OTELIX",
  "pour-les-hoteliers": "Pour les hôteliers",
  prestige: "Offre Prestige",
};

/** Chemin du site → écran de l'appli s'il existe, sinon navigateur intégré. */
function ouvrirLien(lien: string) {
  const ecran = ecranPourCheminSite(lien);
  if (ecran) router.push(ecran as Href);
  else WebBrowser.openBrowserAsync(lien.startsWith("/") ? `${API_URL}${lien}` : lien).catch(() => {});
}

/**
 * Pages de présentation d'OTELIX (À propos, Pour les hôteliers, Prestige) en
 * écran natif. Contenu servi par /api/presentation/<page> : mêmes textes, prix
 * et partenaires que les pages du site, dans la langue de l'appli.
 */
export default function PresentationScreen() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const { lang } = useT();
  const insets = useSafeAreaInsets();
  const connue = typeof page === "string" && page in TITRES;

  const q = useQuery({
    queryKey: ["presentation", page, lang],
    queryFn: async () => {
      const d = await api<PagePresentation | null>(`/api/presentation/${page}?lang=${lang}`);
      if (!d || typeof d !== "object" || !Array.isArray(d.sections)) {
        throw new Error("Cette page n'est pas encore disponible dans l'appli.");
      }
      return d;
    },
    enabled: connue,
    staleTime: 10 * 60 * 1000,
  });

  let contenu;
  if (!connue) {
    contenu = <Message icon="article" title="Page introuvable" text="Cette page n'existe pas." />;
  } else if (q.isPending) {
    contenu = <Loading />;
  } else if (q.isError) {
    contenu = (
      <Message
        icon="cloud-off"
        title="Chargement impossible"
        text={q.error instanceof ApiError && q.error.status === 404 ? "Cette page n'est pas encore disponible dans l'appli." : q.error.message}
        actionLabel="Ouvrir sur le site"
        onAction={() => ouvrirLien(page === "prestige" ? "/pour-les-hoteliers/prestige" : `/${page}`)}
      />
    );
  } else {
    contenu = (
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.otelixRed} />}
      >
        {q.data.sections.map((s, i) => (
          <SectionVue key={i} s={s} alterne={i % 2 === 1} />
        ))}
      </ScrollView>
    );
  }

  return (
    <View style={styles.page}>
      <ScreenHeader title={q.data?.titre ?? (connue ? TITRES[page] : "OTELIX")} />
      {contenu}
    </View>
  );
}

function Boutons({ boutons }: { boutons?: Bouton[] }) {
  if (!boutons?.length) return null;
  return (
    <View style={{ gap: 10, marginTop: 6 }}>
      {boutons.map((b) => (
        <Button key={b.label + b.lien} label={b.label} variant={b.principal ? "primary" : "secondary"} onPress={() => ouvrirLien(b.lien)} />
      ))}
    </View>
  );
}

function Entete({ eyebrow, titre, sousTitre }: { eyebrow?: string; titre?: string; sousTitre?: string }) {
  return (
    <View style={{ gap: 8 }}>
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
      {titre ? <Text style={styles.titre}>{titre}</Text> : null}
      {sousTitre ? <Text style={styles.texte}>{sousTitre}</Text> : null}
    </View>
  );
}

function CarteVue({ c, numero }: { c: Carte; numero?: number }) {
  return (
    <View style={styles.carte}>
      <View style={styles.pastille}>
        <Icon name={iconeCarte(c.icon, "star")} size={20} color={colors.otelixRed} />
        {numero ? (
          <View style={styles.numero}>
            <Text style={styles.numeroTxt}>{numero}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.carteTitre}>{c.titre}</Text>
        {c.desc ? <Text style={styles.carteDesc}>{c.desc}</Text> : null}
      </View>
    </View>
  );
}

function SectionVue({ s, alterne }: { s: Section; alterne: boolean }) {
  const fond = [styles.section, alterne && styles.sectionAlternee];

  switch (s.type) {
    case "hero":
      return (
        <View style={[styles.section, styles.hero]}>
          {s.eyebrow ? (
            <View style={styles.badge}>
              <View style={styles.point} />
              <Text style={styles.badgeTxt}>{s.eyebrow}</Text>
            </View>
          ) : null}
          <Text style={styles.heroTitre}>
            {s.titre.join("\n")}
            {s.titre.length && s.accent ? "\n" : ""}
            {s.accent ? <Text style={{ color: colors.otelixRed }}>{s.accent}</Text> : null}
          </Text>
          {s.detail ? <Text style={styles.heroDetail}>{s.detail}</Text> : null}
          {s.sousTitre ? <Text style={styles.texte}>{s.sousTitre}</Text> : null}
          <Boutons boutons={s.boutons} />
        </View>
      );
    case "texte":
      return (
        <View style={fond}>
          <Entete eyebrow={s.eyebrow} titre={s.titre} sousTitre={s.texte} />
          {s.accroche ? <Text style={styles.accroche}>{s.accroche}</Text> : null}
        </View>
      );
    case "cartes":
      return (
        <View style={fond}>
          <Entete eyebrow={s.eyebrow} titre={s.titre} sousTitre={s.sousTitre} />
          <View style={{ gap: 10 }}>
            {s.cartes.map((c) => (
              <CarteVue key={c.titre} c={c} />
            ))}
          </View>
          <Boutons boutons={s.boutons} />
        </View>
      );
    case "etapes":
      return (
        <View style={fond}>
          <Entete eyebrow={s.eyebrow} titre={s.titre} sousTitre={s.sousTitre} />
          <View style={{ gap: 10 }}>
            {s.etapes.map((c, i) => (
              <CarteVue key={c.titre} c={c} numero={i + 1} />
            ))}
          </View>
          <Boutons boutons={s.boutons} />
        </View>
      );
    case "puces":
      return (
        <View style={fond}>
          <Text style={styles.petitTitre}>{s.titre}</Text>
          <View style={styles.puces}>
            {s.puces.map((p) => (
              <View key={p} style={styles.puce}>
                <Text style={styles.puceTxt}>{p}</Text>
              </View>
            ))}
          </View>
        </View>
      );
    case "tarifs":
      return (
        <View style={fond}>
          <Entete titre={s.titre} sousTitre={s.sousTitre} />
          {s.plans.map((p) => (
            <View key={p.nom} style={[styles.plan, p.misEnAvant && styles.planAvant]}>
              {p.misEnAvant ? (
                <View style={styles.planBadge}>
                  <Text style={styles.planBadgeTxt}>{p.misEnAvant}</Text>
                </View>
              ) : null}
              <Text style={styles.planNom}>{p.nom}</Text>
              <Text style={styles.carteDesc}>{p.sousTitre}</Text>
              <Text style={styles.planPrix}>{p.prix ?? p.prixLibelle}</Text>
              {p.note ? <Text style={styles.planNote}>{p.note}</Text> : null}
              <View style={{ gap: 6, marginTop: 4 }}>
                {p.features.map((f) => (
                  <View key={f} style={styles.feature}>
                    <Icon name="check-circle" size={16} color={colors.otelixRed} />
                    <Text style={[styles.carteDesc, { flex: 1 }]}>{f}</Text>
                  </View>
                ))}
              </View>
              <Boutons boutons={p.boutons} />
            </View>
          ))}
          <View style={styles.garanties}>
            {s.garanties.map((g) => (
              <View key={g.titre} style={styles.garantie}>
                <Icon name={iconeCarte(g.icon, "check")} size={16} color={colors.otelixRed} />
                <Text style={styles.garantieTxt}>{g.titre}</Text>
              </View>
            ))}
          </View>
        </View>
      );
    case "liens":
      return (
        <View style={fond}>
          <Entete eyebrow={s.eyebrow} titre={s.titre} sousTitre={s.texte} />
          <View style={{ gap: 10 }}>
            {s.liens.map((l) => {
              const logo = urlMedia(l.logo);
              const corps = (
                <>
                  <View style={styles.logoFond}>
                    {logo ? <Image source={{ uri: logo }} style={styles.logo} contentFit="contain" accessibilityLabel={l.nom} /> : null}
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.carteTitre}>{l.nom}</Text>
                    {l.texte ? <Text style={styles.carteDesc}>{l.texte}</Text> : null}
                    {l.url ? <Text style={styles.url}>{l.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</Text> : null}
                  </View>
                  {l.url ? <Icon name="open-in-new" size={16} color={colors.white50} /> : null}
                </>
              );
              const url = l.url;
              return url ? (
                <Pressable key={l.nom} style={styles.carte} onPress={() => ouvrirLien(url)} accessibilityRole="link">
                  {corps}
                </Pressable>
              ) : (
                <View key={l.nom} style={styles.carte}>
                  {corps}
                </View>
              );
            })}
          </View>
          {s.pied ? <Text style={styles.carteDesc}>{s.pied}</Text> : null}
        </View>
      );
    case "cta":
      return (
        <View style={[styles.section, styles.cta]}>
          {s.eyebrow ? <Text style={styles.eyebrow}>{s.eyebrow}</Text> : null}
          <Text style={styles.titre}>{s.titre}</Text>
          {s.sousTitre ? <Text style={styles.texte}>{s.sousTitre}</Text> : null}
          {s.note ? (
            <View style={styles.noteCta}>
              <Icon name="live-tv" size={16} color={colors.otelixRed} />
              <Text style={[styles.carteDesc, { flex: 1 }]}>{s.note}</Text>
            </View>
          ) : null}
          <Boutons boutons={s.boutons} />
        </View>
      );
  }
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  section: { paddingHorizontal: 20, paddingVertical: 28, gap: 16 },
  sectionAlternee: { backgroundColor: colors.surface },
  hero: { paddingTop: 32, paddingBottom: 36, borderBottomWidth: 1, borderBottomColor: colors.white08 },
  badge: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: "rgba(229,0,10,0.35)", backgroundColor: "rgba(229,0,10,0.10)" },
  point: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.otelixRed },
  badgeTxt: { color: colors.white85, fontFamily: fonts.interSemiBold, fontSize: 11, textTransform: "uppercase", letterSpacing: 1 },
  heroTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 32, lineHeight: 38 },
  heroDetail: { color: colors.hospitalityGold, fontFamily: fonts.interSemiBold, fontSize: 13, lineHeight: 19 },
  eyebrow: { color: colors.otelixRed, fontFamily: fonts.interSemiBold, fontSize: 12, textTransform: "uppercase", letterSpacing: 1 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22, lineHeight: 28 },
  petitTitre: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 13, textAlign: "center" },
  texte: { color: colors.white60, fontFamily: fonts.inter, fontSize: 15, lineHeight: 23 },
  accroche: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16, lineHeight: 22 },
  carte: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: colors.white08 },
  pastille: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(229,0,10,0.12)", borderWidth: 1, borderColor: "rgba(229,0,10,0.25)" },
  numero: { position: "absolute", top: -6, right: -6, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center" },
  numeroTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10 },
  carteTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15, lineHeight: 20 },
  carteDesc: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  puces: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  puce: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: colors.white08, backgroundColor: "rgba(255,255,255,0.04)" },
  puceTxt: { color: colors.white85, fontFamily: fonts.interSemiBold, fontSize: 12 },
  plan: { gap: 6, padding: 18, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: colors.white08 },
  planAvant: { borderColor: colors.otelixRed, backgroundColor: "rgba(229,0,10,0.06)" },
  planBadge: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.otelixRed, marginBottom: 4 },
  planBadgeTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11 },
  planNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  planPrix: { color: colors.otelixRed, fontFamily: fonts.syneBold, fontSize: 22, marginTop: 6 },
  planNote: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, lineHeight: 17 },
  feature: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  garanties: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  garantie: { flexDirection: "row", alignItems: "center", gap: 6, width: "47%" },
  garantieTxt: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12, flex: 1 },
  logoFond: { width: 64, height: 48, borderRadius: 10, backgroundColor: colors.white, alignItems: "center", justifyContent: "center", padding: 6 },
  logo: { width: "100%", height: "100%" },
  url: { color: colors.otelixRed, fontFamily: fonts.interMedium, fontSize: 12 },
  cta: { alignItems: "stretch", backgroundColor: "rgba(229,0,10,0.06)", borderTopWidth: 1, borderTopColor: "rgba(229,0,10,0.25)" },
  noteCta: { flexDirection: "row", gap: 8, alignItems: "flex-start", padding: 12, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.04)" },
});
