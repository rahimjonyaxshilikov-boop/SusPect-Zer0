import type { GameMap, MapDoor, Rect } from '../shared/maps';
import {
  computeVisibilityPolygon,
  getVisionOccludingRects,
  isDoorOpen,
} from '../shared/rules';
import {
  PLAYER_COLORS,
  type DeadBody,
  type PlayerState,
  type RoomPublicState,
} from '../shared/types';

// Zero-GC Pooled Particle Ring Buffer
interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Bootprint {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  color: string;
  side: number;
}

const POOL_SIZE = 180;
const BOOTPRINT_POOL_SIZE = 96;

export class GameCanvasRenderer {
  private particles: Particle[];
  private particleCursor = 0;
  private bootprints: Bootprint[];
  private bootprintCursor = 0;
  private playerBootDist = new Map<string, number>();
  private doorOpenProgress = new Map<string, number>();
  private shakeTrauma = 0;
  private mapCacheCanvas: HTMLCanvasElement;
  private mapCacheCtx: CanvasRenderingContext2D;
  private cachedMapId: string | null = null;
  private stars: Array<{ x: number; y: number; r: number; a: number }>;

  // Cached visibility polygon so we don't raycast when stationary
  private lastVisX = -9999;
  private lastVisY = -9999;
  private lastVisR = -1;
  private lastDoorSig = '';
  private cachedPoly: Array<{ x: number; y: number }> = [];

  constructor() {
    this.particles = Array.from({ length: POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 2,
      color: '#ffffff',
    }));

