import { registerGlobals, VideoView } from "@livekit/react-native";
import { Room, RoomEvent, Track, type RemoteParticipant, type RemoteTrack, type RemoteVideoTrack } from "livekit-client";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ApiError } from "@/lib/api";
import type { InfosLive } from "@/lib/lives";
import { colors, fonts } from "@/theme";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Message } from "../ui/States";
import { LiveChat } from "./LiveChat";
import { useLiveRoom } from "./useLiveRoom";

registerGlobals();

type Etape = "chargement" | "attente" | "en_direct" | "termine" | "introuvable" | "erreur";

/** Spectateur d'un live — port de web/app/live/[id]/page.tsx. */
export default function LiveViewer({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const [etape, setEtape] = useState<Etape>("chargement");
  const [live, setLive] = useState<InfosLive | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [video, setVideo] = useState<RemoteVideoTrack | null>(null);
  const [peutChatter, setPeutChatter] = useState(false);
  const [connecte, setConnecte] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [abonnement, setAbonnement] = useState<"idle" | "envoi" | "erreur">("idle");
  const hostId = live?.auteur?.id ?? null;
  const { messages, spectateurs, likes, enPause, envoyer, aimer } = useLiveRoom(room, hostId);

  useEffect(() => {
    let annule = false;
    let r: Room | null = null;
    (async () => {
      try {
        const [infos, jeton] = await Promise.all([
          api<{ live: InfosLive }>(`/api/lives/${id}`),
          api<{ token: string; url: string; connecte: boolean; peutChatter: boolean }>(`/api/lives/${id}/jeton`, { method: "POST" }).catch((e) => e as ApiError),
        ]);
        if (annule) return;
        setLive(infos.live);
        if (infos.live.statut !== "en_cours") return setEtape("termine");
        if (jeton instanceof ApiError) {
          if (jeton.status === 410) return setEtape("termine");
          throw jeton;
        }
        setPeutChatter(jeton.peutChatter);
        setConnecte(jeton.connecte);
        const diffuseur = infos.live.auteur?.id;
        r = new Room({ adaptiveStream: true, dynacast: true });
        const attacher = (track: RemoteTrack, p: RemoteParticipant) => {
          if (p.identity !== diffuseur) return;
          if (track.kind === Track.Kind.Video) {
            setVideo(track as RemoteVideoTrack);
            setEtape("en_direct");
          }
        };
        r.on(RoomEvent.TrackSubscribed, (track, _pub, p) => attacher(track, p));
        r.on(RoomEvent.ParticipantDisconnected, (p) => {
          if (p.identity === diffuseur) setEtape("termine");
        });
        r.on(RoomEvent.Disconnected, () => setEtape((e) => (e === "en_direct" || e === "attente" ? "termine" : e)));
        await r.connect(jeton.url, jeton.token);
        if (annule) {
          r.disconnect();
          return;
        }
        setRoom(r);
        setEtape((e) => (e === "chargement" ? "attente" : e));
        r.remoteParticipants.forEach((p) =>
          p.trackPublications.forEach((pub) => {
            if (pub.track) attacher(pub.track as RemoteTrack, p);
          }),
        );
      } catch (e) {
        if (annule) return;
        if (e instanceof ApiError && e.status === 404) return setEtape("introuvable");
        setErreur(e instanceof Error ? e.message : "Impossible de rejoindre le live.");
        setEtape("erreur");
      }
    })();
    return () => {
      annule = true;
      r?.disconnect();
    };
  }, [id]);

  // Connecté mais pas abonné : s'abonner ouvre likes et commentaires.
  const sAbonner = async () => {
    if (!hostId || abonnement === "envoi") return;
    setAbonnement("envoi");
    try {
      await api("/api/feed/follow-traveler", { method: "POST", body: { travelerId: hostId, action: "follow" } });
      await api(`/api/lives/${id}/interactions`, { method: "POST" });
      setPeutChatter(true);
      setAbonnement("idle");
    } catch {
      setAbonnement("erreur");
    }
  };

  if (etape === "termine" || etape === "introuvable" || etape === "erreur") {
    return (
      <Message
        icon={etape === "termine" ? "videocam-off" : "error-outline"}
        title={etape === "termine" ? "Ce live est terminé" : etape === "introuvable" ? "Live introuvable" : "Live indisponible"}
        text={erreur ?? undefined}
        actionLabel={live?.auteur ? `Voir le profil de ${live.auteur.nom}` : "Retour"}
        onAction={() =>
          live?.auteur
            ? router.replace(live.auteur.hotelId ? `/hotels/${live.auteur.hotelId}` : `/voyageurs/${live.auteur.id}`)
            : router.back()
        }
      />
    );
  }

  return (
    <View style={styles.page}>
      {video ? <VideoView videoTrack={video} style={StyleSheet.absoluteFill} objectFit="cover" /> : null}
      {etape !== "en_direct" || enPause ? (
        <View style={styles.centre}>
          <ActivityIndicator color={colors.white} />
          <Text style={styles.info}>{enPause ? "Live en pause…" : etape === "attente" ? "En attente du diffuseur…" : "Connexion au live…"}</Text>
        </View>
      ) : null}

      <View style={[styles.haut, { top: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} style={styles.rond} accessibilityLabel="Quitter le live">
          <Icon name="close" size={22} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.auteur} numberOfLines={1}>{live?.auteur?.nom ?? ""}</Text>
          {live?.titre ? <Text style={styles.titre} numberOfLines={1}>{live.titre}</Text> : null}
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeTxt}>EN DIRECT</Text>
        </View>
        <View style={styles.compteur}>
          <Icon name="visibility" size={14} />
          <Text style={styles.compteurTxt}>{spectateurs}</Text>
          <Icon name="favorite" size={14} color={colors.likeRed} />
          <Text style={styles.compteurTxt}>{likes}</Text>
        </View>
      </View>

      <LiveChat
        messages={messages}
        peutChatter={peutChatter}
        onEnvoyer={envoyer}
        onAimer={aimer}
        bottom={insets.bottom + 12}
        invitation={
          connecte ? (
            <Button
              label={abonnement === "erreur" ? "Réessayer" : "S’abonner pour commenter"}
              icon="person-add"
              loading={abonnement === "envoi"}
              onPress={sAbonner}
            />
          ) : (
            <Button label="Se connecter pour commenter" onPress={() => router.push("/connexion")} />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#070709" },
  centre: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", gap: 10 },
  info: { color: colors.white70, fontFamily: fonts.inter, fontSize: 14 },
  haut: { position: "absolute", left: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  rond: { width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  auteur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  titre: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12 },
  badge: { backgroundColor: colors.otelixRed, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  badgeTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11 },
  compteur: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  compteurTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12, marginRight: 4 },
});
