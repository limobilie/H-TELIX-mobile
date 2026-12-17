import { registerGlobals, VideoView } from "@livekit/react-native";
import { createLocalTracks, Room, RoomEvent, Track, type LocalTrack, type LocalVideoTrack } from "livekit-client";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ApiError } from "@/lib/api";
import { colors, fonts } from "@/theme";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { LiveChat } from "./LiveChat";
import { useLiveRoom } from "./useLiveRoom";

registerGlobals();

type Etape = "preparation" | "lancement" | "en_direct" | "termine";

/**
 * Diffuser un live — port simplifié de web/app/live/diffuser/page.tsx
 * (créateurs OTELIX et Miss Wê, vérifié par le serveur) : aperçu caméra,
 * titre, lancement, chat, pause, changement de caméra, arrêt. La
 * participation vidéo des invités et l'enregistrement restent sur le web.
 */
export default function LiveBroadcaster() {
  const insets = useSafeAreaInsets();
  const [etape, setEtape] = useState<Etape>("preparation");
  const [titre, setTitre] = useState("");
  const [pistes, setPistes] = useState<LocalTrack[]>([]);
  const [face, setFace] = useState<"user" | "environment">("user");
  const [room, setRoom] = useState<Room | null>(null);
  const [liveId, setLiveId] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const roomRef = useRef<Room | null>(null);
  const pistesRef = useRef<LocalTrack[]>([]);
  const hostId = room?.localParticipant.identity ?? null;
  const { messages, spectateurs, likes, enPause, envoyer, signalerPause } = useLiveRoom(room, hostId);
  const video = pistes.find((p) => p.kind === Track.Kind.Video) as LocalVideoTrack | undefined;

  // Aperçu caméra + micro dès l'ouverture.
  useEffect(() => {
    let annule = false;
    createLocalTracks({ audio: true, video: { facingMode: "user" } })
      .then((t) => {
        if (annule) return t.forEach((x) => x.stop());
        pistesRef.current = t;
        setPistes(t);
      })
      .catch(() => setErreur("Autorisez la caméra et le micro pour lancer un live."));
    return () => {
      annule = true;
      pistesRef.current.forEach((x) => x.stop());
      roomRef.current?.disconnect();
    };
  }, []);

  const lancer = async () => {
    setEtape("lancement");
    setErreur(null);
    let salle: Room | null = null;
    try {
      const data = await api<{ live: { id: string }; token: string; url: string }>("/api/lives", { method: "POST", body: { titre } });
      salle = new Room({ adaptiveStream: true, dynacast: true });
      salle.on(RoomEvent.Disconnected, () => setEtape((e) => (e === "en_direct" ? "termine" : e)));
      await salle.connect(data.url, data.token);
      await Promise.all(pistesRef.current.map((t) => salle!.localParticipant.publishTrack(t)));
      roomRef.current = salle;
      setRoom(salle);
      setLiveId(data.live.id);
      setEtape("en_direct");
    } catch (e) {
      salle?.disconnect();
      setErreur(e instanceof ApiError || e instanceof Error ? e.message : "Impossible de lancer le live.");
      setEtape("preparation");
    }
  };

  const arreter = async () => {
    setEtape("termine");
    try {
      if (liveId) await api(`/api/lives/${liveId}`, { method: "DELETE" });
    } finally {
      await roomRef.current?.disconnect();
      roomRef.current = null;
      setRoom(null);
      pistesRef.current.forEach((x) => x.stop());
    }
  };

  const confirmerArret = () =>
    Alert.alert("Arrêter le live ?", "Vos spectateurs seront déconnectés.", [
      { text: "Continuer", style: "cancel" },
      { text: "Arrêter", style: "destructive", onPress: arreter },
    ]);

  const retourner = async () => {
    const suivante = face === "user" ? "environment" : "user";
    await video?.restartTrack({ facingMode: suivante }).catch(() => {});
    setFace(suivante);
  };

  if (etape === "termine") {
    return (
      <View style={[styles.page, styles.centre]}>
        <Icon name="videocam-off" size={56} color={colors.otelixRed} />
        <Text style={styles.fin}>Live terminé</Text>
        <Text style={styles.info}>{likes} j’aime · merci d’avoir partagé ce moment.</Text>
        <Button label="Retour" onPress={() => router.back()} style={{ alignSelf: "stretch", marginHorizontal: 32 }} />
      </View>
    );
  }

  return (
    <View style={styles.page}>
      {video ? <VideoView videoTrack={video} style={StyleSheet.absoluteFill} objectFit="cover" mirror={face === "user"} /> : null}

      <View style={[styles.haut, { top: insets.top + 8 }]}>
        <Pressable onPress={() => (etape === "en_direct" ? confirmerArret() : router.back())} style={styles.rond} accessibilityLabel="Fermer">
          <Icon name="close" size={22} />
        </Pressable>
        {etape === "en_direct" ? (
          <>
            <View style={styles.badge}><Text style={styles.badgeTxt}>EN DIRECT</Text></View>
            <View style={styles.compteur}>
              <Icon name="visibility" size={14} />
              <Text style={styles.compteurTxt}>{spectateurs}</Text>
              <Icon name="favorite" size={14} color={colors.likeRed} />
              <Text style={styles.compteurTxt}>{likes}</Text>
            </View>
          </>
        ) : null}
        <View style={{ flex: 1 }} />
        <Pressable onPress={retourner} style={styles.rond} accessibilityLabel="Changer de caméra">
          <Icon name="flip-camera-ios" size={22} />
        </Pressable>
        {etape === "en_direct" ? (
          <Pressable onPress={() => signalerPause(!enPause)} style={styles.rond} accessibilityLabel={enPause ? "Reprendre" : "Pause"}>
            <Icon name={enPause ? "play-arrow" : "pause"} size={22} />
          </Pressable>
        ) : null}
      </View>

      {etape === "en_direct" ? (
        <LiveChat messages={messages} peutChatter onEnvoyer={envoyer} bottom={insets.bottom + 12} />
      ) : (
        <View style={[styles.prep, { bottom: insets.bottom + 16 }]}>
          <TextInput
            value={titre}
            onChangeText={setTitre}
            maxLength={80}
            placeholder="Titre du live (facultatif)"
            placeholderTextColor={colors.white60}
            style={styles.input}
          />
          {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
          <Button label="Lancer le live" icon="sensors" onPress={lancer} loading={etape === "lancement"} disabled={!video} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#070709" },
  centre: { alignItems: "center", justifyContent: "center", gap: 12 },
  fin: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  info: { color: colors.white70, fontFamily: fonts.inter, fontSize: 14, marginBottom: 12 },
  haut: { position: "absolute", left: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  rond: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  badge: { backgroundColor: colors.otelixRed, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  badgeTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11 },
  compteur: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  compteurTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12, marginRight: 4 },
  prep: { position: "absolute", left: 16, right: 16, gap: 10 },
  input: { height: 48, borderRadius: 14, paddingHorizontal: 16, backgroundColor: "rgba(0,0,0,0.55)", borderWidth: 1, borderColor: colors.white20, color: colors.white, fontFamily: fonts.inter, fontSize: 15 },
  erreur: { color: "#fca5a5", fontFamily: fonts.interMedium, fontSize: 13, textAlign: "center" },
});