    this.bootprints = Array.from({ length: BOOTPRINT_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      angle: 0,
      life: 0,
      maxLife: 1,
      color: 'rgba(148, 163, 184, 0.3)',
      side: 1,
    }));

    this.mapCacheCanvas = document.createElement('canvas');
    const mCtx = this.mapCacheCanvas.getContext('2d');
    if (!mCtx) throw new Error('2D context unavailable');
    this.mapCacheCtx = mCtx;

    this.stars = Array.from({ length: 120 }, () => ({
      x: Math.random() * 2800,
      y: Math.random() * 2000,
      r: 0.7 + Math.random() * 1.6,
      a: 0.2 + Math.random() * 0.65,
    }));
  }

  public triggerShake(trauma = 0.65): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + trauma);
  }

  private spawnBootprint(x: number, y: number, angle: number, color: string, side: number): void {
    const bp = this.bootprints[this.bootprintCursor];
    this.bootprintCursor = (this.bootprintCursor + 1) % BOOTPRINT_POOL_SIZE;
    const perpX = -Math.sin(angle) * 5 * side;
    const perpY = Math.cos(angle) * 5 * side;
    bp.active = true;
    bp.x = x + perpX;
    bp.y = y + 14 + perpY * 0.45;
    bp.angle = angle;
    bp.life = 2.6;
    bp.maxLife = 2.6;
    bp.color = color;
    bp.side = side;
  }

  private ensureMapCache(map: GameMap): void {
    if (this.cachedMapId === map.id) return;
    this.cachedMapId = map.id;
    this.mapCacheCanvas.width = map.width;
    this.mapCacheCanvas.height = map.height;

    const mCtx = this.mapCacheCtx;
    mCtx.clearRect(0, 0, map.width, map.height);

    // Hull base plate
    mCtx.fillStyle = map.id === 'subzero' ? '#0f1f33' : map.id === 'cyber' ? '#120e24' : '#111827';
    mCtx.fillRect(80, 120, map.width - 160, map.height - 240);

    // Corridor grid lines
    mCtx.strokeStyle =
      map.id === 'cyber'
        ? 'rgba(168, 85, 247, 0.12)'
        : map.id === 'subzero'
        ? 'rgba(103, 232, 249, 0.1)'
        : 'rgba(148, 163, 184, 0.08)';
    mCtx.lineWidth = 1;
    mCtx.beginPath();
    for (let gx = 80; gx <= map.width - 80; gx += 64) {
      mCtx.moveTo(gx, 120);
      mCtx.lineTo(gx, map.height - 120);
    }
    for (let gy = 120; gy <= map.height - 120; gy += 64) {
      mCtx.moveTo(80, gy);
      mCtx.lineTo(map.width - 80, gy);
    }
    mCtx.stroke();

    for (const room of map.rooms) {
      this.drawRoomFloor(mCtx, room);
    }

    for (const vent of map.vents) {
      this.drawVent(mCtx, vent.x, vent.y, vent.label);
    }

    for (const w of map.walls) {
      this.drawWall(mCtx, w, map.id);
    }
  }

  public spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: string
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % POOL_SIZE;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.color = color;
  }

  public spawnBurst(x: number, y: number, color: string, count = 16): void {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 60 + Math.random() * 140;
      this.spawnParticle(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        0.35 + Math.random() * 0.25,
        3 + Math.random() * 3,
        color
      );
    }
  }

  public updateParticles(dt: number, map: GameMap, camX: number, camY: number): void {
    if (map.hasSnowstorm && Math.random() < 0.7) {
      this.spawnParticle(
        camX - 500 + Math.random() * 1200,
        camY - 400,
        -95 - Math.random() * 45,
        150 + Math.random() * 60,
        2.2,
        1.8 + Math.random() * 2,
        'rgba(224, 242, 254, 0.75)'
      );
    }

    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = 0; i < BOOTPRINT_POOL_SIZE; i++) {
      const bp = this.bootprints[i];
      if (!bp.active) continue;
      bp.life -= dt;
      if (bp.life <= 0) bp.active = false;
    }

    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    map: GameMap,
    state: RoomPublicState,
    localPlayer: PlayerState,
    interpolatedPositions: Map<string, { x: number; y: number; facing: number; distWalked: number }>,
    cameraOverride: { x: number; y: number; label: string } | null,
    nowMs: number,
    dt = 0.016,
    interactHint: { x: number; y: number; label: string } | null = null
  ): void {
    this.ensureMapCache(map);

    const focusX = cameraOverride ? cameraOverride.x : localPlayer.x;
    const focusY = cameraOverride ? cameraOverride.y : localPlayer.y;

    ctx.fillStyle = map.id === 'subzero' ? '#081321' : map.id === 'cyber' ? '#070614' : '#05080f';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    const shakeMag = this.shakeTrauma * this.shakeTrauma * 14;
    const shakeX = shakeMag > 0.2 ? Math.sin(nowMs * 0.09) * shakeMag : 0;
    const shakeY = shakeMag > 0.2 ? Math.cos(nowMs * 0.11) * shakeMag : 0;
    const camX = Math.round(width / 2 - focusX + shakeX);
    const camY = Math.round(height / 2 - focusY + shakeY);

    // Subtle parallax starfield
    ctx.fillStyle = '#e2e8f0';
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const sx = ((s.x - focusX * 0.22) % width + width) % width;
      const sy = ((s.y - focusY * 0.22) % height + height) % height;
      ctx.globalAlpha = s.a;
      ctx.fillRect(sx, sy, s.r * 1.6, s.r * 1.6);
    }
    ctx.globalAlpha = 1;

    ctx.translate(camX, camY);

    // Blit ONLY the visible viewport rectangle of the static map cache
    const sx = Math.max(0, Math.floor(-camX));
    const sy = Math.max(0, Math.floor(-camY));
    const sw = Math.min(map.width - sx, Math.ceil(width - Math.max(0, camX)));
    const sh = Math.min(map.height - sy, Math.ceil(height - Math.max(0, camY)));
    if (sw > 0 && sh > 0) {
      ctx.drawImage(this.mapCacheCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
    }

    // Draw animated Props
    for (const prop of map.props) {
      this.drawProp(ctx, prop, nowMs);
    }

    // Draw Teleporters (Cyber Station)
    for (const tp of map.teleporters) {
      this.drawTeleporter(ctx, tp.x, tp.y, tp.color, nowMs);
    }

    // Draw Meeting Button Pedestal & Security Terminal
    this.drawMeetingButton(ctx, map.meetingButton.x, map.meetingButton.y, nowMs);
    this.drawSecurityTerminal(ctx, map.securityTerminal.x, map.securityTerminal.y, nowMs);

    // Draw Tasks (highlighted for non-impostors; subtle fake markers for impostors)
    for (const task of localPlayer.tasks) {
      if (task.completed) continue;
      if (localPlayer.role !== 'IMPOSTOR') {
        this.drawTaskMarker(ctx, task.x, task.y, nowMs);
      }
    }

    // Draw Active Sabotage Fix Nodes
    if (state.sabotage.active) {
      for (const node of map.sabotageNodes) {
        if (node.sabotage === state.sabotage.active && !state.sabotage.fixedNodes.includes(node.id)) {
          this.drawSabotageMarker(ctx, node.x, node.y, nowMs);
        }
      }
    }

    // Build live player positions list for door auto-open & visibility
    const liveDoorPlayers = state.players.map((p) => {
      if (p.id === localPlayer.id) return localPlayer;
      const interp = interpolatedPositions.get(p.id);
      return interp ? { ...p, x: interp.x, y: interp.y } : p;
    });

    // Draw Fading Bootprints on Floor
    for (let i = 0; i < BOOTPRINT_POOL_SIZE; i++) {
      const bp = this.bootprints[i];
      if (!bp.active) continue;
      ctx.save();
      ctx.translate(bp.x, bp.y);
      ctx.rotate(bp.angle);
      ctx.globalAlpha = Math.max(0, (bp.life / bp.maxLife) * 0.42);
      ctx.fillStyle = bp.color;
      ctx.beginPath();
      ctx.roundRect(-4, -2.5, 8, 5, 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // Draw Animated Bulkhead & Laser Doors
    for (const door of map.doors) {
      const lockedUntil = state.doors[door.id] ?? 0;
      const isLocked = lockedUntil > nowMs;
      const openNow = isDoorOpen(door, state.doors, liveDoorPlayers, nowMs);
      const targetProgress = openNow ? 1 : 0;
      const curProgress = this.doorOpenProgress.get(door.id) ?? (openNow ? 1 : 0);
      const rate = isLocked ? 18 : 9;
      const nextProgress = curProgress + (targetProgress - curProgress) * Math.min(1, dt * rate);
      this.doorOpenProgress.set(door.id, nextProgress);

      this.drawDoor(ctx, door, nextProgress, isLocked, lockedUntil, map.id === 'cyber', nowMs);
    }

    // Draw Dead Bodies
    for (const body of state.bodies) {
      this.drawDeadBody(ctx, body);
    }

    // Draw Players (sorted by Y for clean 2.5D overlap) & spawn bootprints
    const sortedPlayers = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of sortedPlayers) {
      if (p.inVentId !== null) continue;
      if (!p.alive && localPlayer.alive) continue;

      const interp = interpolatedPositions.get(p.id);
      const px = p.id === localPlayer.id ? localPlayer.x : interp?.x ?? p.x;
      const py = p.id === localPlayer.id ? localPlayer.y : interp?.y ?? p.y;
      const facing = p.id === localPlayer.id ? localPlayer.facing : interp?.facing ?? p.facing;
      const distWalked = interp?.distWalked ?? 0;

      if (p.alive) {
        const prevBoot = this.playerBootDist.get(p.id) ?? distWalked;
        if (distWalked - prevBoot >= 32) {
          this.playerBootDist.set(p.id, distWalked);
          const col = PLAYER_COLORS.find((c) => c.id === p.colorId);
          const moveAng = Math.atan2(p.vy, p.vx || facing);
          const stepSide = Math.floor(distWalked / 32) % 2 === 0 ? 1 : -1;
          this.spawnBootprint(
            px,
            py,
            Number.isFinite(moveAng) ? moveAng : 0,
            col ? `${col.body}66` : 'rgba(148,163,184,0.35)',
            stepSide
          );
        } else if (distWalked < prevBoot) {
          this.playerBootDist.set(p.id, distWalked);
        }
      }

      this.drawCrewmate(ctx, p, px, py, facing, distWalked, localPlayer.role === 'IMPOSTOR', nowMs);
    }

    // Draw Security Cameras + scan cones
    for (const cam of map.cameras) {
      this.drawCamera(ctx, cam.x, cam.y, cam.lookAngle, nowMs);
    }

    // Draw Interactive Target Reticle & Floating World Prompt
    if (interactHint && state.phase === 'PLAYING' && !cameraOverride) {
      this.drawInteractPrompt(ctx, interactHint.x, interactHint.y, interactHint.label, nowMs);
    }

    // Draw Pooled Particles
    for (let i = 0; i < POOL_SIZE; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size, pt.y - pt.size, pt.size * 2, pt.size * 2);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Dynamic Raycasted Fog of War using single-pass evenodd fill
    if (localPlayer.alive && !cameraOverride && state.phase === 'PLAYING') {
      const lightsSabotaged = state.sabotage.active === 'LIGHTS';
      const isImp = localPlayer.role === 'IMPOSTOR';
      let vision = 430 * state.settings.visionRadius;
      if (isImp) vision *= 1.32;
      else if (lightsSabotaged) vision = 165;

      const doorSig = map.doors
        .map((d) => {
          if ((state.doors[d.id] ?? 0) > nowMs) return 'L';
          return isDoorOpen(d, state.doors, liveDoorPlayers, nowMs) ? 'O' : 'C';
        })
        .join('');

      if (
        Math.abs(localPlayer.x - this.lastVisX) > 2 ||
        Math.abs(localPlayer.y - this.lastVisY) > 2 ||
        vision !== this.lastVisR ||
        doorSig !== this.lastDoorSig ||
        this.cachedPoly.length === 0
      ) {
        const occluders = getVisionOccludingRects(map, state.doors, liveDoorPlayers, nowMs);
        this.cachedPoly = computeVisibilityPolygon(localPlayer.x, localPlayer.y, vision, occluders);
        this.lastVisX = localPlayer.x;
        this.lastVisY = localPlayer.y;
        this.lastVisR = vision;
        this.lastDoorSig = doorSig;
      }

      const poly = this.cachedPoly;
      if (poly.length > 2) {
        ctx.save();
        ctx.fillStyle = lightsSabotaged && !isImp ? 'rgba(3, 5, 10, 0.93)' : 'rgba(5, 8, 15, 0.78)';
        ctx.beginPath();
        ctx.rect(0, 0, width, height);
        ctx.moveTo(poly[0].x + camX, poly[0].y + camY);
        for (let i = 1; i < poly.length; i++) {
          ctx.lineTo(poly[i].x + camX, poly[i].y + camY);
        }
        ctx.closePath();
        ctx.fill('evenodd');

        // Soft ambient rim along visibility boundary
        ctx.beginPath();
        ctx.moveTo(poly[0].x + camX, poly[0].y + camY);
        for (let i = 1; i < poly.length; i++) {
          ctx.lineTo(poly[i].x + camX, poly[i].y + camY);
        }
        ctx.closePath();
        ctx.strokeStyle = lightsSabotaged && !isImp ? 'rgba(245, 158, 11, 0.16)' : 'rgba(56, 189, 248, 0.14)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
      }
    }

    if (state.sabotage.active === 'OXYGEN' && state.phase === 'PLAYING') {
      const pulse = (Math.sin(nowMs * 0.008) + 1) * 0.5;
      ctx.fillStyle = `rgba(220, 38, 38, ${0.06 + pulse * 0.1})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  private drawRoomFloor(ctx: CanvasRenderingContext2D, room: GameMap['rooms'][number]): void {
    ctx.save();
    if (room.floorStyle === 'snow') ctx.fillStyle = '#162c46';
    else if (room.floorStyle === 'ice') ctx.fillStyle = '#12314c';
    else if (room.floorStyle === 'cyber') ctx.fillStyle = '#151029';
    else if (room.floorStyle === 'reactor') ctx.fillStyle = '#1c1422';
    else if (room.floorStyle === 'tile') ctx.fillStyle = '#172133';
    else ctx.fillStyle = '#131c2b';
    ctx.fillRect(room.x, room.y, room.w, room.h);

    ctx.beginPath();
    ctx.rect(room.x, room.y, room.w, room.h);
    ctx.clip();

    // Cached procedural surface graphics per room floorStyle
    if (room.floorStyle === 'tile') {
      const step = 48;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
      for (let gx = room.x; gx < room.x + room.w; gx += step) {
        for (let gy = room.y; gy < room.y + room.h; gy += step) {
          if (((Math.floor(gx / step) + Math.floor(gy / step)) & 1) === 0) {
            ctx.fillRect(gx, gy, step, step);
          }
        }
      }
    } else if (room.floorStyle === 'grid') {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = room.x; gx < room.x + room.w; gx += 32) {
        ctx.moveTo(gx, room.y);
        ctx.lineTo(gx, room.y + room.h);
      }
      for (let gy = room.y; gy < room.y + room.h; gy += 32) {
        ctx.moveTo(room.x, gy);
        ctx.lineTo(room.x + room.w, gy);
      }
      ctx.stroke();
    } else if (room.floorStyle === 'cyber') {
      ctx.strokeStyle = `${room.accent}24`;
      ctx.lineWidth = 1.5;
      for (let gy = room.y + 40; gy < room.y + room.h - 30; gy += 64) {
        ctx.beginPath();
        ctx.moveTo(room.x + 28, gy);
        ctx.lineTo(room.x + room.w * 0.45, gy);
        ctx.lineTo(room.x + room.w * 0.55, gy + 18);
        ctx.lineTo(room.x + room.w - 28, gy + 18);
        ctx.stroke();
      }
    } else if (room.floorStyle === 'ice' || room.floorStyle === 'snow') {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
      ctx.lineWidth = 1.5;
      for (let gx = room.x + 30; gx < room.x + room.w - 30; gx += 95) {
        ctx.beginPath();
        ctx.moveTo(gx, room.y + 34);
        ctx.lineTo(gx + 34, room.y + 68);
        ctx.lineTo(gx + 18, room.y + 108);
        ctx.stroke();
      }
    } else if (room.floorStyle === 'reactor') {
      const rcx = room.x + room.w * 0.5;
      const rcy = room.y + room.h * 0.5;
      ctx.strokeStyle = `${room.accent}28`;
      ctx.lineWidth = 2;
      for (let rad = 70; rad < Math.max(room.w, room.h) * 0.55; rad += 56) {
        ctx.beginPath();
        ctx.arc(rcx, rcy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = room.x; gx < room.x + room.w; gx += 72) {
        ctx.strokeRect(gx + 4, room.y + 4, 64, room.h - 8);
      }
    }

    ctx.strokeStyle = `${room.accent}44`;
    ctx.lineWidth = 2;
    ctx.strokeRect(room.x + 28, room.y + 28, room.w - 56, room.h - 56);

    ctx.fillStyle = `${room.accent}88`;
    ctx.font = '700 16px "Chakra Petch", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(room.name.toUpperCase(), room.x + 34, room.y + 50);
    ctx.restore();
  }

  private drawWall(ctx: CanvasRenderingContext2D, w: Rect, mapId: string): void {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(w.x + 5, w.y + 7, w.w, w.h);

    ctx.fillStyle = mapId === 'cyber' ? '#17153b' : mapId === 'subzero' ? '#16314d' : '#1b2434';
    ctx.fillRect(w.x, w.y, w.w, w.h);

    // Top bulkhead trim highlight
    ctx.fillStyle = mapId === 'cyber' ? '#4f46e5' : mapId === 'subzero' ? '#38bdf8' : '#475569';
    ctx.fillRect(w.x, w.y, w.w, Math.min(7, w.h));

    // Metallic panel seams
    ctx.strokeStyle = mapId === 'cyber' ? '#818cf8' : mapId === 'subzero' ? '#7dd3fc' : '#64748b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);

    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    if (w.w > w.h && w.w > 60) {
      for (let rx = w.x + 24; rx < w.x + w.w - 16; rx += 48) {
        ctx.fillRect(rx, w.y + w.h * 0.52, 3, 3);
      }
    } else if (w.h >= w.w && w.h > 60) {
      for (let ry = w.y + 24; ry < w.y + w.h - 16; ry += 48) {
        ctx.fillRect(w.x + w.w * 0.46, ry, 3, 3);
      }
    }
  }

  private drawDoor(
    ctx: CanvasRenderingContext2D,
    door: MapDoor,
    openProgress: number,
    isLocked: boolean,
    lockedUntil: number,
    isLaser: boolean,
    nowMs: number
  ): void {
    const { rect, orientation } = door;
    const closedFrac = Math.max(0, Math.min(1, 1 - openProgress));

    ctx.save();
    // Recessed threshold floor plate
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = isLocked
      ? 'rgba(244, 63, 94, 0.65)'
      : openProgress > 0.6
      ? 'rgba(16, 185, 129, 0.35)'
      : 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

    // Side door jamb posts + status LEDs
    const ledColor = isLocked
      ? Math.floor(nowMs / 180) % 2 === 0
        ? '#ef4444'
        : '#7f1d1d'
      : openProgress > 0.5
      ? '#10b981'
      : '#f59e0b';

    if (orientation === 'H') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(rect.x - 4, rect.y - 2, 10, rect.h + 4);
      ctx.fillRect(rect.x + rect.w - 6, rect.y - 2, 10, rect.h + 4);

      if (closedFrac > 0.03) {
        const leafW = (rect.w * 0.5) * closedFrac;
        if (isLaser) {
          const beamAlpha = isLocked ? 0.78 + Math.sin(nowMs * 0.03) * 0.2 : 0.62;
          ctx.fillStyle = isLocked
            ? `rgba(244, 63, 94, ${beamAlpha})`
            : `rgba(56, 189, 248, ${beamAlpha})`;
          ctx.fillRect(rect.x + 6, rect.y + 6, Math.max(0, leafW - 6), rect.h - 12);
          ctx.fillRect(rect.x + rect.w - leafW, rect.y + 6, Math.max(0, leafW - 6), rect.h - 12);
        } else {
          ctx.fillStyle = isLocked ? '#3f1d28' : '#334155';
          ctx.fillRect(rect.x, rect.y + 2, leafW, rect.h - 4);
          ctx.fillRect(rect.x + rect.w - leafW, rect.y + 2, leafW, rect.h - 4);
          ctx.strokeStyle = isLocked ? '#ef4444' : '#64748b';
          ctx.lineWidth = 2;
          ctx.strokeRect(rect.x, rect.y + 2, leafW, rect.h - 4);
          ctx.strokeRect(rect.x + rect.w - leafW, rect.y + 2, leafW, rect.h - 4);
        }
      }

      ctx.fillStyle = ledColor;
      ctx.beginPath();
      ctx.arc(rect.x + 1, rect.y + rect.h * 0.5, 3.5, 0, Math.PI * 2);
      ctx.arc(rect.x + rect.w - 1, rect.y + rect.h * 0.5, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#334155';
      ctx.fillRect(rect.x - 2, rect.y - 4, rect.w + 4, 10);
      ctx.fillRect(rect.x - 2, rect.y + rect.h - 6, rect.w + 4, 10);

      if (closedFrac > 0.03) {
        const leafH = (rect.h * 0.5) * closedFrac;
        if (isLaser) {
          const beamAlpha = isLocked ? 0.78 + Math.sin(nowMs * 0.03) * 0.2 : 0.62;
          ctx.fillStyle = isLocked
            ? `rgba(244, 63, 94, ${beamAlpha})`
            : `rgba(56, 189, 248, ${beamAlpha})`;
          ctx.fillRect(rect.x + 6, rect.y + 6, rect.w - 12, Math.max(0, leafH - 6));
          ctx.fillRect(rect.x + 6, rect.y + rect.h - leafH, rect.w - 12, Math.max(0, leafH - 6));
        } else {
          ctx.fillStyle = isLocked ? '#3f1d28' : '#334155';
          ctx.fillRect(rect.x + 2, rect.y, rect.w - 4, leafH);
          ctx.fillRect(rect.x + 2, rect.y + rect.h - leafH, rect.w - 4, leafH);
          ctx.strokeStyle = isLocked ? '#ef4444' : '#64748b';
          ctx.lineWidth = 2;
          ctx.strokeRect(rect.x + 2, rect.y, rect.w - 4, leafH);
          ctx.strokeRect(rect.x + 2, rect.y + rect.h - leafH, rect.w - 4, leafH);
        }
      }

      ctx.fillStyle = ledColor;
      ctx.beginPath();
      ctx.arc(rect.x + rect.w * 0.5, rect.y + 1, 3.5, 0, Math.PI * 2);
      ctx.arc(rect.x + rect.w * 0.5, rect.y + rect.h - 1, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isLocked) {
      const secs = Math.max(1, Math.ceil((lockedUntil - nowMs) / 1000));
      const dcx = rect.x + rect.w * 0.5;
      const dcy = rect.y + rect.h * 0.5;
      ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
      ctx.beginPath();
      ctx.roundRect(dcx - 30, dcy - 10, 60, 20, 6);
      ctx.fill();
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`LOCK ${secs}s`, dcx, dcy + 3.5);
    }
    ctx.restore();
  }

  private drawProp(ctx: CanvasRenderingContext2D, prop: GameMap['props'][number], nowMs: number): void {
    ctx.save();
    // Contact shadow under every prop
    if (prop.kind !== 'med_scanner') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.roundRect(prop.x + 4, prop.y + 6, prop.w, prop.h, prop.kind === 'table' ? 24 : 8);
      ctx.fill();
    }

    if (prop.kind === 'table') {
      ctx.fillStyle = '#243146';
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.w, prop.h, 24);
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(prop.x + 12, prop.y + 12, prop.w - 24, prop.h - 24, 16);
      ctx.stroke();
    } else if (prop.kind === 'admin_table') {
      ctx.fillStyle = '#0c1b23';
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.w, prop.h, 8);
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();

      const cx = prop.x + prop.w * 0.5;
      const cy = prop.y + prop.h * 0.5;
      const r = Math.min(prop.w, prop.h) * 0.38;
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      const ang = (nowMs * 0.0028) % (Math.PI * 2);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
      ctx.stroke();
    } else if (prop.kind === 'reactor_core') {
      const rcx = prop.x + prop.w * 0.5;
      const rcy = prop.y + prop.h * 0.5;
      const pulse = 0.72 + Math.sin(nowMs * 0.005) * 0.28;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.beginPath();
      ctx.arc(rcx, rcy, prop.w * 0.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.arc(rcx, rcy, prop.w * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#818cf8';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Rotating turbine spokes
      ctx.save();
      ctx.translate(rcx, rcy);
      ctx.rotate(nowMs * 0.0018);
      ctx.strokeStyle = 'rgba(129, 140, 248, 0.55)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(prop.w * 0.18, 0);
        ctx.lineTo(prop.w * 0.44, 0);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = `rgba(56, 189, 248, ${pulse})`;
      ctx.beginPath();
      ctx.arc(rcx, rcy, prop.w * 0.25, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'med_scanner') {
      ctx.fillStyle = '#0f2922';
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.w, prop.h, 10);
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();
      const scanY = prop.y + 4 + ((nowMs * 0.04) % (prop.h - 8));
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(prop.x + 6, scanY);
      ctx.lineTo(prop.x + prop.w - 6, scanY);
      ctx.stroke();
    } else if (prop.kind === 'server_rack') {
      ctx.fillStyle = '#161f30';
      ctx.fillRect(prop.x, prop.y, prop.w, prop.h);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.strokeRect(prop.x, prop.y, prop.w, prop.h);
      for (let ry = prop.y + 12; ry < prop.y + prop.h - 10; ry += 16) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(prop.x + 8, ry, prop.w - 16, 9);
        const blink = Math.floor(nowMs / 240 + ry) % 3 === 0;
        ctx.fillStyle = blink ? '#22d3ee' : '#10b981';
        ctx.fillRect(prop.x + 12, ry + 3, 4, 3);
      }
    } else if (prop.kind === 'cryo_pod') {
      ctx.fillStyle = '#13283d';
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.w, prop.h, 16);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(125, 211, 252, 0.25)';
      ctx.beginPath();
      ctx.roundRect(prop.x + 10, prop.y + 12, prop.w - 20, prop.h - 24, 10);
      ctx.fill();
    } else if (prop.kind === 'ice_crystal') {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.beginPath();
      ctx.moveTo(prop.x + prop.w * 0.5, prop.y);
      ctx.lineTo(prop.x + prop.w, prop.y + prop.h * 0.65);
      ctx.lineTo(prop.x + prop.w * 0.35, prop.y + prop.h);
      ctx.lineTo(prop.x, prop.y + prop.h * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (prop.kind === 'crate') {
      ctx.fillStyle = '#293548';
      ctx.fillRect(prop.x, prop.y, prop.w, prop.h);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.strokeRect(prop.x, prop.y, prop.w, prop.h);
      ctx.beginPath();
      ctx.moveTo(prop.x + 6, prop.y + 6);
      ctx.lineTo(prop.x + prop.w - 6, prop.y + prop.h - 6);
      ctx.moveTo(prop.x + prop.w - 6, prop.y + 6);
      ctx.lineTo(prop.x + 6, prop.y + prop.h - 6);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.stroke();
    } else {
      ctx.fillStyle = '#1f2c40';
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.w, prop.h, 6);
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawVent(ctx: CanvasRenderingContext2D, x: number, y: number, label: string): void {
    ctx.save();
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 22, y - 16, 44, 32, 6);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#0f172a';
    for (let i = -12; i <= 12; i += 8) {
      ctx.beginPath();
      ctx.moveTo(x - 14, y + i * 0.6);
      ctx.lineTo(x + 14, y + i * 0.6);
      ctx.stroke();
    }
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 28);
    ctx.restore();
  }

  private drawTeleporter(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    nowMs: number
  ): void {
    const r = 26 + Math.sin(nowMs * 0.006) * 4;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `${color}33`;
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawMeetingButton(ctx: CanvasRenderingContext2D, x: number, y: number, nowMs: number): void {
    const pulse = 0.75 + Math.sin(nowMs * 0.005) * 0.25;
    ctx.save();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSecurityTerminal(ctx: CanvasRenderingContext2D, x: number, y: number, nowMs: number): void {
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.fillRect(x - 20, y - 14, 40, 28);
    ctx.strokeRect(x - 20, y - 14, 40, 28);
    ctx.fillStyle = Math.floor(nowMs / 400) % 2 === 0 ? '#22c55e' : '#38bdf8';
    ctx.fillRect(x - 12, y - 6, 24, 10);
    ctx.restore();
  }

  private drawCamera(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, nowMs: number): void {
    const sweepAngle = angle + Math.sin(nowMs * 0.0012) * 0.38;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sweepAngle);

    // Translucent CCTV scan cone on floor
    ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.arc(6, 0, 145, -0.34, 0.34);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#334155';
    ctx.fillRect(-10, -7, 20, 14);
    ctx.fillStyle = Math.floor(nowMs / 600) % 2 === 0 ? '#ef4444' : '#7f1d1d';
    ctx.beginPath();
    ctx.arc(6, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawInteractPrompt(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    label: string,
    nowMs: number
  ): void {
    const bob = Math.sin(nowMs * 0.008) * 3;
    const ringR = 26 + Math.sin(nowMs * 0.008) * 4;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    const text = `[E] ${label}`;
    ctx.font = '700 11px "Chakra Petch", sans-serif';
    const w = Math.max(66, ctx.measureText(text).width + 18);
    const py = y - 42 + bob;
    ctx.fillStyle = 'rgba(8, 16, 30, 0.92)';
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, py - 12, w, 22, 6);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#e0f2fe';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, py + 3);
    ctx.restore();
  }

  private drawTaskMarker(ctx: CanvasRenderingContext2D, x: number, y: number, nowMs: number): void {
    const r = 18 + Math.sin(nowMs * 0.007) * 4;
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.18)';
    ctx.fill();
    ctx.restore();
  }

  private drawSabotageMarker(ctx: CanvasRenderingContext2D, x: number, y: number, nowMs: number): void {
    const r = 22 + Math.sin(nowMs * 0.012) * 5;
    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawDeadBody(ctx: CanvasRenderingContext2D, body: DeadBody): void {
    const color = PLAYER_COLORS.find((c) => c.id === body.colorId) || PLAYER_COLORS[0];
    ctx.save();
    ctx.translate(body.x, body.y);

    ctx.fillStyle = 'rgba(185, 28, 28, 0.72)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 22, 12, 0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color.body;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-14, -8, 28, 18, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(-3, -15, 6, 10);
    ctx.beginPath();
    ctx.arc(-3, -15, 4, 0, Math.PI * 2);
    ctx.arc(3, -15, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCrewmate(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    x: number,
    y: number,
    facing: number,
    distWalked: number,
    viewerIsImpostor: boolean,
    nowMs: number
  ): void {
    const color = PLAYER_COLORS.find((c) => c.id === player.colorId) || PLAYER_COLORS[0];
    const isMoving = Math.abs(player.vx) > 5 || Math.abs(player.vy) > 5;
    const walkBob = isMoving ? Math.abs(Math.sin(distWalked * 0.09)) * 4.5 : Math.sin(nowMs * 0.004) * 1.1;
    const legSwing = isMoving ? Math.sin(distWalked * 0.09) * 5 : 0;
    const velocityLean = Math.max(-0.12, Math.min(0.12, player.vx / 1400));

    ctx.save();
    ctx.translate(x, y);
    if (!player.alive) ctx.globalAlpha = 0.45;

    if (player.alive) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 17, 15, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(0, -walkBob);
    ctx.rotate(velocityLean);
    ctx.scale(facing >= 0 ? 1 : -1, 1);

    ctx.fillStyle = color.shade;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-19, -8, 9, 20, 4);
    ctx.fill();
    ctx.stroke();

    if (player.alive) {
      ctx.fillStyle = color.shade;
      ctx.beginPath();
      ctx.roundRect(-11, 8 + legSwing * 0.4, 9, 10, 4);
      ctx.roundRect(2, 8 - legSwing * 0.4, 9, 10, 4);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = color.body;
    ctx.beginPath();
    ctx.roundRect(-13, -17, 26, 29, 12);
    ctx.fill();
    ctx.stroke();

    if (player.skinId === 'tactical') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-10, -2, 20, 11);
    } else if (player.skinId === 'lab_coat') {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-10, -2, 20, 12);
    } else if (player.skinId === 'cyber_suit') {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.strokeRect(-9, -1, 18, 10);
    } else if (player.skinId === 'captain') {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-10, -3, 20, 4);
    }

    ctx.fillStyle = color.visor;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-2, -13, 17, 11, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.roundRect(3, -11, 8, 3, 2);
    ctx.fill();

    if (player.hatId === 'crown') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-9, -16);
      ctx.lineTo(-9, -25);
      ctx.lineTo(-3, -20);
      ctx.lineTo(0, -27);
      ctx.lineTo(4, -20);
      ctx.lineTo(9, -25);
      ctx.lineTo(9, -16);
      ctx.closePath();
      ctx.fill();
    } else if (player.hatId === 'visor_cap') {
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(-11, -21, 22, 6);
      ctx.fillRect(0, -18, 16, 4);
    } else if (player.hatId === 'antenna') {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(0, -28);
      ctx.stroke();
      ctx.fillStyle = Math.floor(nowMs / 400) % 2 === 0 ? '#22d3ee' : '#0284c7';
      ctx.beginPath();
      ctx.arc(0, -29, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (player.hatId === 'beanie') {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -16, 11, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, -27, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (player.hatId === 'halo') {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, -24, 11, 3.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (player.hatId === 'horns') {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(-9, -16);
      ctx.lineTo(-14, -26);
      ctx.lineTo(-4, -18);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(9, -16);
      ctx.lineTo(14, -26);
      ctx.lineTo(4, -18);
      ctx.fill();
    } else if (player.hatId === 'goggles') {
      ctx.fillStyle = '#475569';
      ctx.fillRect(-10, -20, 20, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-4, -17, 3.5, 0, Math.PI * 2);
      ctx.arc(5, -17, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    const showRedName = viewerIsImpostor && player.role === 'IMPOSTOR';
    ctx.font = '600 12px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(player.name, 0, -32);
    ctx.fillStyle = showRedName ? '#f87171' : '#f8fafc';
    ctx.fillText(player.name, 0, -32);

    ctx.restore();
  }
}
