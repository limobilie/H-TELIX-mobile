import { useT } from "@/providers/LangProvider";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFeedSubscription } from "@/hooks/useFeedSubscription";
import { nombre } from "@/lib/format";
import type { HotelFeedItem } from "@/lib/types";
import { colors, fonts, textShadow } from "@/theme";
import { Icon, type IconName } from "../ui/Icon";

/**
 * Colonne d'actions à droite de la vidéo — port de
 * web/components/feed/VideoActions.tsx : avatar (+ abonnement), J'aime,
 * Commentaires, Partager, Vues.
 */
export function VideoActions({
  item,
  bottom,
  isLiked,
  likeCount,
  commentCount,
  viewCount,
  onLike,
  onComments,
  onShare,
  onBoost,
  onReport,
}: {
  item: HotelFeedItem;
  bottom: number;
  isLiked: boolean;
  likeCount: number;
  commentCount: number;
  viewCount: number;
  onLike: () => void;
  onComments: () => void;
  onShare: () => void;
  /** Présent seulement si l'utilisateur peut booster cette vidéo (la sienne). */
  onBoost?: () => void;
  onReport?: () => void;
}) {
  const { T } = useT();
  const isTraveler = item.authorType === "client";
  const abonnement = useFeedSubscription({
    travelerId: isTraveler ? item.authorId : null,
    hotelId: isTraveler ? null : item.hotelId,
    partnerId: isTraveler ? null : item.partnerId,
  });
  const initiale = (item.authorHandle || item.nom || "?").replace("@", "").charAt(0).toUpperCase();

  return (
    <View style={[styles.col, { bottom }]}>
      <View style={styles.avatarWrap}>
        <Pressable
          accessibilityLabel={T("Voir le profil")}
          onPress={() => {
            if (isTraveler && item.authorId) router.push(`/voyageurs/${item.authorId}`);
            else if (item.authorType === "hotel" && item.hotelId) router.push(`/hotels/${item.hotelId}`);
            else if (item.partnerId) router.push(`/partenaires/${item.partnerId}`);
          }}
          style={[styles.avatar, isTraveler ? styles.avatarClient : styles.avatarPro]}
        >
          {item.authorAvatarUrl ? (
            <Image
              source={{ uri: item.authorAvatarUrl }}
              style={{ width: "100%", height: "100%" }}
              contentFit={isTraveler ? "cover" : "contain"}
            />
          ) : (
            <Text style={styles.initiale}>{initiale}</Text>
          )}
        </Pressable>
        {abonnement.canSubscribe ? (
          <Pressable
            accessibilityLabel={abonnement.isSubscribed ? T("Se désabonner") : T("S'abonner")}
            onPress={abonnement.toggle}
            disabled={abonnement.isPending}
            hitSlop={8}
            style={[styles.plus, abonnement.isSubscribed ? styles.plusOn : styles.plusOff]}
          >
            <Icon
              name={abonnement.isSubscribed ? "check" : "add"}
              size={14}
              color={abonnement.isSubscribed ? colors.subscribeRed : colors.white}
            />
          </Pressable>
        ) : null}
      </View>

      <Action icon={isLiked ? "favorite" : "favorite-border"} color={isLiked ? colors.likeRed : colors.white} label={nombre(likeCount)} onPress={onLike} a11y="J'aime" />
      <Action icon="chat-bubble" label={nombre(commentCount)} onPress={onComments} a11y="Commentaires" />
      <Action icon="reply" flip onPress={onShare} a11y="Partager" />
      {onBoost ? <Action icon="rocket-launch" color={colors.amber} onPress={onBoost} a11y="Booster ma vidéo" /> : null}
      <Action icon="visibility" label={nombre(viewCount)} a11y="Nombre de vues" />
      {onReport ? <Action icon="flag" size={25} color={colors.white85} onPress={onReport} a11y="Signaler ce contenu" /> : null}
    </View>
  );
}

function Action({
  icon,
  label,
  color = colors.white,
  onPress,
  a11y,
  flip = false,
  size = 31,
}: {
  icon: IconName;
  size?: number;
  label?: string;
  color?: string;
  onPress?: () => void;
  a11y: string;
  flip?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={a11y}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.action, pressed && { transform: [{ scale: 0.9 }] }]}
    >
      <Icon name={icon} size={size} color={color} style={[styles.shadow, flip && { transform: [{ scaleX: -1 }] }]} />
      {label !== undefined ? <Text style={styles.count}>{label}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  col: { position: "absolute", right: 10, alignItems: "center", gap: 14 },
  avatarWrap: { marginBottom: 8 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: colors.white,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarClient: { backgroundColor: "#0f172a" },
  avatarPro: { backgroundColor: colors.white, padding: 4 },
  initiale: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  plus: {
    position: "absolute",
    bottom: -7,
    alignSelf: "center",
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  plusOff: { backgroundColor: colors.subscribeRed, borderColor: colors.white20 },
  plusOn: { backgroundColor: colors.white, borderColor: colors.white },
  action: { alignItems: "center", gap: 2 },
  shadow: { textShadowColor: "rgba(0,0,0,0.8)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4 },
  count: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12, ...textShadow },
});
