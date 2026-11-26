import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Map as MapIcon,
  Pause,
  Skull,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { GameCanvasRenderer } from '../engine/renderer';
import type { RemoteMotion } from '../hooks/useGameSocket';
import { getMap } from '../shared/maps';
import {
  applyMovementPhysics,
  applySoftPlayerSeparation,
  BASE_SPEED,
  canPlayerKill,
  distSq,
  findNearestReportableBody,
  getAllSolidRects,
  getFloorStyleAt,
  getRoomNameAt,
  INTERACT_RANGE,
  PLAYER_RADIUS,
  resolveCircleRectCollision,
} from '../shared/rules';
import type { ClientMessage, PlayerState, PlayerTask, RoomPublicState } from '../shared/types';
import { AdminRadarModal } from './AdminRadarModal';
import { MinimapModal } from './MinimapModal';
import { SabotageModal } from './SabotageModal';
import { TaskModal } from './tasks/TaskModal';
import { VirtualJoystick } from './VirtualJoystick';
import { VitalsModal } from './VitalsModal';

interface GamePlayViewProps {
  state: RoomPublicState;
  localPlayer: PlayerState;
  remoteMotionRef: React.MutableRefObject<Map<string, RemoteMotion>>;
  onSend: (msg: ClientMessage) => void;
  onLeaveToTitle: () => void;
}

