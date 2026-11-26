import type { GameMap, MapDoor, Rect } from './maps';
import type {
  DeadBody,
  EjectionInfo,
  GameSettings,
  PlayerRole,
  PlayerState,
} from './types';

export const PLAYER_RADIUS = 18;
export const BASE_SPEED = 245; // px per second
export const KILL_RANGE = 120;
export const INTERACT_RANGE = 130;
export const REPORT_RANGE = 145;

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export const DOOR_AUTO_OPEN_RANGE = 115;

export function getAllSolidRects(
  map: GameMap,
  doors: Record<string, number>,
  now: number
): Rect[] {
  const rects: Rect[] = [...map.walls];
  for (const prop of map.props) {
    if (prop.solid) {
      rects.push({ x: prop.x, y: prop.y, w: prop.w, h: prop.h });
    }
  }
  for (const door of map.doors) {
    const lockedUntil = doors[door.id] ?? 0;
    if (lockedUntil > now) {
      rects.push(door.rect);
    }
  }
  return rects;
}

export function isDoorOpen(
  door: MapDoor,
  doors: Record<string, number>,
  players: ReadonlyArray<Pick<PlayerState, 'x' | 'y' | 'alive' | 'inVentId'>>,
  now: number
): boolean {
  if ((doors[door.id] ?? 0) > now) {
    return false;
  }
  const cx = door.rect.x + door.rect.w * 0.5;
  const cy = door.rect.y + door.rect.h * 0.5;
  const r2 = DOOR_AUTO_OPEN_RANGE * DOOR_AUTO_OPEN_RANGE;
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p.alive || p.inVentId !== null) continue;
    if (distSq(p.x, p.y, cx, cy) <= r2) {
      return true;
    }
  }
  return false;
}

export function getVisionOccludingRects(
  map: GameMap,
  doors: Record<string, number>,
  players: ReadonlyArray<Pick<PlayerState, 'x' | 'y' | 'alive' | 'inVentId'>>,
  now: number
): Rect[] {
  const rects: Rect[] = [...map.walls];
  for (const door of map.doors) {
    if (!isDoorOpen(door, doors, players, now)) {
      rects.push(door.rect);
    }
  }
  return rects;
}

export function resolveCircleRectCollision(
  cx: number,
  cy: number,
  radius: number,
  rects: Rect[]
): { x: number; y: number } {
  let x = cx;
  let y = cy;

  // Iterative resolution prevents snagging in corners
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const closestX = clamp(x, r.x, r.x + r.w);
      const closestY = clamp(y, r.y, r.y + r.h);
      const dx = x - closestX;
      const dy = y - closestY;
      const d2 = dx * dx + dy * dy;

      if (d2 < radius * radius) {
        const d = Math.sqrt(d2);
        if (d > 0.0001) {
          const overlap = radius - d;
          x += (dx / d) * overlap;
          y += (dy / d) * overlap;
        } else {
          // Center is inside rect — push out along shallowest axis
          const leftPen = x - r.x;
          const rightPen = r.x + r.w - x;
          const topPen = y - r.y;
          const botPen = r.y + r.h - y;
          const minPen = Math.min(leftPen, rightPen, topPen, botPen);
          if (minPen === leftPen) x = r.x - radius;
          else if (minPen === rightPen) x = r.x + r.w + radius;
          else if (minPen === topPen) y = r.y - radius;
          else y = r.y + r.h + radius;
        }
      }
    }
  }

  return { x, y };
}

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function raySegmentIntersect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  seg: Segment
): number | null {
  const sx = seg.x2 - seg.x1;
  const sy = seg.y2 - seg.y1;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-7) return null;

  const qpx = seg.x1 - ox;
  const qpy = seg.y1 - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;

  if (t >= 0 && u >= 0 && u <= 1) {
    return t;
  }
  return null;
}

/**
 * Computes a fast 2D visibility polygon around (ox, oy) within maxRadius
 * using nearby wall/locked-door segments for crisp dynamic Fog of War.
 */
export function computeVisibilityPolygon(
  ox: number,
  oy: number,
  maxRadius: number,
  solidRects: Rect[]
): Array<{ x: number; y: number }> {
  const segments: Segment[] = [];
  const rPad = maxRadius + 20;

  for (let i = 0; i < solidRects.length; i++) {
    const r = solidRects[i];
    if (
      r.x + r.w < ox - rPad ||
      r.x > ox + rPad ||
      r.y + r.h < oy - rPad ||
      r.y > oy + rPad
    ) {
      continue;
    }
    segments.push({ x1: r.x, y1: r.y, x2: r.x + r.w, y2: r.y });
    segments.push({ x1: r.x + r.w, y1: r.y, x2: r.x + r.w, y2: r.y + r.h });
    segments.push({ x1: r.x + r.w, y1: r.y + r.h, x2: r.x, y2: r.y + r.h });
    segments.push({ x1: r.x, y1: r.y + r.h, x2: r.x, y2: r.y });
  }

  // Uniform radial sweep + wall corner angles gives smooth circle arcs & sharp wall shadows
  const angles: number[] = [];
  const STEP_COUNT = 72;
  for (let i = 0; i < STEP_COUNT; i++) {
    angles.push((i / STEP_COUNT) * Math.PI * 2);
  }

  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const a1 = Math.atan2(s.y1 - oy, s.x1 - ox);
    angles.push(a1 - 0.0008, a1, a1 + 0.0008);
  }

  angles.sort((a, b) => a - b);

  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < angles.length; i++) {
    const ang = angles[i];
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    let minT = maxRadius;

    for (let j = 0; j < segments.length; j++) {
      const t = raySegmentIntersect(ox, oy, dx, dy, segments[j]);
      if (t !== null && t < minT) {
        minT = t;
      }
    }

    pts.push({
      x: ox + dx * minT,
      y: oy + dy * minT,
    });
  }

  return pts;
}

