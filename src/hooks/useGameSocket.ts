import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import type { ClientMessage, RoomPublicState, ServerMessage } from '../shared/types';

export interface RemoteMotion {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  updatedAt: number;
}

export function useGameSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomPublicState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const remoteMotionRef = useRef<Map<string, RemoteMotion>>(new Map());
  const pendingMessagesRef = useRef<ClientMessage[]>([]);

  const connect = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setErrorMsg(null);
      while (pendingMessagesRef.current.length > 0) {
        const msg = pendingMessagesRef.current.shift();
        if (msg) ws.send(JSON.stringify(msg));
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as ServerMessage;
        if (msg.type === 'WELCOME') {
          setPlayerId(msg.playerId);
          setRoomState(msg.state);
          setErrorMsg(null);
        } else if (msg.type === 'STATE_SYNC') {
          setRoomState(msg.state);
        } else if (msg.type === 'PLAYER_MOVED') {
          remoteMotionRef.current.set(msg.playerId, {
            x: msg.x,
            y: msg.y,
            vx: msg.vx,
            vy: msg.vy,
            facing: msg.facing,
            updatedAt: performance.now(),
          });
        } else if (msg.type === 'CHAT_MESSAGE') {
          setRoomState((prev) => {
            if (!prev) return prev;
            if (prev.chat.some((c) => c.id === msg.message.id)) return prev;
            return { ...prev, chat: [...prev.chat, msg.message] };
          });
        } else if (msg.type === 'SOUND_EVENT') {
          if (msg.event === 'KILL') soundEngine.playKill();
          else if (msg.event === 'ALARM') soundEngine.playMeetingAlarm();
          else if (msg.event === 'VENT') soundEngine.playVent();
          else if (msg.event === 'SABOTAGE') soundEngine.playSabotage();
          else if (msg.event === 'TASK') soundEngine.playTaskComplete();
          else if (msg.event === 'TELEPORT') soundEngine.playTeleport();
        } else if (msg.type === 'ERROR') {
          setErrorMsg(msg.message);
        }
      } catch {
        // Ignore malformed packet
      }
    };

    ws.onclose = () => {
      setConnected(false);
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      wsRef.current?.close();
    };
  }, [connect]);

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      pendingMessagesRef.current.push(msg);
      connect();
    }
  }, [connect]);

  const clearError = useCallback(() => setErrorMsg(null), []);

  return {
    connected,
    playerId,
    roomState,
    errorMsg,
    clearError,
    send,
    remoteMotionRef,
  };
}
