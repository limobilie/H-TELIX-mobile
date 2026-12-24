import { useT } from "@/providers/LangProvider";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { API_URL } from "@/lib/config";
import { nombre } from "@/lib/format";
import { lienPartenaireSur } from "@/lib/liens";
import type { HotelFeedItem } from "@/lib/types";
import { colors, fonts, textShadow } from "@/theme";
import { Icon } from "../ui/Icon";
import { Tr } from "@/components/ui/Tr";

/**
 * Informations sous la vidéo — port de web/components/feed/VideoOverlayInfo.tsx.
 * Invariants (AGENTS.md du web) : nom complet affiché pour un voyageur
 * (2 mots maximum, espacés), jamais le @username ; badge vérifié selon
 * authorIsCertified ; Miss Wê : nom + titre seulement.
 */
function nomVoyageur(brut: string): string {
  const parts = (brut || "").trim().replace(/^@/, "").split(/\s+/).filter(Boolean);
  if (!parts.length) return "Voyageur";
  return parts.slice(0, 2).join(" ");
}

/**
 * Nom de l'auteur affiché sur le flux (et sur l'écran de fin) : nom complet
 * pour un voyageur, jamais le @username ; nom de l'établissement sinon.
 */
export function nomAffiche(item: HotelFeedItem): string {
  return item.authorType === "client"
    ? nomVoyageur(item.authorName || (item.authorHandle && !item.authorHandle.startsWith("@") ? item.authorHandle : "") || item.nom)
    : (item.nom || item.authorHandle || "").replace(/^@/, "");
}

export function VideoOverlayInfo({ item, bottom }: { item: HotelFeedItem; bottom: number }) {
  const { T } = useT();
  const isClient = item.authorType === "client";
  const isHotel = item.authorType === "hotel";
  const isPartner = item.authorType === "partenaire" || item.authorType === "superadmin";

  const displayName = nomAffiche(item);

  const lieu = isClient
    ? item.nom && item.nom.toLowerCase() !== displayName.toLowerCase()
      ? item.ville ? `${item.nom} · ${item.ville}` : item.nom
      : null
    : isHotel
    ? item.ville ? `Hôtel - ${item.ville}` : item.pays ? `Hôtel - ${item.pays}` : "Hôtel"
    : null;

  const certifie = isHotel || isPartner || (isClient && Boolean(item.authorIsCertified));
  const estMiss = isClient && item.authorStatut === "miss_we";

  // Bande sonore « 🎵 Titre » extraite de la description, comme sur le web.
  const musique = item.description?.match(/🎵\s*([^\n#]+)/)?.[1]?.trim() ?? null;
  const description = item.description?.replace(/🎵\s*[^\n#]+/g, "").trim() || null;

  const ouvrirAuteur = () => {
    if (isHotel && item.hotelId) router.push(`/hotels/${item.hotelId}`);
    else if (isPartner && item.partnerId) router.push(`/partenaires/${item.partnerId}`);
  };
  const ouvrirHotel = isClient && item.hotelId && lieu ? () => router.push(`/hotels/${item.hotelId}`) : undefined;
  const lienCommande = !item.hotelId ? lienPartenaireSur(item.partnerLien, API_URL) : null;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={styles.row}>
        <Pressable onPress={ouvrirAuteur} disabled={!(isHotel && item.hotelId) && !(isPartner && item.partnerId)} style={{ flexShrink: 1 }}>
          <Text numberOfLines={1} style={styles.name}>
            {displayName}
          </Text>
        </Pressable>
        {certifie ? <Icon name="verified" size={19} color={colors.verified} /> : null}
      </View>

      {estMiss ? <Text style={styles.missTitre}>{item.authorMissTitre || "Miss Wê"}</Text> : null}

      {!estMiss && (lieu || item.minTarif) ? (
        <View style={styles.row}>
          {lieu ? (
            <Pressable onPress={ouvrirHotel} disabled={!ouvrirHotel} style={styles.lieu}>
              {ouvrirHotel ? <Icon name="hotel" size={13} color={colors.white95} /> : null}
              <Text numberOfLines={1} style={styles.sub}>
                {lieu}
              </Text>
            </Pressable>
          ) : null}
          {item.minTarif ? (
            <>
              <Text style={[styles.sub, { color: colors.white60 }]}>·</Text>
              <Text style={[styles.sub, styles.tarif]}>{T("Dès") + " "} {nombre(item.minTarif)} FCFA</Text>
            </>
          ) : null}
        </View>
      ) : null}

      {!estMiss && item.title ? (
        <Text numberOfLines={1} style={styles.title}>
          {item.title}
        </Text>
      ) : null}

      {!estMiss && description ? (
        <Text numberOfLines={2} style={styles.desc}>
          {description.split(/(#[a-zA-Z0-9_À-ÿ]+)/g).map((part, i) =>
            part.startsWith("#") ? (
              <Text key={i} style={styles.hashtag}>
                {part.slice(1)}{" "}
              </Text>
            ) : (
              part
            ),
          )}
        </Text>
      ) : null}

      {!estMiss && musique ? (
        <View style={styles.row}>
          <Icon name="music-note" size={12} color={colors.otelixRed} />
          <Text numberOfLines={1} style={styles.desc}>
            {musique}
          </Text>
        </View>
      ) : null}

      {isClient && item.authorStatut === "createur" ? <Text style={styles.createur}><Tr>{"Créateur"}</Tr></Text> : null}

      {/* Vidéo de partenaire sans hôtel : bouton « Commander » vers le lien
          du partenaire (comme le panneau du flux sur ordinateur, web). */}
      {lienCommande ? (
        <Pressable
          onPress={() => WebBrowser.openBrowserAsync(lienCommande).catch(() => {})}
          style={({ pressed }) => [styles.commander, pressed && { opacity: 0.85 }]}
          accessibilityRole="link"
          accessibilityLabel={T("Commander")}
        >
          <Text style={styles.commanderTexte}><Tr>{"Commander"}</Tr></Text>
          <Icon name="arrow-forward" size={15} color={colors.white} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 14, right: 80, gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: {
    color: colors.white,
    fontFamily: fonts.syneExtraBold,
    fontSize: 17,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    ...textShadow,
  },
  missTitre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13, ...textShadow },
  lieu: { flexDirection: "row", alignItems: "center", gap: 2, flexShrink: 1 },
  sub: { color: colors.white95, fontFamily: fonts.interMedium, fontSize: 13, ...textShadow },
  tarif: { color: colors.hospitalityGold, fontFamily: fonts.interSemiBold },
  title: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13, marginTop: 2, ...textShadow },
  desc: { color: colors.white85, fontFamily: fonts.inter, fontSize: 12, lineHeight: 16, ...textShadow },
  hashtag: { color: colors.white, fontFamily: fonts.interBold },
  createur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11, letterSpacing: 0.5, marginTop: 4, ...textShadow },
  commander: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.otelixRed,
  },
  commanderTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13, letterSpacing: 0.3 },
});