export function assignRoles(
  playerIds: string[],
  settings: GameSettings,
  rng: () => number = Math.random
): Record<string, PlayerRole> {
  const shuffled = [...playerIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const maxImpostors = Math.max(1, Math.min(settings.impostorCount, Math.floor((shuffled.length - 1) / 2) || 1));
  const roles: Record<string, PlayerRole> = {};

  for (let i = 0; i < shuffled.length; i++) {
    if (i < maxImpostors) {
      roles[shuffled[i]] = 'IMPOSTOR';
    } else {
      roles[shuffled[i]] = 'CREWMATE';
    }
  }

  const crewPool = shuffled.slice(maxImpostors);
  let cursor = 0;
  if (settings.enableSheriff && cursor < crewPool.length) {
    roles[crewPool[cursor++]] = 'SHERIFF';
  }
  if (settings.enableEngineer && cursor < crewPool.length) {
    roles[crewPool[cursor++]] = 'ENGINEER';
  }
  if (settings.enableScientist && cursor < crewPool.length) {
    roles[crewPool[cursor++]] = 'SCIENTIST';
  }

  return roles;
}

export function isImpostorRole(role: PlayerRole): boolean {
  return role === 'IMPOSTOR';
}

export function canPlayerKill(
  killer: PlayerState,
  target: PlayerState
): boolean {
  if (!killer.alive || !target.alive) return false;
  if (killer.id === target.id) return false;
  if (killer.inVentId !== null || target.inVentId !== null) return false;
  if (killer.killCooldownRemaining > 0) return false;

  if (killer.role === 'IMPOSTOR') {
    if (target.role === 'IMPOSTOR') return false;
  } else if (killer.role === 'SHERIFF') {
    // Sheriff can shoot anyone, misfire handled on resolution
  } else {
    return false;
  }

  return distSq(killer.x, killer.y, target.x, target.y) <= KILL_RANGE * KILL_RANGE;
}

export function resolveKillAction(
  killer: PlayerState,
  target: PlayerState
): { killerDies: boolean; targetDies: boolean } {
  if (killer.role === 'SHERIFF') {
    if (target.role === 'IMPOSTOR') {
      return { killerDies: false, targetDies: true };
    }
    // Sheriff misfires on innocent crewmate: Sheriff dies instead!
    return { killerDies: true, targetDies: false };
  }
  return { killerDies: false, targetDies: true };
}

export function findNearestReportableBody(
  player: PlayerState,
  bodies: DeadBody[]
): DeadBody | null {
  if (!player.alive) return null;
  let best: DeadBody | null = null;
  let bestD2 = REPORT_RANGE * REPORT_RANGE;
  for (const body of bodies) {
    if (body.reported) continue;
    const d2 = distSq(player.x, player.y, body.x, body.y);
    if (d2 <= bestD2) {
      bestD2 = d2;
      best = body;
    }
  }
  return best;
}

export function tallyVotes(
  votes: Record<string, string | 'SKIP'>,
  players: PlayerState[]
): EjectionInfo {
  const counts: Record<string, number> = {};
  let skipCount = 0;

  for (const [, choice] of Object.entries(votes)) {
    if (choice === 'SKIP') {
      skipCount++;
    } else {
      counts[choice] = (counts[choice] || 0) + 1;
    }
  }

  let topTarget: string | null = null;
  let topCount = 0;
  let tied = false;

  for (const [targetId, count] of Object.entries(counts)) {
    if (count > topCount) {
      topCount = count;
      topTarget = targetId;
      tied = false;
    } else if (count === topCount) {
      tied = true;
    }
  }

  const aliveImpostorsBefore = players.filter((p) => p.alive && p.role === 'IMPOSTOR').length;

  if (topCount === 0 || skipCount >= topCount || tied || !topTarget) {
    return {
      ejectedPlayerId: null,
      ejectedName: null,
      ejectedColorId: null,
      ejectedRole: null,
      reason: skipCount >= topCount && topCount > 0 ? 'SKIPPED' : topCount === 0 ? 'SKIPPED' : 'TIED',
      impostorsRemaining: aliveImpostorsBefore,
    };
  }

  const target = players.find((p) => p.id === topTarget);
  if (!target) {
    return {
      ejectedPlayerId: null,
      ejectedName: null,
      ejectedColorId: null,
      ejectedRole: null,
      reason: 'SKIPPED',
      impostorsRemaining: aliveImpostorsBefore,
    };
  }

  const remaining =
    target.role === 'IMPOSTOR' ? Math.max(0, aliveImpostorsBefore - 1) : aliveImpostorsBefore;

  return {
    ejectedPlayerId: target.id,
    ejectedName: target.name,
    ejectedColorId: target.colorId,
    ejectedRole: target.role,
    reason: 'EJECTED',
    impostorsRemaining: remaining,
  };
}

export function calculateTaskProgress(players: PlayerState[]): {
  completed: number;
  total: number;
} {
  let completed = 0;
  let total = 0;
  for (const p of players) {
    if (p.role === 'IMPOSTOR') continue;
    for (const t of p.tasks) {
      total++;
      if (t.completed) completed++;
    }
  }
  return { completed, total };
}

export function checkWinCondition(
  players: PlayerState[],
  oxygenTimedOut: boolean
): { winner: 'CREWMATES' | 'IMPOSTORS'; reason: string } | null {
  if (oxygenTimedOut) {
    return { winner: 'IMPOSTORS', reason: 'Life support oxygen depleted.' };
  }

  const aliveImpostors = players.filter((p) => p.alive && p.role === 'IMPOSTOR').length;
  const aliveCrew = players.filter((p) => p.alive && p.role !== 'IMPOSTOR').length;

  if (aliveImpostors === 0 && players.length > 0) {
    return { winner: 'CREWMATES', reason: 'All impostors were neutralized.' };
  }

  if (aliveImpostors >= aliveCrew && aliveImpostors > 0) {
    return { winner: 'IMPOSTORS', reason: 'Impostors achieved crew parity.' };
  }

  const { completed, total } = calculateTaskProgress(players);
  if (total > 0 && completed >= total) {
    return { winner: 'CREWMATES', reason: 'All station tasks completed.' };
  }

  return null;
}

export function getFloorStyleAt(
  map: GameMap,
  x: number,
  y: number
): GameMap['rooms'][number]['floorStyle'] {
  for (let i = 0; i < map.rooms.length; i++) {
    const r = map.rooms[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      return r.floorStyle;
    }
  }
  return 'metal';
}

export function applyMovementPhysics(
  vx: number,
  vy: number,
  ix: number,
  iy: number,
  maxSpeed: number,
  floorStyle: GameMap['rooms'][number]['floorStyle'],
  dt: number
): { vx: number; vy: number } {
  const isIce = floorStyle === 'ice';
  const isSnow = floorStyle === 'snow';
  const accel = isIce ? 6.2 : isSnow ? 10.5 : 18.0;
  const friction = isIce ? 3.2 : isSnow ? 8.5 : 16.0;

  const mag = Math.hypot(ix, iy);
  if (mag > 0.06) {
    const norm = mag > 1 ? 1 / mag : 1;
    const targetVx = ix * norm * maxSpeed;
    const targetVy = iy * norm * maxSpeed;
    const blend = Math.min(1, accel * dt);
    return {
      vx: vx + (targetVx - vx) * blend,
      vy: vy + (targetVy - vy) * blend,
    };
  }

  const damp = Math.max(0, 1 - friction * dt);
  const nextVx = Math.abs(vx * damp) < 3 ? 0 : vx * damp;
  const nextVy = Math.abs(vy * damp) < 3 ? 0 : vy * damp;
  return { vx: nextVx, vy: nextVy };
}

export function applySoftPlayerSeparation(
  x: number,
  y: number,
  localId: string,
  players: ReadonlyArray<Pick<PlayerState, 'id' | 'x' | 'y' | 'alive' | 'inVentId'>>,
  minDist = PLAYER_RADIUS * 1.85
): { x: number; y: number } {
  let ox = x;
  let oy = y;
  const minD2 = minDist * minDist;
  for (let i = 0; i < players.length; i++) {
    const other = players[i];
    if (other.id === localId || !other.alive || other.inVentId !== null) continue;
    const dx = ox - other.x;
    const dy = oy - other.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > 0.001 && d2 < minD2) {
      const d = Math.sqrt(d2);
      const push = (minDist - d) * 0.35;
      ox += (dx / d) * push;
      oy += (dy / d) * push;
    }
  }
  return { x: ox, y: oy };
}

export function getRoomNameAt(map: GameMap, x: number, y: number): string {
  for (const room of map.rooms) {
    if (x >= room.x && x <= room.x + room.w && y >= room.y && y <= room.y + room.h) {
      return room.name;
    }
  }
  return 'Corridor';
}

export function getRoomPlayerCounts(
  map: GameMap,
  players: ReadonlyArray<Pick<PlayerState, 'x' | 'y' | 'alive' | 'inVentId'>>
): Array<{ roomId: string; roomName: string; accent: string; count: number }> {
  return map.rooms.map((room) => {
    let count = 0;
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (!p.alive || p.inVentId !== null) continue;
      if (p.x >= room.x && p.x <= room.x + room.w && p.y >= room.y && p.y <= room.y + room.h) {
        count++;
      }
    }
    return {
      roomId: room.id,
      roomName: room.name,
      accent: room.accent,
      count,
    };
  });
}
