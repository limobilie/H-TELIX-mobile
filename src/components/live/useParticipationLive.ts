import { RoomEvent, VideoPresets, type Participant, type RemoteParticipant, type Room } from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { depuisOctets, versOctets } from "@/lib/lives";

/** Nombre maximum d'invités à côté du diffuseur (web : MAX_INVITES, serveur : MAX_INVITES_LIVE). */
export const MAX_INVITES = 12;

export interface DemandeParticipation {
  identity: string;
  nom: string;
}

/** Spectateur : où en est sa participation. */
export type StatutParticipation = "aucun" | "demande" | "invite";

const peutPublier = (p: Participant) => Boolean(p.permissions?.canPublish);

/**
 * Participation au live (invités en vidéo, 12 au maximum) — port de
 * web/components/live/useParticipationLive.ts, même protocole de messages
 * (participation_demande / _annulee / _refusee, vedette) pour fonctionner
 * avec les diffuseurs et spectateurs du site.
 *
 * - Spectateur abonné : demander / annuler ; une fois accepté, caméra et micro
 *   s'ouvrent ; il peut quitter quand il veut.
 * - Diffuseur : reçoit les demandes, accepte ou refuse, retire un invité,
 *   met un invité au premier plan.
 * Le droit de publier est toujours accordé ou repris par le serveur
 * (POST /api/lives/[id]/participation).
 */
