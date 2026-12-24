import { useT } from "@/providers/LangProvider";
import { registerGlobals, VideoView } from "@livekit/react-native";
import { createLocalTracks, Room, RoomEvent, Track, type LocalTrack, type LocalVideoTrack, type Participant } from "livekit-client";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ApiError } from "@/lib/api";
import { colors, fonts } from "@/theme";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Sheet } from "../ui/Sheet";
import { InvitesColonne, pisteCamera } from "./InvitesColonne";
import { LiveChat } from "./LiveChat";
import { MAX_INVITES, useParticipationLive } from "./useParticipationLive";
import { useLiveRoom } from "./useLiveRoom";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";

registerGlobals();

type Etape = "preparation" | "lancement" | "en_direct" | "termine";

/**
 * Diffuser un live — port simplifié de web/app/live/diffuser/page.tsx
 * (créateurs OTELIX et Miss Wê, vérifié par le serveur) : aperçu caméra,
 * titre, lancement, chat, pause, changement de caméra, arrêt, et participation
 * des spectateurs en vidéo (demandes, invités, premier plan). L'enregistrement
 * reste sur le web.
 */
export default function LiveBroadcaster() {
  const { T } = useT();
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
  const participation = useParticipationLive(room, hostId, liveId);
  const [panneau, setPanneau] = useState(false);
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
    alerte("Arrêter le live ?", "Vos spectateurs seront déconnectés.", [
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
        <Text style={styles.fin}><Tr>{"Live terminé"}</Tr></Text>
        <Text style={styles.info}>{likes} <Tr>j’aime · merci d’avoir partagé ce moment.</Tr></Text>
        <Button label="Retour" onPress={() => router.back()} style={{ alignSelf: "stretch", marginHorizontal: 32 }} />
      </View>
    );
  }

  // Premier plan : l'invité choisi, sinon ma caméra ; je passe alors en vignette.
  const vedette = participation.vedette;
  const videoVedette = vedette ? pisteCamera(vedette) : undefined;
  const vignettes: Participant[] = [
    ...(vedette && room ? [room.localParticipant] : []),
    ...participation.invites.filter((p) => p.identity !== vedette?.identity),
  ];

  // Actions sur une vignette : premier plan, retrait.
  const gererVignette = (p: Participant) => {
    if (p.identity === hostId) {
      participation.mettreDevant(null);
      return;
    }
    const nom = p.name || "Voyageur";
    alerte(nom, undefined, [
      vedette?.identity === p.identity
        ? { text: "Me remettre au premier plan", onPress: () => participation.mettreDevant(null) }
        : { text: "Mettre au premier plan", onPress: () => participation.mettreDevant(p.identity) },
      { text: "Retirer du live", style: "destructive", onPress: () => participation.retirer(p.identity) },
      { text: "Annuler", style: "cancel" },
    ]);
  };

  return (
    <View style={styles.page}>
      {videoVedette ? (
        <VideoView videoTrack={videoVedette} style={StyleSheet.absoluteFill} objectFit="cover" />
      ) : video ? (
        <VideoView videoTrack={video} style={StyleSheet.absoluteFill} objectFit="cover" mirror={face === "user"} />
      ) : null}
      {etape === "en_direct" ? (
        <InvitesColonne participants={vignettes} moi={hostId} top={insets.top + 60} version={participation.version} onPress={gererVignette} />
      ) : null}

      <View style={[styles.haut, { top: insets.top + 8 }]}>
        <Pressable onPress={() => (etape === "en_direct" ? confirmerArret() : router.back())} style={styles.rond} accessibilityLabel={T("Fermer")}>
          <Icon name="close" size={22} />
        </Pressable>
        {etape === "en_direct" ? (
          <>
            <View style={styles.badge}><Text style={styles.badgeTxt}><Tr>{"EN DIRECT"}</Tr></Text></View>
            <View style={styles.compteur}>
              <Icon name="visibility" size={14} />
              <Text style={styles.compteurTxt}>{spectateurs}</Text>
              <Icon name="favorite" size={14} color={colors.likeRed} />
              <Text style={styles.compteurTxt}>{likes}</Text>
            </View>
          </>
        ) : null}
        <View style={{ flex: 1 }} />
        <Pressable onPress={retourner} style={styles.rond} accessibilityLabel={T("Changer de caméra")}>
          <Icon name="flip-camera-ios" size={22} />
        </Pressable>
        {etape === "en_direct" ? (
          <Pressable onPress={() => setPanneau(true)} style={styles.rond} accessibilityLabel={T("Participants ({n} demandes)", { n: participation.demandes.length })}>
            <Icon name="group-add" size={22} />
            {participation.demandes.length > 0 ? (
              <View style={styles.pastille}>
                <Text style={styles.pastilleTxt}>{participation.demandes.length}</Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}
        {etape === "en_direct" ? (
          <Pressable onPress={() => signalerPause(!enPause)} style={styles.rond} accessibilityLabel={enPause ? T("Reprendre") : T("Pause")}>
            <Icon name={enPause ? "play-arrow" : "pause"} size={22} />
          </Pressable>
        ) : null}
      </View>

      {participation.erreur ? (
        <View style={[styles.toast, { top: insets.top + 60 }]}>
          <Text style={styles.toastTxt}>{participation.erreur}</Text>
        </View>
      ) : null}

      <Sheet visible={panneau} onClose={() => setPanneau(false)} title="Participants" subtitle={`${participation.invites.length}/${MAX_INVITES} invités en vidéo`} icon="group-add">
        <View style={{ gap: 10 }}>
          <Text style={styles.section}><Tr>{"Demandes"}</Tr></Text>
          {participation.demandes.length === 0 ? (
            <Text style={styles.vide}><Tr>{"Aucune demande pour le moment. Vos abonnés peuvent demander à participer en vidéo."}</Tr></Text>
          ) : (
            participation.demandes.map((d) => (
              <View key={d.identity} style={styles.ligne}>
                <Text style={styles.ligneNom} numberOfLines={1}>{d.nom}</Text>
                <Pressable onPress={() => participation.refuser(d.identity)} style={styles.btnSecondaire} accessibilityRole="button">
                  <Text style={styles.btnTxt}><Tr>{"Refuser"}</Tr></Text>
                </Pressable>
                <Pressable onPress={() => participation.accepter(d.identity)} style={styles.btnPrimaire} accessibilityRole="button">
                  <Text style={styles.btnTxt}><Tr>{"Accepter"}</Tr></Text>
                </Pressable>
              </View>
            ))
          )}
          {participation.invites.length > 0 ? <Text style={styles.section}><Tr>{"En vidéo"}</Tr></Text> : null}
          {participation.invites.map((p) => (
            <View key={p.identity} style={styles.ligne}>
              <Text style={styles.ligneNom} numberOfLines={1}>{p.name || T("Voyageur")}</Text>
              <Pressable
                onPress={() => participation.mettreDevant(vedette?.identity === p.identity ? null : p.identity)}
                style={styles.btnSecondaire}
                accessibilityRole="button"
              >
                <Text style={styles.btnTxt}><Tr>{vedette?.identity === p.identity ? "Retirer du premier plan" : "Premier plan"}</Tr></Text>
              </Pressable>
              <Pressable onPress={() => participation.retirer(p.identity)} style={styles.btnPrimaire} accessibilityRole="button">
                <Text style={styles.btnTxt}><Tr>{"Retirer"}</Tr></Text>
              </Pressable>
            </View>
          ))}
        </View>
      </Sheet>

      {etape === "en_direct" ? (
        <LiveChat messages={messages} peutChatter onEnvoyer={envoyer} bottom={insets.bottom + 12} />
      ) : (
        <View style={[styles.prep, { bottom: insets.bottom + 16 }]}>
          <TextInput
            value={titre}
            onChangeText={setTitre}
            maxLength={80}
            placeholder={T("Titre du live (facultatif)")}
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
  pastille: { position: "absolute", top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  pastilleTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10 },
  toast: { position: "absolute", left: 12, right: 110, backgroundColor: "rgba(0,0,0,0.75)", borderRadius: 12, padding: 10 },
  toastTxt: { color: colors.white, fontFamily: fonts.inter, fontSize: 12 },
  section: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 12, textTransform: "uppercase", marginTop: 4 },
  vide: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 12, backgroundColor: "#1a1b24" },
  ligneNom: { flex: 1, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  btnPrimaire: { backgroundColor: colors.otelixRed, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  btnSecondaire: { backgroundColor: colors.white10, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  btnTxt: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
});
