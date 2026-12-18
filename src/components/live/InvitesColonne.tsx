import { VideoView } from "@livekit/react-native";
import { Track, type Participant } from "livekit-client";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/theme";
import { Icon } from "../ui/Icon";

/** Piste caméra d'un participant (locale ou distante), si elle est active. */
export function pisteCamera(p: Participant | null | undefined) {
  const pub = p?.getTrackPublication(Track.Source.Camera);
  return pub && !pub.isMuted ? pub.videoTrack : undefined;
}

/**
 * Vignettes des personnes qui ne sont pas au premier plan : les invités du
 * live, et le diffuseur quand un invité a été mis devant (comme le web).
 * `version` force le rendu quand une piste change (useParticipationLive).
 */
export function InvitesColonne({
  participants,
  moi,
  top,
  version,
  onPress,
}: {
  participants: Participant[];
  /** Identité locale : sa vignette est affichée en miroir et marquée « Vous ». */
  moi: string | null;
  top: number;
  version: number;
  onPress?: (p: Participant) => void;
}) {
  if (participants.length === 0) return null;
  return (
    <View style={[styles.colonne, { top }]} key={version}>
      {participants.map((p) => {
        const video = pisteCamera(p);
        const estMoi = p.identity === moi;
        const nom = estMoi ? "Vous" : p.name || "Voyageur";
        return (
          <Pressable
            key={p.identity}
            onPress={onPress ? () => onPress(p) : undefined}
            disabled={!onPress}
            style={styles.vignette}
            accessibilityLabel={nom}
          >
            {video ? (
              <VideoView videoTrack={video} style={StyleSheet.absoluteFill} objectFit="cover" mirror={estMoi} zOrder={1} />
            ) : (
              <Text style={styles.initiale}>{nom.charAt(0).toUpperCase()}</Text>
            )}
            <View style={styles.bas}>
              {!p.isMicrophoneEnabled ? <Icon name="mic-off" size={11} color="#fca5a5" /> : null}
              <Text style={styles.nom} numberOfLines={1}>{nom}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  colonne: { position: "absolute", right: 10, gap: 6, width: 84 },
  vignette: {
    width: 84,
    height: 112,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#1a1b24",
    borderWidth: 1,
    borderColor: colors.white20,
    alignItems: "center",
    justifyContent: "center",
  },
  initiale: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26 },
  bas: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 3,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  nom: { flex: 1, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 10 },
});
