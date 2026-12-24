import { useT } from "@/providers/LangProvider";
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
import { InvitesColonne, pisteCamera } from "./InvitesColonne";
import { LiveChat } from "./LiveChat";
import { useParticipationLive } from "./useParticipationLive";
import { useLiveRoom } from "./useLiveRoom";
import { Tr } from "@/components/ui/Tr";

registerGlobals();

type Etape = "chargement" | "attente" | "en_direct" | "termine" | "introuvable" | "erreur";

/**
 * Spectateur d'un live — port de web/app/live/[id]/page.tsx : vidéo du
 * diffuseur (ou de l'invité mis au premier plan), vignettes des invités,
 * chat, likes et participation en vidéo pour les abonnés.
 */
export default function LiveViewer({ id }: { id: string }) {
  const { T } = useT();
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
  const participation = useParticipationLive(room, hostId, id);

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

  // Premier plan : l'invité choisi par le diffuseur, sinon le diffuseur.
  const vedette = participation.vedette;
  const moi = room?.localParticipant.identity ?? null;
  const videoPrincipale = vedette ? pisteCamera(vedette) : video;
  const diffuseur = hostId ? room?.remoteParticipants.get(hostId) : undefined;
  const vignettes = [
    ...(vedette && diffuseur ? [diffuseur] : []),
    ...participation.invites.filter((p) => p.identity !== vedette?.identity),
  ];

  return (
    <View style={styles.page}>
      {videoPrincipale ? (
        <VideoView videoTrack={videoPrincipale} style={StyleSheet.absoluteFill} objectFit="cover" mirror={vedette?.identity === moi} />
      ) : null}
      <InvitesColonne participants={vignettes} moi={moi} top={insets.top + 60} version={participation.version} />
      {etape !== "en_direct" || enPause ? (
        <View style={styles.centre}>
          <ActivityIndicator color={colors.white} />
          <Text style={styles.info}>{enPause ? T("Live en pause…") : etape === "attente" ? T("En attente du diffuseur…") : T("Connexion au live…")}</Text>
        </View>
      ) : null}

      <View style={[styles.haut, { top: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} style={styles.rond} accessibilityLabel={T("Quitter le live")}>
          <Icon name="close" size={22} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.auteur} numberOfLines={1}>{live?.auteur?.nom ?? ""}</Text>
          {live?.titre ? <Text style={styles.titre} numberOfLines={1}>{live.titre}</Text> : null}
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeTxt}><Tr>{"EN DIRECT"}</Tr></Text>
        </View>
        <View style={styles.compteur}>
          <Icon name="visibility" size={14} />
          <Text style={styles.compteurTxt}>{spectateurs}</Text>
          <Icon name="favorite" size={14} color={colors.likeRed} />
          <Text style={styles.compteurTxt}>{likes}</Text>
        </View>
      </View>

      {/* Participation en vidéo : réservée aux abonnés (seuls autorisés à écrire au diffuseur). */}
      {etape === "en_direct" && peutChatter ? (
        <View style={[styles.participation, { top: insets.top + 60 }]}>
          {participation.statut === "invite" ? (
            <>
              <Pressable
                onPress={participation.basculerMicro}
                style={styles.rond}
                accessibilityLabel={participation.micActif ? T("Couper le micro") : T("Activer le micro")}
              >
                <Icon name={participation.micActif ? "mic" : "mic-off"} size={20} color={participation.micActif ? colors.white : "#fca5a5"} />
              </Pressable>
              <Pressable onPress={participation.quitter} style={[styles.pilule, { backgroundColor: colors.otelixRed }]} accessibilityRole="button">
                <Icon name="call-end" size={16} />
                <Text style={styles.piluleTxt}><Tr>{"Quitter"}</Tr></Text>
              </Pressable>
            </>
          ) : participation.statut === "demande" ? (
            <Pressable onPress={participation.annulerDemande} style={styles.pilule} accessibilityRole="button">
              <ActivityIndicator size="small" color={colors.white} />
              <Text style={styles.piluleTxt}><Tr>{"Demande envoyée · Annuler"}</Tr></Text>
            </Pressable>
          ) : (
            <Pressable onPress={participation.demander} style={styles.pilule} accessibilityRole="button">
              <Icon name="videocam" size={16} />
              <Text style={styles.piluleTxt}><Tr>{"Participer en vidéo"}</Tr></Text>
            </Pressable>
          )}
        </View>
      ) : null}
      {participation.erreur ? (
        <View style={[styles.toast, { top: insets.top + 110 }]}>
          <Text style={styles.toastTxt}>{participation.erreur}</Text>
        </View>
      ) : null}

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
  participation: { position: "absolute", left: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  pilule: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 18,
    paddingHorizontal: 12,
    height: 36,
    borderWidth: 1,
    borderColor: colors.white20,
  },
  piluleTxt: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  toast: { position: "absolute", left: 12, right: 110, backgroundColor: "rgba(0,0,0,0.75)", borderRadius: 12, padding: 10 },
  toastTxt: { color: colors.white, fontFamily: fonts.inter, fontSize: 12 },
});