export function GamePlayView({
  state,
  localPlayer,
  remoteMotionRef,
  onSend,
  onLeaveToTitle,
}: GamePlayViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<GameCanvasRenderer | null>(null);

  // Latest state refs so 60Hz RAF loop never tears down on state updates
  const stateRef = useRef(state);
  stateRef.current = state;
  const localPlayerRef = useRef(localPlayer);
  localPlayerRef.current = localPlayer;
  const onSendRef = useRef(onSend);
  onSendRef.current = onSend;

  // Local smooth predicted position & velocity
  const localPosRef = useRef({
    x: localPlayer.x,
    y: localPlayer.y,
    facing: localPlayer.facing,
    distWalked: 0,
  });
  const localVelRef = useRef({ vx: 0, vy: 0 });
  const prevPhaseRef = useRef(state.phase);
  const prevVentRef = useRef(localPlayer.inVentId);

  // Sync local position when teleported / meeting starts / ejected / vented
  useEffect(() => {
    const dx = localPlayer.x - localPosRef.current.x;
    const dy = localPlayer.y - localPosRef.current.y;
    const phaseChanged = prevPhaseRef.current !== state.phase;
    const ventChanged = prevVentRef.current !== localPlayer.inVentId;
    prevPhaseRef.current = state.phase;
    prevVentRef.current = localPlayer.inVentId;

    if (phaseChanged || ventChanged || localPlayer.inVentId !== null || dx * dx + dy * dy > 320 * 320) {
      localPosRef.current.x = localPlayer.x;
      localPosRef.current.y = localPlayer.y;
      localVelRef.current = { vx: 0, vy: 0 };
    }
  }, [localPlayer.x, localPlayer.y, localPlayer.inVentId, state.phase]);

  const interpPosRef = useRef<
    Map<string, { x: number; y: number; facing: number; distWalked: number }>
  >(new Map());

  const keysPressedRef = useRef<Set<string>>(new Set());
  const joystickVecRef = useRef({ dx: 0, dy: 0 });
  const lastNetMoveRef = useRef(0);

  // UI Modal states
  const [activeTask, setActiveTask] = useState<PlayerTask | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showSabotage, setShowSabotage] = useState(false);
  const [showVitals, setShowVitals] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(soundEngine.isMuted());
  const [camIndex, setCamIndex] = useState<number | null>(null);
  const [roomName, setRoomName] = useState('Station');

  // Context prompt state updated at ~10Hz from simulation
  const [contextState, setContextState] = useState<{
    nearTask: PlayerTask | null;
    nearSabotageNodeId: string | null;
    nearSabotageLabel: string | null;
    nearBodyId: string | null;
    nearMeetingButton: boolean;
    nearSecurity: boolean;
    nearAdminTable: boolean;
    nearVentId: string | null;
    nearTeleporterId: string | null;
    killTargetId: string | null;
  }>({
    nearTask: null,
    nearSabotageNodeId: null,
    nearSabotageLabel: null,
    nearBodyId: null,
    nearMeetingButton: false,
    nearSecurity: false,
    nearAdminTable: false,
    nearVentId: null,
    nearTeleporterId: null,
    killTargetId: null,
  });

  const contextStateRef = useRef(contextState);
  contextStateRef.current = contextState;
  const camIndexRef = useRef<number | null>(null);
  camIndexRef.current = camIndex;

  // Close overlays when meeting or gameover starts
  useEffect(() => {
    if (state.phase !== 'PLAYING') {
      setActiveTask(null);
      setShowMap(false);
      setShowAdmin(false);
      setShowSabotage(false);
      setShowVitals(false);
      setCamIndex(null);
      setPaused(false);
      keysPressedRef.current.clear();
    }
  }, [state.phase]);

  // Trigger primary Use action
  const handleUseAction = useCallback(() => {
    const lp = localPlayerRef.current;
    const st = stateRef.current;
    const ctxSt = contextStateRef.current;
    if (st.phase !== 'PLAYING') return;

    if (camIndexRef.current !== null) {
      setCamIndex(null);
      return;
    }

    if (lp.inVentId) {
      soundEngine.playVent();
      onSendRef.current({ type: 'EXIT_VENT' });
      return;
    }

    if (ctxSt.nearSabotageNodeId) {
      soundEngine.playClick();
      onSendRef.current({ type: 'FIX_SABOTAGE', nodeId: ctxSt.nearSabotageNodeId });
      return;
    }

    if (ctxSt.nearTask && !ctxSt.nearTask.completed) {
      soundEngine.playClick();
      setActiveTask(ctxSt.nearTask);
      return;
    }

    if (ctxSt.nearTeleporterId) {
      soundEngine.playTeleport();
      onSendRef.current({ type: 'USE_TELEPORTER', teleporterId: ctxSt.nearTeleporterId });
      return;
    }

    if (ctxSt.nearSecurity && lp.alive) {
      soundEngine.playClick();
      setCamIndex(0);
      return;
    }

    if (ctxSt.nearAdminTable && lp.alive) {
      soundEngine.playClick();
      setShowAdmin(true);
      return;
    }

    if (ctxSt.nearMeetingButton && lp.alive && !lp.emergencyUsed && !st.sabotage.active) {
      soundEngine.playClick();
      onSendRef.current({ type: 'CALL_MEETING' });
    }
  }, []);

  const handleReportAction = useCallback(() => {
    const bodyId = contextStateRef.current.nearBodyId;
    if (!bodyId) return;
    soundEngine.playClick();
    onSendRef.current({ type: 'REPORT_BODY', bodyId });
  }, []);

  const handleKillAction = useCallback(() => {
    const lp = localPlayerRef.current;
    const targetId = contextStateRef.current.killTargetId;
    if (!targetId) return;
    if (lp.role === 'IMPOSTOR') {
      onSendRef.current({ type: 'KILL', targetId });
    } else if (lp.role === 'SHERIFF') {
      onSendRef.current({ type: 'SHERIFF_SHOOT', targetId });
    }
  }, []);

  const handleVentAction = useCallback(() => {
    const lp = localPlayerRef.current;
    if (!lp.alive) return;
    if (lp.role !== 'IMPOSTOR' && lp.role !== 'ENGINEER') return;
    if (lp.inVentId) {
      soundEngine.playVent();
      onSendRef.current({ type: 'EXIT_VENT' });
    } else if (contextStateRef.current.nearVentId) {
      soundEngine.playVent();
      onSendRef.current({ type: 'ENTER_VENT', ventId: contextStateRef.current.nearVentId });
    }
  }, []);

  // Keyboard Listeners + Blur Reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      keysPressedRef.current.add(k);

      if (k === 'escape' || k === 'p') {
        if (activeTask) setActiveTask(null);
        else if (showMap) setShowMap(false);
        else if (showAdmin) setShowAdmin(false);
        else if (showSabotage) setShowSabotage(false);
        else if (showVitals) setShowVitals(false);
        else if (camIndexRef.current !== null) setCamIndex(null);
        else setPaused((prev) => !prev);
      } else if (k === 'm') {
        const nextMuted = !soundEngine.isMuted();
        soundEngine.setMuted(nextMuted);
        setMuted(nextMuted);
      } else if (k === 'e' || k === ' ') {
        if (k === ' ') e.preventDefault();
        handleUseAction();
      } else if (k === 'r') {
        handleReportAction();
      } else if (k === 'q') {
        handleKillAction();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.key.toLowerCase());
    };

    const clearHeld = () => {
      keysPressedRef.current.clear();
      joystickVecRef.current = { dx: 0, dy: 0 };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', clearHeld);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', clearHeld);
    };
  }, [
    activeTask,
    showMap,
    showAdmin,
    showSabotage,
    showVitals,
    handleUseAction,
    handleReportAction,
    handleKillAction,
  ]);

  // Decoupled 60 FPS Canvas2D Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!rendererRef.current) {
      rendererRef.current = new GameCanvasRenderer();
    }
    const renderer = rendererRef.current;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let lastTime = performance.now();
    let contextTick = 0;
    let prevBodiesCount = stateRef.current.bodies.length;
    let prevSabotage = stateRef.current.sabotage.active;
    let prevLockedDoors = new Set<string>();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const st = stateRef.current;
      const lp = localPlayerRef.current;
      const map = getMap(st.settings.mapId);
      const nowEpoch = Date.now();

      // Detect newly fallen body or fresh sabotage for particles & trauma shake
      if (st.bodies.length > prevBodiesCount) {
        const newest = st.bodies[st.bodies.length - 1];
        if (newest) {
          renderer.spawnBurst(newest.x, newest.y, '#ef4444', 20);
          renderer.triggerShake(0.65);
        }
      }
      prevBodiesCount = st.bodies.length;

      if (st.sabotage.active && st.sabotage.active !== prevSabotage) {
        renderer.triggerShake(0.45);
      }
      prevSabotage = st.sabotage.active;

      // Detect newly locked doors for spark bursts
      const curLockedDoors = new Set<string>();
      for (const door of map.doors) {
        if ((st.doors[door.id] ?? 0) > nowEpoch) {
          curLockedDoors.add(door.id);
          if (!prevLockedDoors.has(door.id)) {
            renderer.spawnBurst(
              door.rect.x + door.rect.w * 0.5,
              door.rect.y + door.rect.h * 0.5,
              '#f43f5e',
              12
            );
            renderer.triggerShake(0.3);
          }
        }
      }
      prevLockedDoors = curLockedDoors;

      // Local Surface-Aware Momentum & Collision Physics
      let vx = localVelRef.current.vx;
      let vy = localVelRef.current.vy;
      if (st.phase === 'PLAYING' && lp.inVentId === null && camIndexRef.current === null) {
        const keys = keysPressedRef.current;
        let ix = joystickVecRef.current.dx;
        let iy = joystickVecRef.current.dy;

        if (keys.has('w') || keys.has('arrowup')) iy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) iy += 1;
        if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
        if (keys.has('d') || keys.has('arrowright')) ix += 1;

        const maxSpeed = BASE_SPEED * st.settings.playerSpeed * (lp.alive ? 1 : 1.25);
        const floorStyle = lp.alive
          ? getFloorStyleAt(map, localPosRef.current.x, localPosRef.current.y)
          : 'metal';
        const nextVel = applyMovementPhysics(vx, vy, ix, iy, maxSpeed, floorStyle, dt);
        vx = nextVel.vx;
        vy = nextVel.vy;
        localVelRef.current.vx = vx;
        localVelRef.current.vy = vy;

        if (Math.abs(vx) > 1 || Math.abs(vy) > 1) {
          let nextX = localPosRef.current.x + vx * dt;
          let nextY = localPosRef.current.y + vy * dt;

          if (lp.alive) {
            const separated = applySoftPlayerSeparation(nextX, nextY, lp.id, st.players);
            nextX = separated.x;
            nextY = separated.y;
          }

          const resolved = lp.alive
            ? resolveCircleRectCollision(
                nextX,
                nextY,
                PLAYER_RADIUS,
                getAllSolidRects(map, st.doors, nowEpoch)
              )
            : {
                x: Math.max(80, Math.min(map.width - 80, nextX)),
                y: Math.max(120, Math.min(map.height - 120, nextY)),
              };

          const movedDist = Math.hypot(
            resolved.x - localPosRef.current.x,
            resolved.y - localPosRef.current.y
          );
          localPosRef.current.x = resolved.x;
          localPosRef.current.y = resolved.y;
          localPosRef.current.distWalked += movedDist;
          if (Math.abs(vx) > 6) {
            localPosRef.current.facing = vx >= 0 ? 1 : -1;
          }

          if (movedDist > 0.5 && lp.alive) {
            soundEngine.playFootstep();
            if (Math.random() < 0.25) {
              renderer.spawnParticle(
                resolved.x,
                resolved.y + 16,
                -vx * 0.14,
                -vy * 0.14,
                0.38,
                floorStyle === 'ice' || floorStyle === 'snow' ? 3.2 : 2.4,
                floorStyle === 'ice' || floorStyle === 'snow'
                  ? 'rgba(186, 230, 253, 0.55)'
                  : 'rgba(148, 163, 184, 0.35)'
              );
            }
          }
        }
      } else {
        vx = 0;
        vy = 0;
        localVelRef.current = { vx: 0, vy: 0 };
      }

      // Send throttled position updates at 20 Hz
      if (st.phase === 'PLAYING' && now - lastNetMoveRef.current > 50) {
        const dx = Math.abs(localPosRef.current.x - lp.x);
        const dy = Math.abs(localPosRef.current.y - lp.y);
        if (dx > 0.5 || dy > 0.5 || vx !== 0 || vy !== 0) {
          lastNetMoveRef.current = now;
          onSendRef.current({
            type: 'MOVE',
            x: localPosRef.current.x,
            y: localPosRef.current.y,
            vx,
            vy,
            facing: localPosRef.current.facing,
          });
        }
      }

      // Interpolate Remote Players smoothly
      for (const p of st.players) {
        if (p.id === lp.id) continue;
        const motion = remoteMotionRef.current.get(p.id);
        const targetX = motion ? motion.x : p.x;
        const targetY = motion ? motion.y : p.y;
        const targetFacing = motion ? motion.facing : p.facing;

        const cur = interpPosRef.current.get(p.id) || {
          x: targetX,
          y: targetY,
          facing: targetFacing,
          distWalked: 0,
        };
        const nx = cur.x + (targetX - cur.x) * Math.min(1, dt * 15);
        const ny = cur.y + (targetY - cur.y) * Math.min(1, dt * 15);
        cur.distWalked += Math.hypot(nx - cur.x, ny - cur.y);
        cur.x = nx;
        cur.y = ny;
        cur.facing = targetFacing;
        interpPosRef.current.set(p.id, cur);
      }

      // Compute camera position (normal vs Security Camera view)
      const camObj =
        camIndexRef.current !== null && map.cameras[camIndexRef.current]
          ? map.cameras[camIndexRef.current]
          : null;

      const localRenderPlayer: PlayerState = {
        ...lp,
        x: localPosRef.current.x,
        y: localPosRef.current.y,
        vx,
        vy,
        facing: localPosRef.current.facing,
      };

      // Live world-space interact prompt for immediate visual feedback
      let interactHint: { x: number; y: number; label: string } | null = null;
      if (st.phase === 'PLAYING' && lp.inVentId === null && !camObj) {
        const px = localRenderPlayer.x;
        const py = localRenderPlayer.y;
        const nearSabLive =
          st.sabotage.active && lp.alive
            ? map.sabotageNodes.find(
                (n) =>
                  n.sabotage === st.sabotage.active &&
                  !st.sabotage.fixedNodes.includes(n.id) &&
                  distSq(px, py, n.x, n.y) <= 135 * 135
              )
            : null;
        const nearTaskLive =
          lp.role !== 'IMPOSTOR'
            ? lp.tasks.find(
                (t) => !t.completed && distSq(px, py, t.x, t.y) <= INTERACT_RANGE * INTERACT_RANGE
              )
            : null;
        const nearTpLive = lp.alive
          ? map.teleporters.find((tp) => distSq(px, py, tp.x, tp.y) <= 115 * 115)
          : null;
        if (nearSabLive) interactHint = { x: nearSabLive.x, y: nearSabLive.y, label: `Fix ${nearSabLive.label}` };
        else if (nearTaskLive) interactHint = { x: nearTaskLive.x, y: nearTaskLive.y, label: nearTaskLive.title };
        else if (nearTpLive) interactHint = { x: nearTpLive.x, y: nearTpLive.y, label: nearTpLive.label };
        else if (lp.alive && st.sabotage.active !== 'COMMS' && distSq(px, py, map.securityTerminal.x, map.securityTerminal.y) <= 135 * 135) {
          interactHint = { x: map.securityTerminal.x, y: map.securityTerminal.y, label: 'Security Cams' };
        } else if (lp.alive && distSq(px, py, map.adminTable.x, map.adminTable.y) <= 135 * 135) {
          interactHint = { x: map.adminTable.x, y: map.adminTable.y, label: 'Admin Radar' };
        } else if (lp.alive && !lp.emergencyUsed && !st.sabotage.active && distSq(px, py, map.meetingButton.x, map.meetingButton.y) <= 145 * 145) {
          interactHint = { x: map.meetingButton.x, y: map.meetingButton.y, label: 'Call Meeting' };
        }
      }

      renderer.updateParticles(
        dt,
        map,
        camObj ? camObj.x : localRenderPlayer.x,
        camObj ? camObj.y : localRenderPlayer.y
      );

      renderer.render(
        ctx,
        canvas.width,
        canvas.height,
        map,
        st,
        localRenderPlayer,
        interpPosRef.current,
        camObj,
        nowEpoch,
        dt,
        interactHint
      );

      // Update UI context affordances at ~10Hz (avoids 60Hz React re-renders!)
      if (now - contextTick > 100) {
        contextTick = now;
        const px = localRenderPlayer.x;
        const py = localRenderPlayer.y;
        const r2 = INTERACT_RANGE * INTERACT_RANGE;

        const nearTask =
          lp.role !== 'IMPOSTOR'
            ? lp.tasks.find((t) => !t.completed && distSq(px, py, t.x, t.y) <= r2) || null
            : null;

        const nearSab =
          st.sabotage.active && lp.alive
            ? map.sabotageNodes.find(
                (n) =>
                  n.sabotage === st.sabotage.active &&
                  !st.sabotage.fixedNodes.includes(n.id) &&
                  distSq(px, py, n.x, n.y) <= 135 * 135
              ) || null
            : null;

        const nearBody = findNearestReportableBody(localRenderPlayer, st.bodies);
        const nearMeetingButton =
          lp.alive && distSq(px, py, map.meetingButton.x, map.meetingButton.y) <= 145 * 145;
        const nearSecurity =
          lp.alive &&
          st.sabotage.active !== 'COMMS' &&
          distSq(px, py, map.securityTerminal.x, map.securityTerminal.y) <= 135 * 135;

        const nearAdminTable =
          lp.alive && distSq(px, py, map.adminTable.x, map.adminTable.y) <= 135 * 135;

        const nearVent =
          lp.alive && (lp.role === 'IMPOSTOR' || lp.role === 'ENGINEER')
            ? map.vents.find((v) => distSq(px, py, v.x, v.y) <= 120 * 120) || null
            : null;

        const nearTeleporter = lp.alive
          ? map.teleporters.find((tp) => distSq(px, py, tp.x, tp.y) <= 115 * 115) || null
          : null;

        const killTarget =
          lp.role === 'IMPOSTOR' || lp.role === 'SHERIFF'
            ? st.players.find((other) => canPlayerKill(localRenderPlayer, other)) || null
            : null;

        const nextRoom = getRoomNameAt(map, px, py);
        setRoomName((prev) => (prev === nextRoom ? prev : nextRoom));

        const nextCtx = {
          nearTask,
          nearSabotageNodeId: nearSab?.id || null,
          nearSabotageLabel: nearSab?.label || null,
          nearBodyId: nearBody?.id || null,
          nearMeetingButton,
          nearSecurity,
          nearAdminTable,
          nearVentId: nearVent?.id || null,
          nearTeleporterId: nearTeleporter?.id || null,
          killTargetId: killTarget?.id || null,
        };
        setContextState((prev) => {
          if (
            prev.nearTask?.id === nextCtx.nearTask?.id &&
            prev.nearSabotageNodeId === nextCtx.nearSabotageNodeId &&
            prev.nearBodyId === nextCtx.nearBodyId &&
            prev.nearMeetingButton === nextCtx.nearMeetingButton &&
            prev.nearSecurity === nextCtx.nearSecurity &&
            prev.nearAdminTable === nextCtx.nearAdminTable &&
            prev.nearVentId === nextCtx.nearVentId &&
            prev.nearTeleporterId === nextCtx.nearTeleporterId &&
            prev.killTargetId === nextCtx.killTargetId
          ) {
            return prev;
          }
          return nextCtx;
        });
      }

      const frameMs = performance.now() - now;
      if (frameMs > 12 && !disposed) {
        yieldTimer = window.setTimeout(() => {
          if (!disposed) raf = requestAnimationFrame(loop);
        }, 12);
      } else if (!disposed) {
        raf = requestAnimationFrame(loop);
      }
    };

    let disposed = false;
    let yieldTimer = 0;
    raf = requestAnimationFrame(loop);
    return () => {
      disposed = true;
      clearTimeout(yieldTimer);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [remoteMotionRef]);

  const map = getMap(state.settings.mapId);
  const taskPct =
    state.taskProgress.total > 0
      ? Math.round((state.taskProgress.completed / state.taskProgress.total) * 100)
      : 0;

  // Connected vents when inside a vent
  const currentVent = localPlayer.inVentId
    ? map.vents.find((v) => v.id === localPlayer.inVentId)
    : null;
  const siblingVents = currentVent
    ? map.vents.filter((v) => v.groupId === currentVent.groupId && v.id !== currentVent.id)
    : [];

  const useAvailable = Boolean(
    contextState.nearSabotageNodeId ||
      contextState.nearTask ||
      contextState.nearTeleporterId ||
      contextState.nearSecurity ||
      contextState.nearAdminTable ||
      (contextState.nearMeetingButton && !localPlayer.emergencyUsed && !state.sabotage.active)
  );

  const useLabel = contextState.nearSabotageNodeId
    ? 'Fix'
    : contextState.nearTask
    ? 'Task'
    : contextState.nearTeleporterId
    ? 'Warp'
    : contextState.nearSecurity
    ? 'Cams'
    : contextState.nearAdminTable
    ? 'Admin'
    : contextState.nearMeetingButton
    ? 'Meet'
    : 'Use';

  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const st = stateRef.current;
    const lp = localPlayerRef.current;
    if (!canvas || st.phase !== 'PLAYING' || camIndexRef.current !== null) return;

    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const worldX = clickX - canvas.width * 0.5 + localPosRef.current.x;
    const worldY = clickY - canvas.height * 0.5 + localPosRef.current.y;
    const tapRadiusSq = 110 * 110;

    if (contextStateRef.current.nearBodyId) {
      const body = st.bodies.find((b) => b.id === contextStateRef.current.nearBodyId);
      if (body && distSq(worldX, worldY, body.x, body.y) <= tapRadiusSq) {
        handleReportAction();
        return;
      }
    }

    if (contextStateRef.current.nearVentId) {
      const vent = getMap(st.settings.mapId).vents.find(
        (v) => v.id === contextStateRef.current.nearVentId
      );
      if (vent && distSq(worldX, worldY, vent.x, vent.y) <= tapRadiusSq) {
        handleVentAction();
        return;
      }
    }

    if (lp.inVentId) {
      handleVentAction();
      return;
    }

    handleUseAction();
  }, [handleReportAction, handleUseAction, handleVentAction]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#05080f]">
      {/* Live 60FPS Canvas (supports direct tap-to-interact on nearby stations/buttons) */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        onClick={handleCanvasClick}
        className="block h-full w-full cursor-crosshair"
      />

      {/* HUD Overlay Wrapper (pointer-events: none except controls) */}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5">
        {/* Top Perimeter Row */}
        <div className="flex items-start justify-between gap-4">
          {/* Top-Left: Task Bar & Compact Objectives */}
          <div className="pointer-events-auto w-60 rounded-xl border border-slate-700/80 bg-[#0b1220]/90 p-2.5 shadow-lg">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
              <span>{state.sabotage.active === 'COMMS' ? 'COMMS JAMMED' : 'CREW TASKS'}</span>
              <span className="font-mono-num text-emerald-400">
                {state.sabotage.active === 'COMMS' ? '---' : `${taskPct}%`}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${state.sabotage.active === 'COMMS' ? 0 : taskPct}%` }}
              />
            </div>

            {state.sabotage.active ? (
              <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-rose-950/80 px-2 py-1.5 text-xs font-bold text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span className="truncate">
                  {state.sabotage.active === 'OXYGEN'
                    ? `O2 Critical: ${Math.ceil(state.sabotage.timerRemaining)}s`
                    : state.sabotage.active === 'LIGHTS'
                    ? 'Lights Sabotaged'
                    : 'Comms Jammed'}
                </span>
              </div>
            ) : (
              <div className="mt-2 max-h-24 space-y-1 overflow-y-auto text-[11px]">
                {localPlayer.role === 'IMPOSTOR' ? (
                  <div className="text-rose-300">Eliminate crew & sabotage systems.</div>
                ) : (
                  localPlayer.tasks.slice(0, 4).map((t) => (
                    <div
                      key={t.id}
                      className={`flex items-center gap-1.5 truncate ${
                        t.completed ? 'text-emerald-400 line-through opacity-75' : 'text-slate-200'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {t.roomName}: {t.title}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Top-Center: Security Camera Feed Banner (when active) */}
          {camIndex !== null && (
            <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-sky-400/60 bg-[#0b1220]/95 px-4 py-2 shadow-xl">
              <Camera className="h-4 w-4 text-rose-400" />
              <span className="font-display text-xs font-bold text-white">
                CAM {camIndex + 1}: {map.cameras[camIndex]?.label}
              </span>
              <div className="flex gap-1">
                {map.cameras.map((cam, idx) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => setCamIndex(idx)}
                    className={`rounded px-2 py-1 text-[11px] font-bold ${
                      camIndex === idx
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setCamIndex(null)}
                className="rounded bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500"
              >
                Exit
              </button>
            </div>
          )}

          {/* Top-Right: Role / Location & Utility Buttons */}
          <div className="pointer-events-auto flex items-center gap-2">
            <div className="rounded-xl border border-slate-700/80 bg-[#0b1220]/90 px-3 py-1.5 text-right">
              <div className="text-[11px] font-bold text-slate-400">{roomName}</div>
              <div
                className={`font-display text-xs font-bold ${
                  localPlayer.role === 'IMPOSTOR'
                    ? 'text-rose-400'
                    : localPlayer.role === 'SHERIFF'
                    ? 'text-amber-400'
                    : localPlayer.role === 'SCIENTIST'
                    ? 'text-emerald-400'
                    : 'text-sky-400'
                }`}
              >
                {localPlayer.alive ? localPlayer.role : `${localPlayer.role} (GHOST)`}
              </div>
            </div>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Open Minimap"
              onClick={(e) => {
                e.currentTarget.blur();
                soundEngine.playClick();
                setShowMap((v) => !v);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-[#0b1220]/90 text-slate-200 hover:border-sky-400"
            >
              <MapIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
              onClick={(e) => {
                e.currentTarget.blur();
                const next = !muted;
                soundEngine.setMuted(next);
                setMuted(next);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-[#0b1220]/90 text-slate-200 hover:border-sky-400"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Menu"
              onClick={(e) => {
                e.currentTarget.blur();
                setPaused((v) => !v);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-[#0b1220]/90 text-slate-200 hover:border-sky-400"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Vent Hop Bar when inside a vent */}
        {localPlayer.inVentId && (
          <div className="pointer-events-auto mx-auto flex items-center gap-2 rounded-xl border border-sky-400/50 bg-[#0b1220]/95 px-4 py-2.5 shadow-xl">
            <span className="text-xs font-bold text-sky-300">
              Vent: {currentVent?.label} · Hop to:
            </span>
            {siblingVents.map((sv) => (
              <button
                key={sv.id}
                type="button"
                onClick={() => {
                  soundEngine.playVent();
                  onSend({ type: 'HOP_VENT', ventId: sv.id });
                }}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-500 hover:text-slate-950"
              >
                {sv.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handleVentAction}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
            >
              Exit Vent
            </button>
          </div>
        )}

        {/* Bottom Perimeter Row: Virtual Joystick (Left) + Ergonomic Action Cluster (Right) */}
        <div className="flex items-end justify-between">
          <VirtualJoystick
            onVectorChange={(dx, dy) => {
              joystickVecRef.current = { dx, dy };
            }}
          />

          <div className="pointer-events-auto flex items-end gap-2.5">
            {localPlayer.role === 'SCIENTIST' && localPlayer.alive && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowVitals(true);
                }}
                className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-emerald-400/60 bg-emerald-950/90 text-emerald-200 shadow-lg active:scale-95"
              >
                <Activity className="h-5 w-5" />
                <span className="text-[10px] font-bold">Vitals</span>
              </button>
            )}

            {(localPlayer.role === 'IMPOSTOR' || localPlayer.role === 'ENGINEER') &&
              localPlayer.alive && (
                <button
                  type="button"
                  disabled={!contextState.nearVentId && !localPlayer.inVentId}
                  onClick={handleVentAction}
                  className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-sky-400/60 bg-slate-900/90 text-sky-200 shadow-lg active:scale-95 disabled:opacity-35"
                >
                  <Wrench className="h-5 w-5" />
                  <span className="text-[10px] font-bold">
                    {localPlayer.inVentId ? 'Exit' : 'Vent'}
                  </span>
                </button>
              )}

            {localPlayer.role === 'IMPOSTOR' && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowSabotage(true);
                }}
                className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-amber-400/60 bg-amber-950/90 text-amber-200 shadow-lg active:scale-95"
              >
                <Zap className="h-5 w-5" />
                <span className="text-[10px] font-bold">Sabotage</span>
              </button>
            )}

            {(localPlayer.role === 'IMPOSTOR' || localPlayer.role === 'SHERIFF') &&
              localPlayer.alive && (
                <button
                  type="button"
                  disabled={!contextState.killTargetId}
                  onClick={handleKillAction}
                  className="relative flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-rose-400 bg-rose-900/90 text-white shadow-xl active:scale-95 disabled:opacity-35"
                >
                  <Skull className="h-6 w-6" />
                  <span className="text-[10px] font-bold">
                    {localPlayer.killCooldownRemaining > 0
                      ? `${Math.ceil(localPlayer.killCooldownRemaining)}s`
                      : localPlayer.role === 'SHERIFF'
                      ? 'Shoot'
                      : 'Kill'}
                  </span>
                </button>
              )}

            {localPlayer.alive && (
              <button
                type="button"
                disabled={!contextState.nearBodyId}
                onClick={handleReportAction}
                className="flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-orange-400 bg-orange-950/90 text-orange-100 shadow-xl active:scale-95 disabled:opacity-35"
              >
                <AlertTriangle className="h-6 w-6" />
                <span className="text-[10px] font-bold">Report</span>
              </button>
            )}

            <button
              type="button"
              disabled={!useAvailable}
              onClick={handleUseAction}
              className="flex h-18 w-18 flex-col items-center justify-center rounded-full border-2 border-sky-300 bg-sky-600/95 text-white shadow-xl active:scale-95 disabled:border-slate-700 disabled:bg-slate-900/80 disabled:opacity-40"
            >
              <span className="font-display text-sm font-bold">{useLabel}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Modals */}
      {activeTask && (
        <TaskModal
          task={activeTask}
          onComplete={(taskId) => {
            onSend({ type: 'COMPLETE_TASK', taskId });
            setActiveTask(null);
          }}
          onClose={() => setActiveTask(null)}
        />
      )}

      {showMap && (
        <MinimapModal
          map={map}
          state={state}
          localPlayer={{
            ...localPlayer,
            x: localPosRef.current.x,
            y: localPosRef.current.y,
          }}
          onClose={() => setShowMap(false)}
        />
      )}

      {showAdmin && (
        <AdminRadarModal map={map} state={state} onClose={() => setShowAdmin(false)} />
      )}

      {showSabotage && (
        <SabotageModal state={state} onSend={onSend} onClose={() => setShowSabotage(false)} />
      )}

      {showVitals && <VitalsModal players={state.players} onClose={() => setShowVitals(false)} />}

      {paused && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Game Paused"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0d1422] p-6 text-center shadow-2xl">
            <h3 className="font-display text-2xl font-bold text-white">PAUSED</h3>
            <p className="mt-1 text-xs text-slate-400">
              Room {state.roomCode} · {map.name}
            </p>
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="w-full rounded-xl bg-sky-500 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-sky-400"
              >
                Resume Match
              </button>
              <button
                type="button"
                onClick={onLeaveToTitle}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-sm font-semibold text-slate-200 hover:border-rose-400 hover:text-rose-300"
              >
                Leave Room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