export function useParticipationLive(room: Room | null, hostId: string | null, liveId: string | null) {
  const [invites, setInvites] = useState<Participant[]>([]);
  const [demandes, setDemandes] = useState<DemandeParticipation[]>([]);
  const [statut, setStatut] = useState<StatutParticipation>("aucun");
  const [micActif, setMicActif] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  // Incrémenté à chaque changement de piste : les vignettes se mettent à jour.
  const [version, setVersion] = useState(0);
  const ordreRef = useRef(new Map<string, number>());
  const etaitInviteRef = useRef(false);
  const [vedetteId, setVedetteId] = useState<string | null>(null);
  const vedetteRef = useRef<string | null>(null);

  const montrerErreur = useCallback((msg: string) => {
    setErreur(msg);
    setTimeout(() => setErreur(null), 4000);
  }, []);

  const appelerServeur = useCallback(
    async (action: "accepter" | "retirer" | "quitter", userId?: string) => {
      if (!liveId) return false;
      try {
        await api(`/api/lives/${liveId}/participation`, { method: "POST", body: { action, userId } });
        return true;
      } catch (e) {
        montrerErreur(e instanceof ApiError && e.status !== 0 ? e.message : "Connexion instable, réessayez.");
        return false;
      }
    },
    [liveId, montrerErreur],
  );

  useEffect(() => {
    if (!room) return;
    const suisDiffuseur = room.localParticipant.identity === hostId;

    // Invités (droit de publier, hors diffuseur), dans l'ordre d'arrivée.
    const recalculer = () => {
      const tous: Participant[] = [...room.remoteParticipants.values()];
      if (!suisDiffuseur) tous.push(room.localParticipant);
      const liste = tous.filter((p) => p.identity !== hostId && peutPublier(p));
      const ordre = ordreRef.current;
      liste.forEach((p) => {
        if (!ordre.has(p.identity)) ordre.set(p.identity, Date.now() + ordre.size / 1000);
      });
      for (const id of [...ordre.keys()]) if (!liste.some((p) => p.identity === id)) ordre.delete(id);
      setInvites(liste.sort((a, b) => (ordre.get(a.identity) ?? 0) - (ordre.get(b.identity) ?? 0)).slice(0, MAX_INVITES));
      setVersion((v) => v + 1);
    };

    // Spectateur : accepté → caméra + micro ; retiré → tout s'éteint.
    const majMonStatut = async () => {
      if (suisDiffuseur) return;
      const invite = peutPublier(room.localParticipant);
      if (invite && !etaitInviteRef.current) {
        etaitInviteRef.current = true;
        setStatut("invite");
        setMicActif(true);
        try {
          // 540p : les invités sont surtout vus en vignette (comme le web).
          await room.localParticipant.setCameraEnabled(true, { resolution: VideoPresets.h540.resolution, facingMode: "user" });
        } catch {
          montrerErreur("Caméra indisponible : autorisez-la dans les réglages du téléphone.");
        }
        try {
          await room.localParticipant.setMicrophoneEnabled(true);
        } catch {
          setMicActif(false);
        }
      } else if (!invite && etaitInviteRef.current) {
        etaitInviteRef.current = false;
        setStatut("aucun");
        await room.localParticipant.setCameraEnabled(false).catch(() => {});
        await room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
      }
      recalculer();
    };

    const recu = (payload: Uint8Array, participant?: RemoteParticipant) => {
      if (!participant) return;
      let data: { type?: string; id?: unknown } | null = null;
      try {
        data = JSON.parse(depuisOctets(payload));
      } catch {
        return;
      }
      // Personne au premier plan : seul le diffuseur décide.
      if (data?.type === "vedette" && participant.identity === hostId) {
        const id = typeof data.id === "string" ? data.id : null;
        vedetteRef.current = id;
        setVedetteId(id);
        return;
      }
      if (suisDiffuseur) {
        if (data?.type === "participation_demande") {
          setDemandes((d) =>
            d.some((x) => x.identity === participant.identity) ? d : [...d, { identity: participant.identity, nom: participant.name || "Voyageur" }],
          );
        } else if (data?.type === "participation_annulee") {
          setDemandes((d) => d.filter((x) => x.identity !== participant.identity));
        }
        return;
      }
      if (data?.type === "participation_refusee" && participant.identity === hostId) {
        setStatut((s) => (s === "demande" ? "aucun" : s));
        montrerErreur("Votre demande de participation n'a pas été acceptée.");
      }
    };

    const depart = (p: RemoteParticipant) => {
      setDemandes((d) => d.filter((x) => x.identity !== p.identity));
      recalculer();
    };
    // Diffuseur : un spectateur qui arrive apprend qui est au premier plan.
    const arrivee = (p: RemoteParticipant) => {
      if (!suisDiffuseur || !vedetteRef.current) return;
      room.localParticipant
        .publishData(versOctets(JSON.stringify({ type: "vedette", id: vedetteRef.current })), { reliable: true, destinationIdentities: [p.identity] })
        .catch(() => {});
    };
    const permissions = (_prev: unknown, p?: Participant) => {
      if (p && p.identity === room.localParticipant.identity) void majMonStatut();
      else {
        if (p && peutPublier(p)) setDemandes((d) => d.filter((x) => x.identity !== p.identity));
        recalculer();
      }
    };

    recalculer();
    void majMonStatut();
    const evenementsPistes = [
      RoomEvent.TrackPublished,
      RoomEvent.TrackUnpublished,
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.ParticipantConnected,
    ] as const;
    evenementsPistes.forEach((e) => room.on(e, recalculer));
    room.on(RoomEvent.ParticipantDisconnected, depart);
    room.on(RoomEvent.ParticipantConnected, arrivee);
    room.on(RoomEvent.ParticipantPermissionsChanged, permissions);
    room.on(RoomEvent.DataReceived, recu);
    return () => {
      evenementsPistes.forEach((e) => room.off(e, recalculer));
      room.off(RoomEvent.ParticipantDisconnected, depart);
      room.off(RoomEvent.ParticipantConnected, arrivee);
      room.off(RoomEvent.ParticipantPermissionsChanged, permissions);
      room.off(RoomEvent.DataReceived, recu);
    };
  }, [room, hostId, montrerErreur]);

  const envoyerA = useCallback(
    (destinataire: string, type: string) => {
      if (!room) return Promise.resolve();
      return room.localParticipant
        .publishData(versOctets(JSON.stringify({ type })), { reliable: true, destinationIdentities: [destinataire] })
        .catch(() => {});
    },
    [room],
  );

  /* ── Spectateur ── */
  const demander = useCallback(async () => {
    if (!hostId || statut !== "aucun") return;
    setStatut("demande");
    await envoyerA(hostId, "participation_demande");
  }, [hostId, statut, envoyerA]);

  const annulerDemande = useCallback(async () => {
    if (!hostId || statut !== "demande") return;
    setStatut("aucun");
    await envoyerA(hostId, "participation_annulee");
  }, [hostId, statut, envoyerA]);

  const quitter = useCallback(async () => {
    if (!room) return;
    await room.localParticipant.setCameraEnabled(false).catch(() => {});
    await room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
    await appelerServeur("quitter");
  }, [room, appelerServeur]);

  const basculerMicro = useCallback(async () => {
    if (!room || statut !== "invite") return;
    try {
      await room.localParticipant.setMicrophoneEnabled(!micActif);
      setMicActif(!micActif);
    } catch {
      montrerErreur("Micro indisponible.");
    }
  }, [room, statut, micActif, montrerErreur]);

  /* ── Diffuseur ── */
  const accepter = useCallback(
    async (identity: string) => {
      if (invites.length >= MAX_INVITES) {
        montrerErreur(`Maximum ${MAX_INVITES} participants à la fois.`);
        return;
      }
      if (await appelerServeur("accepter", identity)) setDemandes((d) => d.filter((x) => x.identity !== identity));
    },
    [invites.length, appelerServeur, montrerErreur],
  );

  const refuser = useCallback(
    async (identity: string) => {
      setDemandes((d) => d.filter((x) => x.identity !== identity));
      await envoyerA(identity, "participation_refusee");
    },
    [envoyerA],
  );

  const retirer = useCallback((identity: string) => appelerServeur("retirer", identity), [appelerServeur]);

  /** Diffuseur : met un invité au premier plan ; null = le diffuseur revient devant. */
  const mettreDevant = useCallback(
    (identity: string | null) => {
      if (!room || room.localParticipant.identity !== hostId) return;
      vedetteRef.current = identity;
      setVedetteId(identity);
      room.localParticipant.publishData(versOctets(JSON.stringify({ type: "vedette", id: identity })), { reliable: true }).catch(() => {});
    },
    [room, hostId],
  );

  // Diffuseur : l'invité au premier plan est parti → le diffuseur revient devant.
  useEffect(() => {
    if (!vedetteId || room?.localParticipant.identity !== hostId) return;
    if (invites.some((p) => p.identity === vedetteId)) return;
    const t = setTimeout(() => mettreDevant(null), 0);
    return () => clearTimeout(t);
  }, [vedetteId, invites, room, hostId, mettreDevant]);

  /** Participant au premier plan (null = le diffuseur). */
  const vedette = vedetteId ? (invites.find((p) => p.identity === vedetteId) ?? null) : null;

  return { invites, version, demandes, statut, micActif, erreur, demander, annulerDemande, quitter, basculerMicro, accepter, refuser, retirer, vedette, mettreDevant };
}
