import type { GameMap, Rect } from '../shared/maps';
import { computeVisibilityPolygon, getAllSolidRects } from '../shared/rules';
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

const POOL_SIZE = 180;

export class GameCanvasRenderer {
  private particles: Particle[];
  private particleCursor = 0;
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
    nowMs: number
  ): void {
    this.ensureMapCache(map);

    const focusX = cameraOverride ? cameraOverride.x : localPlayer.x;
    const focusY = cameraOverride ? cameraOverride.y : localPlayer.y;

    ctx.fillStyle = map.id === 'subzero' ? '#081321' : map.id === 'cyber' ? '#070614' : '#05080f';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    const camX = Math.round(width / 2 - focusX);
    const camY = Math.round(height / 2 - focusY);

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

    // Draw Tasks (highlighted for local player)
    for (const task of localPlayer.tasks) {
      if (task.completed) continue;
      this.drawTaskMarker(ctx, task.x, task.y, nowMs);
    }

    // Draw Active Sabotage Fix Nodes
    if (state.sabotage.active) {
      for (const node of map.sabotageNodes) {
        if (node.sabotage === state.sabotage.active && !state.sabotage.fixedNodes.includes(node.id)) {
          this.drawSabotageMarker(ctx, node.x, node.y, nowMs);
        }
      }
    }

    // Draw Doors (open or locked)
    for (const door of map.doors) {
      const lockedUntil = state.doors[door.id] ?? 0;
      this.drawDoor(ctx, door.rect, lockedUntil > nowMs, map.id === 'cyber', nowMs);
    }

    // Draw Dead Bodies
    for (const body of state.bodies) {
      this.drawDeadBody(ctx, body);
    }

    // Draw Players (sorted by Y for clean 2.5D overlap)
    const sortedPlayers = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of sortedPlayers) {
      if (p.inVentId !== null) continue;
      if (!p.alive && localPlayer.alive) continue;

      const interp = interpolatedPositions.get(p.id);
      const px = p.id === localPlayer.id ? localPlayer.x : interp?.x ?? p.x;
      const py = p.id === localPlayer.id ? localPlayer.y : interp?.y ?? p.y;
      const facing = p.id === localPlayer.id ? localPlayer.facing : interp?.facing ?? p.facing;
      const distWalked = interp?.distWalked ?? 0;

      this.drawCrewmate(ctx, p, px, py, facing, distWalked, localPlayer.role === 'IMPOSTOR', nowMs);
    }

    // Draw Security Cameras
    for (const cam of map.cameras) {
      this.drawCamera(ctx, cam.x, cam.y, cam.lookAngle, nowMs);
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

    // Dynamic Raycasted Fog of War using single-pass evenodd fill (20x faster than offscreen composite!)
    if (localPlayer.alive && !cameraOverride && state.phase === 'PLAYING') {
      const lightsSabotaged = state.sabotage.active === 'LIGHTS';
      const isImp = localPlayer.role === 'IMPOSTOR';
      let vision = 430 * state.settings.visionRadius;
      if (isImp) vision *= 1.32;
      else if (lightsSabotaged) vision = 165;

      const doorSig = map.doors
        .map((d) => ((state.doors[d.id] ?? 0) > nowMs ? '1' : '0'))
        .join('');

      if (
        Math.abs(localPlayer.x - this.lastVisX) > 2 ||
        Math.abs(localPlayer.y - this.lastVisY) > 2 ||
        vision !== this.lastVisR ||
        doorSig !== this.lastDoorSig ||
        this.cachedPoly.length === 0
      ) {
        const solidRects = getAllSolidRects(map, state.doors, nowMs);
        this.cachedPoly = computeVisibilityPolygon(localPlayer.x, localPlayer.y, vision, solidRects);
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
    else if (room.floorStyle === 'cyber') ctx.fillStyle = '#16112b';
    else if (room.floorStyle === 'reactor') ctx.fillStyle = '#1d1522';
    else if (room.floorStyle === 'tile') ctx.fillStyle = '#172133';
    else ctx.fillStyle = '#141c2b';
    ctx.fillRect(room.x, room.y, room.w, room.h);

    ctx.strokeStyle = `${room.accent}33`;
    ctx.lineWidth = 2;
    ctx.strokeRect(room.x + 2, room.y + 2, room.w - 4, room.h - 4);

    ctx.fillStyle = `${room.accent}66`;
    ctx.font = '700 16px "Chakra Petch", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(room.name.toUpperCase(), room.x + 16, room.y + 28);
    ctx.restore();
  }

  private drawWall(ctx: CanvasRenderingContext2D, w: Rect, mapId: string): void {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(w.x + 4, w.y + 6, w.w, w.h);

    ctx.fillStyle = mapId === 'cyber' ? '#1e1b4b' : mapId === 'subzero' ? '#1e3a5f' : '#1f2937';
    ctx.fillRect(w.x, w.y, w.w, w.h);

    ctx.fillStyle = mapId === 'cyber' ? '#4338ca' : mapId === 'subzero' ? '#38bdf8' : '#475569';
    ctx.fillRect(w.x, w.y, w.w, Math.min(8, w.h));
    ctx.strokeStyle = mapId === 'cyber' ? '#818cf8' : '#64748b';
    ctx.lineWidth = 1;
    ctx.strokeRect(w.x, w.y, w.w, w.h);
  }

  private drawDoor(
    ctx: CanvasRenderingContext2D,
    rect: Rect,
    isLocked: boolean,
    isLaser: boolean,
    nowMs: number
  ): void {
    if (!isLocked) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
      ctx.setLineDash([]);
      return;
    }

    if (isLaser) {
      const flicker = 0.75 + Math.sin(nowMs * 0.025) * 0.25;
      ctx.fillStyle = `rgba(244, 63, 94, ${flicker * 0.85})`;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 2;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    } else {
      ctx.fillStyle = '#334155';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    }
  }

  private drawProp(ctx: CanvasRenderingContext2D, prop: GameMap['props'][number], nowMs: number): void {
    ctx.save();
    if (prop.kind === 'table') {
      ctx.fillStyle = '#253248';
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.w, prop.h, 24);
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (prop.kind === 'reactor_core') {
      const pulse = 0.7 + Math.sin(nowMs * 0.005) * 0.3;
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.arc(prop.x + prop.w / 2, prop.y + prop.h / 2, prop.w * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(56, 189, 248, ${pulse})`;
      ctx.beginPath();
      ctx.arc(prop.x + prop.w / 2, prop.y + prop.h / 2, prop.w * 0.26, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'med_scanner') {
      ctx.fillStyle = '#0f2922';
      ctx.fillRect(prop.x, prop.y, prop.w, prop.h);
      const scanY = prop.y + ((nowMs * 0.04) % prop.h);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(prop.x + 4, scanY);
      ctx.lineTo(prop.x + prop.w - 4, scanY);
      ctx.stroke();
    } else if (prop.kind === 'ice_crystal') {
      ctx.fillStyle = '#38bdf8aa';
      ctx.beginPath();
      ctx.moveTo(prop.x + prop.w * 0.5, prop.y);
      ctx.lineTo(prop.x + prop.w, prop.y + prop.h * 0.65);
      ctx.lineTo(prop.x + prop.w * 0.35, prop.y + prop.h);
      ctx.lineTo(prop.x, prop.y + prop.h * 0.45);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#293548';
      ctx.fillRect(prop.x, prop.y, prop.w, prop.h);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.strokeRect(prop.x, prop.y, prop.w, prop.h);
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
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + Math.sin(nowMs * 0.0012) * 0.35);
    ctx.fillStyle = '#334155';
    ctx.fillRect(-10, -7, 20, 14);
    ctx.fillStyle = Math.floor(nowMs / 600) % 2 === 0 ? '#ef4444' : '#7f1d1d';
    ctx.beginPath();
    ctx.arc(6, 0, 3, 0, Math.PI * 2);
    ctx.fill();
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
    const walkBob = isMoving ? Math.abs(Math.sin(distWalked * 0.09)) * 4 : 0;
    const legSwing = isMoving ? Math.sin(distWalked * 0.09) * 5 : 0;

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
