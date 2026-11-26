import { useEffect, useMemo, useRef } from 'react';
import { EjectionOverlay } from './components/EjectionOverlay';
import { GameOverModal } from './components/GameOverModal';
import { GamePlayView } from './components/GamePlayView';
import { LobbyScreen } from './components/LobbyScreen';
import { MeetingModal } from './components/MeetingModal';
import { PortraitLockOverlay } from './components/PortraitLockOverlay';
import { RoleRevealOverlay } from './components/RoleRevealOverlay';
import { TitleScreen } from './components/TitleScreen';
import { useGameSocket } from './hooks/useGameSocket';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready?: () => void;
        expand?: () => void;
        initDataUnsafe?: {
          start_param?: string;
        };
      };
    };
  }
}

export default function App() {
  const { connected, transportMode, playerId, roomState, errorMsg, clearError, send, remoteMotionRef } =
    useGameSocket();
  const autostartTriggered = useRef(false);

  const urlParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const tgParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param || '';
    const roomParam = (params.get('room') || tgParam).toUpperCase().slice(0, 6);
    const autostart = params.get('autostart') === '1';
    return { roomParam, autostart };
  }, []);

  // Initialize Telegram Mini App viewport if running inside Telegram
  useEffect(() => {
    try {
      window.Telegram?.WebApp?.ready?.();
      window.Telegram?.WebApp?.expand?.();
    } catch {
      // Safe fallback in standard browsers
    }
  }, []);

  // Support ?autostart=1 for instant solo bot match
  useEffect(() => {
    if (urlParams.autostart && connected && !roomState && !autostartTriggered.current) {
      autostartTriggered.current = true;
      send({
        type: 'CREATE_ROOM',
        name: 'Commander',
        colorId: 'cyan',
        hatId: 'visor_cap',
        skinId: 'tactical',
        autostart: true,
      });
    }
  }, [urlParams.autostart, connected, roomState, send]);

  const localPlayer = useMemo(() => {
    if (!roomState || !playerId) return null;
    return roomState.players.find((p) => p.id === playerId) || null;
  }, [roomState, playerId]);

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    if (!roomState || !localPlayer) {
      document.body.dataset.state = 'title';
    } else if (roomState.phase === 'LOBBY') {
      document.body.dataset.state = 'lobby';
    } else if (roomState.phase === 'GAME_OVER') {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [roomState, localPlayer]);

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#070b12]">
      <PortraitLockOverlay />

      {!roomState || !localPlayer ? (
        <TitleScreen
          initialRoomCode={urlParams.roomParam}
          connected={connected}
          transportMode={transportMode}
          errorMsg={errorMsg}
          onClearError={clearError}
          onCreateRoom={(name, colorId) =>
            send({
              type: 'CREATE_ROOM',
              name,
              colorId,
              hatId: 'none',
              skinId: 'standard',
            })
          }
          onJoinRoom={(roomCode, name, colorId) =>
            send({
              type: 'JOIN_ROOM',
              roomCode,
              name,
              colorId,
              hatId: 'none',
              skinId: 'standard',
            })
          }
          onQuickDemo={(name, colorId) =>
            send({
              type: 'CREATE_ROOM',
              name,
              colorId,
              hatId: 'visor_cap',
              skinId: 'tactical',
              autostart: true,
            })
          }
        />
      ) : roomState.phase === 'LOBBY' ? (
        <LobbyScreen
          state={roomState}
          localPlayer={localPlayer}
          errorMsg={errorMsg}
          onSend={send}
        />
      ) : (
        <>
          <GamePlayView
            state={roomState}
            localPlayer={localPlayer}
            remoteMotionRef={remoteMotionRef}
            onSend={send}
            onLeaveToTitle={() => {
              window.location.href = window.location.pathname;
            }}
          />

          {roomState.phase === 'ROLE_REVEAL' && (
            <RoleRevealOverlay localPlayer={localPlayer} allPlayers={roomState.players} />
          )}

          {roomState.phase === 'MEETING' && (
            <MeetingModal state={roomState} localPlayer={localPlayer} onSend={send} />
          )}

          {roomState.phase === 'EJECTION' && roomState.ejection && (
            <EjectionOverlay ejection={roomState.ejection} />
          )}

          {roomState.phase === 'GAME_OVER' && (
            <GameOverModal
              state={roomState}
              localPlayer={localPlayer}
              onPlayAgain={() => send({ type: 'RETURN_TO_LOBBY' })}
            />
          )}
        </>
      )}
    </main>
  );
}
