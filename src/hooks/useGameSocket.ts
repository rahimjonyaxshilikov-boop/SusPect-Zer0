import Peer, { type DataConnection } from 'peerjs';
import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { GameRoomManager, type SocketLike } from '../shared/gameRoomManager';
import type { ClientMessage, RoomPublicState, ServerMessage } from '../shared/types';

export interface RemoteMotion {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  updatedAt: number;
}

export type TransportMode = 'connecting' | 'ws' | 'p2p';

interface BroadcastPacket {
  kind: 'PING' | 'PONG' | 'MSG' | 'PACKET' | 'LEAVE';
  clientId?: string;
  targetId?: string;
  raw?: string;
}

function isKnownStaticHost(hostname: string): boolean {
  return /\.(vercel\.app|netlify\.app|github\.io|pages\.dev|surge\.sh)$/i.test(hostname);
}

export function useGameSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [transportMode, setTransportMode] = useState<TransportMode>('connecting');
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomPublicState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const remoteMotionRef = useRef<Map<string, RemoteMotion>>(new Map());
  const pendingMessagesRef = useRef<ClientMessage[]>([]);
  const transportModeRef = useRef<TransportMode>('connecting');
  const hasOpenedWsRef = useRef(false);

  // Serverless P2P / Local Engine refs (used automatically on Vercel / static hosts)
  const hostManagerRef = useRef<GameRoomManager | null>(null);
  const hostSocketRef = useRef<SocketLike | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const clientChannelIdRef = useRef<string>(`tab_${Math.random().toString(36).slice(2, 10)}`);
  const p2pSenderRef = useRef<((raw: string) => void) | null>(null);
  const joinTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeHostCodeRef = useRef<string | null>(null);

  const cleanupP2P = useCallback(() => {
    if (joinTimeoutRef.current) {
      clearTimeout(joinTimeoutRef.current);
      joinTimeoutRef.current = null;
    }
    if (channelRef.current) {
      try {
        channelRef.current.close();
      } catch {
        // Ignore close error
      }
      channelRef.current = null;
    }
    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // Ignore destroy error
      }
      peerRef.current = null;
    }
    if (hostManagerRef.current) {
      hostManagerRef.current.destroy();
      hostManagerRef.current = null;
    }
    hostSocketRef.current = null;
    p2pSenderRef.current = null;
    activeHostCodeRef.current = null;
  }, []);

  const handleServerPacket = useCallback((raw: string, onRoomHosted?: (roomCode: string) => void) => {
    try {
      const msg = JSON.parse(raw) as ServerMessage;
      if (msg.type === 'WELCOME') {
        setPlayerId(msg.playerId);
        setRoomState(msg.state);
        setErrorMsg(null);
        if (onRoomHosted) {
          onRoomHosted(msg.state.roomCode);
        }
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
  }, []);

  const startHostRelay = useCallback(
    (roomCode: string, manager: GameRoomManager) => {
      if (activeHostCodeRef.current === roomCode) return;
      activeHostCodeRef.current = roomCode;

      // 1. Same-browser multi-tab BroadcastChannel relay
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const bc = new BroadcastChannel(`sz-room-${roomCode}`);
          channelRef.current = bc;
          const tabSockets = new Map<string, SocketLike>();
          bc.onmessage = (ev: MessageEvent<BroadcastPacket>) => {
            const data = ev.data;
            if (!data) return;
            if (data.kind === 'PING' && data.clientId) {
              bc.postMessage({ kind: 'PONG', clientId: data.clientId } satisfies BroadcastPacket);
            } else if (data.kind === 'MSG' && data.clientId && data.raw) {
              let sock = tabSockets.get(data.clientId);
              if (!sock) {
                const cid = data.clientId;
                sock = {
                  readyState: 1,
                  send: (outRaw: string) => {
                    bc.postMessage({
                      kind: 'PACKET',
                      targetId: cid,
                      raw: outRaw,
                    } satisfies BroadcastPacket);
                  },
                };
                tabSockets.set(cid, sock);
              }
              manager.handleMessage(sock, data.raw);
            } else if (data.kind === 'LEAVE' && data.clientId) {
              const sock = tabSockets.get(data.clientId);
              if (sock) {
                manager.handleDisconnect(sock);
                tabSockets.delete(data.clientId);
              }
            }
          };
        } catch {
          // Ignore BroadcastChannel unavailability
        }
      }

      // 2. Cross-device WebRTC PeerJS relay (non-blocking)
      try {
        const peer = new Peer(`sz-room-${roomCode}`);
        peerRef.current = peer;
        peer.on('connection', (conn: DataConnection) => {
          let isOpen = conn.open;
          const peerSock: SocketLike = {
            get readyState() {
              return isOpen ? 1 : 0;
            },
            send: (outRaw: string) => {
              if (conn.open) {
                conn.send(outRaw);
              }
            },
          };
          conn.on('open', () => {
            isOpen = true;
          });
          conn.on('data', (payload) => {
            isOpen = true;
            const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
            manager.handleMessage(peerSock, text);
          });
          conn.on('close', () => {
            isOpen = false;
            manager.handleDisconnect(peerSock);
          });
          conn.on('error', () => {
            isOpen = false;
            manager.handleDisconnect(peerSock);
          });
        });
        peer.on('error', () => {
          // WebRTC signaling offline/blocked — solo bot play & BroadcastChannel still operate seamlessly
        });
      } catch {
        // Ignore PeerJS init failures
      }
    },
    []
  );

  const joinP2PRoom = useCallback(
    (msg: Extract<ClientMessage, { type: 'JOIN_ROOM' }>) => {
      cleanupP2P();
      setErrorMsg(null);
      const code = msg.roomCode.trim().toUpperCase();
      if (!code) {
        setErrorMsg('Enter a valid room code.');
        return;
      }

      let settled = false;
      const clientId = clientChannelIdRef.current;

      const clearJoinTimer = () => {
        if (joinTimeoutRef.current) {
          clearTimeout(joinTimeoutRef.current);
          joinTimeoutRef.current = null;
        }
      };

      joinTimeoutRef.current = setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanupP2P();
          setErrorMsg(`Room "${code}" not found or host is offline.`);
        }
      }, 7500);

      // Try same-browser BroadcastChannel first
      let bc: BroadcastChannel | null = null;
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          bc = new BroadcastChannel(`sz-room-${code}`);
          channelRef.current = bc;
          bc.onmessage = (ev: MessageEvent<BroadcastPacket>) => {
            const data = ev.data;
            if (!data) return;
            if (data.kind === 'PONG' && data.clientId === clientId && !settled) {
              settled = true;
              clearJoinTimer();
              if (peerRef.current) {
                try {
                  peerRef.current.destroy();
                } catch {
                  // Ignore
                }
                peerRef.current = null;
              }
              p2pSenderRef.current = (raw: string) => {
                bc?.postMessage({ kind: 'MSG', clientId, raw } satisfies BroadcastPacket);
              };
              p2pSenderRef.current(JSON.stringify(msg));
            } else if (data.kind === 'PACKET' && data.targetId === clientId && data.raw) {
              handleServerPacket(data.raw);
            }
          };
          bc.postMessage({ kind: 'PING', clientId } satisfies BroadcastPacket);
        } catch {
          bc = null;
        }
      }

      // Simultaneously dial host over WebRTC PeerJS
      try {
        const peer = new Peer();
        peerRef.current = peer;
        peer.on('open', () => {
          if (settled) return;
          const conn = peer.connect(`sz-room-${code}`, { reliable: true });
          conn.on('open', () => {
            if (settled) {
              conn.close();
              return;
            }
            settled = true;
            clearJoinTimer();
            if (bc) {
              try {
                bc.close();
              } catch {
                // Ignore
              }
              channelRef.current = null;
            }
            p2pSenderRef.current = (raw: string) => {
              if (conn.open) conn.send(raw);
            };
            conn.send(JSON.stringify(msg));
          });
          conn.on('data', (payload) => {
            const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
            handleServerPacket(text);
          });
          conn.on('close', () => {
            setErrorMsg('Disconnected from room host.');
          });
        });
        peer.on('error', () => {
          // Wait for BroadcastChannel or timeout
        });
      } catch {
        // Fallback relies on BroadcastChannel or timeout
      }
    },
    [cleanupP2P, handleServerPacket]
  );

  const sendP2PMessage = useCallback(
    (msg: ClientMessage) => {
      const raw = JSON.stringify(msg);
      if (msg.type === 'CREATE_ROOM') {
        cleanupP2P();
        const manager = new GameRoomManager();
        hostManagerRef.current = manager;
        const hostSock: SocketLike = {
          readyState: 1,
          send: (outRaw: string) => {
            handleServerPacket(outRaw, (roomCode) => {
              startHostRelay(roomCode, manager);
            });
          },
        };
        hostSocketRef.current = hostSock;
        p2pSenderRef.current = (inRaw: string) => {
          manager.handleMessage(hostSock, inRaw);
        };
        manager.handleMessage(hostSock, raw);
        return;
      }

      if (msg.type === 'JOIN_ROOM') {
        joinP2PRoom(msg);
        return;
      }

      if (p2pSenderRef.current) {
        p2pSenderRef.current(raw);
      }
    },
    [cleanupP2P, handleServerPacket, joinP2PRoom, startHostRelay]
  );

  const activateP2PMode = useCallback(() => {
    if (transportModeRef.current === 'p2p') return;
    transportModeRef.current = 'p2p';
    setTransportMode('p2p');
    setConnected(true);
    setErrorMsg(null);
    while (pendingMessagesRef.current.length > 0) {
      const next = pendingMessagesRef.current.shift();
      if (next) sendP2PMessage(next);
    }
  }, [sendP2PMessage]);

  const connect = useCallback(() => {
    if (transportModeRef.current === 'p2p') return;
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const customWsUrl = import.meta.env.VITE_WS_URL?.trim();
    if (params.get('p2p') === '1' || (!customWsUrl && isKnownStaticHost(window.location.hostname))) {
      activateP2PMode();
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = customWsUrl || `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    const probeTimeout = setTimeout(() => {
      if (!hasOpenedWsRef.current && transportModeRef.current !== 'p2p') {
        ws.onopen = null;
        ws.onclose = null;
        ws.onerror = null;
        try {
          ws.close();
        } catch {
          // Ignore
        }
        wsRef.current = null;
        activateP2PMode();
      }
    }, 950);

    ws.onopen = () => {
      clearTimeout(probeTimeout);
      hasOpenedWsRef.current = true;
      transportModeRef.current = 'ws';
      setTransportMode('ws');
      setConnected(true);
      setErrorMsg(null);
      while (pendingMessagesRef.current.length > 0) {
        const msg = pendingMessagesRef.current.shift();
        if (msg) ws.send(JSON.stringify(msg));
      }
    };

    ws.onmessage = (ev) => {
      handleServerPacket(ev.data);
    };

    ws.onerror = () => {
      if (!hasOpenedWsRef.current) {
        clearTimeout(probeTimeout);
        ws.onopen = null;
        ws.onclose = null;
        ws.onerror = null;
        try {
          ws.close();
        } catch {
          // Ignore
        }
        wsRef.current = null;
        activateP2PMode();
      }
    };

    ws.onclose = () => {
      clearTimeout(probeTimeout);
      if (!hasOpenedWsRef.current) {
        wsRef.current = null;
        activateP2PMode();
      } else {
        setConnected(false);
      }
    };
  }, [activateP2PMode, handleServerPacket]);

  useEffect(() => {
    connect();
    return () => {
      if (wsRef.current) {
        wsRef.current.onopen = null;
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.close();
      }
      cleanupP2P();
    };
  }, [connect, cleanupP2P]);

  const send = useCallback(
    (msg: ClientMessage) => {
      if (transportModeRef.current === 'p2p') {
        sendP2PMessage(msg);
        return;
      }
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
      } else {
        pendingMessagesRef.current.push(msg);
        connect();
      }
    },
    [connect, sendP2PMessage]
  );

  const clearError = useCallback(() => setErrorMsg(null), []);

  return {
    connected,
    transportMode,
    playerId,
    roomState,
    errorMsg,
    clearError,
    send,
    remoteMotionRef,
  };
}
