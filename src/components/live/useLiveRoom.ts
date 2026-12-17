import { RoomEvent, type RemoteParticipant, type Room } from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { depuisOctets, versOctets } from "@/lib/lives";

export interface MessageLive {
  id: string;
  nom: string;
  texte: string;
  estDiffuseur: boolean;
  aimeParDiffuseur?: boolean;
}

const MAX_MESSAGES = 60;
export const MAX_TEXTE = 200;
const DELAI_LIKE_MS = 150;
const DIFFUSION_TOTAL_MS = 1000;

const publier = (room: Room, data: object) =>
  room.localParticipant.publishData(versOctets(JSON.stringify(data)), { reliable: true }).catch(() => {});

/**
 * Chat, likes et spectateurs d'une salle LiveKit — même protocole que
 * web/components/live/useLiveRoom.ts (messages de données : chat, like,
 * likes_total, pause, like_message), pour échanger avec les spectateurs web.
 */
export function useLiveRoom(room: Room | null, hostId: string | null) {
  const [messages, setMessages] = useState<MessageLive[]>([]);
  const [spectateurs, setSpectateurs] = useState(0);
  const [likes, setLikes] = useState(0);
  const [enPause, setEnPause] = useState(false);
  const likesRef = useRef(0);
  const dernierLikeRef = useRef(0);

  useEffect(() => {
    if (!room) return;
    const suisDiffuseur = room.localParticipant.identity === hostId;
    const diffuserTotal = () => {
      if (suisDiffuseur) publier(room, { type: "likes_total", total: likesRef.current });
    };
    const compter = () => {
      const distants = [...room.remoteParticipants.values()].filter((p) => p.identity !== hostId).length;
      setSpectateurs(distants + (suisDiffuseur ? 0 : 1));
    };
    const arrivee = () => {
      compter();
      diffuserTotal();
    };
    const recu = (payload: Uint8Array, participant?: RemoteParticipant) => {
      try {
        const data = JSON.parse(depuisOctets(payload));
        if (data?.type === "like") {
          likesRef.current += 1;
          setLikes(likesRef.current);
          return;
        }
        if (data?.type === "likes_total") {
          if (participant?.identity !== hostId) return;
          const total = Number(data.total);
          if (Number.isFinite(total) && total > likesRef.current) {
            likesRef.current = total;
            setLikes(total);
          }
          return;
        }
        if (data?.type === "pause") {
          if (participant?.identity === hostId) setEnPause(Boolean(data.enPause));
          return;
        }
        if (data?.type === "like_message") {
          if (participant?.identity !== hostId || typeof data.id !== "string") return;
          setMessages((m) => m.map((x) => (x.id === data.id ? { ...x, aimeParDiffuseur: Boolean(data.aime) } : x)));
          return;
        }
        if (data?.type !== "chat" || typeof data.texte !== "string") return;
        const texte = data.texte.slice(0, MAX_TEXTE).trim();
        if (!texte) return;
        setMessages((m) =>
          [
            ...m,
            {
              id: `${participant?.identity ?? "?"}:${typeof data.id === "string" ? data.id.slice(0, 40) : `${Date.now()}`}`,
              nom: participant?.name || "Voyageur",
              texte,
              estDiffuseur: participant?.identity === hostId,
            },
          ].slice(-MAX_MESSAGES),
        );
      } catch {
        /* message illisible ignoré */
      }
    };
    compter();
    room.on(RoomEvent.ParticipantConnected, arrivee);
    room.on(RoomEvent.ParticipantDisconnected, compter);
    room.on(RoomEvent.Connected, compter);
    room.on(RoomEvent.DataReceived, recu);
    let dernier = -1;
    const minuteur = suisDiffuseur
      ? setInterval(() => {
          if (likesRef.current !== dernier) {
            dernier = likesRef.current;
            diffuserTotal();
          }
        }, DIFFUSION_TOTAL_MS)
      : undefined;
    return () => {
      room.off(RoomEvent.ParticipantConnected, arrivee);
      room.off(RoomEvent.ParticipantDisconnected, compter);
      room.off(RoomEvent.Connected, compter);
      room.off(RoomEvent.DataReceived, recu);
      if (minuteur) clearInterval(minuteur);
    };
  }, [room, hostId]);

  const envoyer = useCallback(
    async (brut: string) => {
      const texte = brut.slice(0, MAX_TEXTE).trim();
      if (!room || !texte) return;
      const idMessage = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      const id = `${room.localParticipant.identity}:${idMessage}`;
      setMessages((m) =>
        [...m, { id, nom: room.localParticipant.name || "Moi", texte, estDiffuseur: room.localParticipant.identity === hostId }].slice(-MAX_MESSAGES),
      );
      try {
        await room.localParticipant.publishData(versOctets(JSON.stringify({ type: "chat", texte, id: idMessage })), { reliable: true });
      } catch (e) {
        setMessages((m) => m.filter((x) => x.id !== id));
        throw e;
      }
    },
    [room, hostId],
  );

  const aimer = useCallback(() => {
    if (!room || room.localParticipant.identity === hostId) return;
    const maintenant = Date.now();
    if (maintenant - dernierLikeRef.current < DELAI_LIKE_MS) return;
    dernierLikeRef.current = maintenant;
    likesRef.current += 1;
    setLikes(likesRef.current);
    publier(room, { type: "like" });
  }, [room, hostId]);

  const signalerPause = useCallback(
    (pause: boolean) => {
      setEnPause(pause);
      if (room && room.localParticipant.identity === hostId) publier(room, { type: "pause", enPause: pause });
    },
    [room, hostId],
  );

  return { messages, spectateurs, likes, enPause, envoyer, aimer, signalerPause };
}
