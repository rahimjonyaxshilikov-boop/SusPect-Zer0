import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignRoles,
  calculateTaskProgress,
  canPlayerKill,
  checkWinCondition,
  computeVisibilityPolygon,
  getRoomPlayerCounts,
  getVisionOccludingRects,
  isDoorOpen,
  resolveCircleRectCollision,
  resolveKillAction,
  tallyVotes,
} from './rules';
import { MAPS } from './maps';
import { DEFAULT_SETTINGS, type PlayerState } from './types';

function makePlayer(overrides: Partial<PlayerState>): PlayerState {
  return {
    id: 'p1',
    name: 'Agent',
    colorId: 'crimson',
    hatId: 'none',
    skinId: 'standard',
    x: 100,
    y: 100,
    vx: 0,
    vy: 0,
    facing: 1,
    alive: true,
    role: 'CREWMATE',
    isHost: false,
    isBot: false,
    connected: true,
    inVentId: null,
    killCooldownRemaining: 0,
    emergencyUsed: false,
    hasVoted: false,
    tasks: [],
    vitalsPulse: 72,
    ...overrides,
  };
}

test('resolveCircleRectCollision slides circle outside solid wall', () => {
  const wall = { x: 200, y: 100, w: 100, h: 100 };
  const resolved = resolveCircleRectCollision(192, 150, 18, [wall]);
  assert.ok(resolved.x <= 200 - 18 + 0.01, `Expected x <= 182, got ${resolved.x}`);
  assert.equal(resolved.y, 150);
});

test('computeVisibilityPolygon casts rays and clips on nearby wall', () => {
  const wall = { x: 100, y: -50, w: 20, h: 100 };
  const poly = computeVisibilityPolygon(0, 0, 300, [wall]);
  assert.ok(poly.length >= 72);
  // Ray along +x (angle 0) must stop at wall x=100 instead of 300
  const eastPoint = poly.find((pt) => Math.abs(pt.y) < 1 && pt.x > 0);
  assert.ok(eastPoint, 'Expected east ray point');
  assert.ok(eastPoint.x <= 100.5, `Expected wall occlusion at x=100, got ${eastPoint.x}`);
});

test('assignRoles assigns requested impostors and advanced roles', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const roles = assignRoles(ids, { ...DEFAULT_SETTINGS, impostorCount: 2 }, () => 0.42);
  const values = Object.values(roles);
  assert.equal(values.filter((r) => r === 'IMPOSTOR').length, 2);
  assert.equal(values.filter((r) => r === 'SHERIFF').length, 1);
  assert.equal(values.filter((r) => r === 'ENGINEER').length, 1);
  assert.equal(values.filter((r) => r === 'SCIENTIST').length, 1);
});

test('Sheriff misfires on innocent crewmate and dies instead', () => {
  const sheriff = makePlayer({ id: 's', role: 'SHERIFF', x: 100, y: 100 });
  const crew = makePlayer({ id: 'c', role: 'CREWMATE', x: 140, y: 100 });
  const imp = makePlayer({ id: 'i', role: 'IMPOSTOR', x: 140, y: 100 });

  assert.equal(canPlayerKill(sheriff, crew), true);
  assert.deepEqual(resolveKillAction(sheriff, crew), { killerDies: true, targetDies: false });
  assert.deepEqual(resolveKillAction(sheriff, imp), { killerDies: false, targetDies: true });
});

test('tallyVotes ejects strict plurality and handles ties/skips', () => {
  const players = [
    makePlayer({ id: 'p1', name: 'Red', role: 'IMPOSTOR' }),
    makePlayer({ id: 'p2', name: 'Blue', role: 'CREWMATE' }),
    makePlayer({ id: 'p3', name: 'Green', role: 'CREWMATE' }),
    makePlayer({ id: 'p4', name: 'Gold', role: 'CREWMATE' }),
  ];

  const ejectRes = tallyVotes({ p2: 'p1', p3: 'p1', p4: 'SKIP' }, players);
  assert.equal(ejectRes.reason, 'EJECTED');
  assert.equal(ejectRes.ejectedPlayerId, 'p1');
  assert.equal(ejectRes.impostorsRemaining, 0);

  const tieRes = tallyVotes({ p1: 'p2', p2: 'p1', p3: 'SKIP' }, players);
  assert.equal(tieRes.ejectedPlayerId, null);
  assert.ok(tieRes.reason === 'TIED' || tieRes.reason === 'SKIPPED');
});

test('checkWinCondition detects crew task victory, impostor elimination, parity, and O2 loss', () => {
  const crewWinByElim = [
    makePlayer({ id: 'p1', role: 'IMPOSTOR', alive: false }),
    makePlayer({ id: 'p2', role: 'CREWMATE', alive: true }),
    makePlayer({ id: 'p3', role: 'CREWMATE', alive: true }),
  ];
  assert.equal(checkWinCondition(crewWinByElim, false)?.winner, 'CREWMATES');

  const impWinByParity = [
    makePlayer({ id: 'p1', role: 'IMPOSTOR', alive: true }),
    makePlayer({ id: 'p2', role: 'CREWMATE', alive: true }),
    makePlayer({ id: 'p3', role: 'CREWMATE', alive: false }),
  ];
  assert.equal(checkWinCondition(impWinByParity, false)?.winner, 'IMPOSTORS');

  const crewTaskDone = [
    makePlayer({ id: 'p1', role: 'IMPOSTOR', alive: true }),
    makePlayer({
      id: 'p2',
      role: 'CREWMATE',
      alive: true,
      tasks: [
        { id: 't1', stationId: 's1', kind: 'WIRING', title: 'Wire', roomName: 'Admin', x: 0, y: 0, completed: true },
      ],
    }),
    makePlayer({
      id: 'p3',
      role: 'CREWMATE',
      alive: true,
      tasks: [
        { id: 't2', stationId: 's2', kind: 'FUEL', title: 'Fuel', roomName: 'Engine', x: 0, y: 0, completed: true },
      ],
    }),
  ];
  assert.deepEqual(calculateTaskProgress(crewTaskDone), { completed: 2, total: 2 });
  assert.equal(checkWinCondition(crewTaskDone, false)?.winner, 'CREWMATES');
  assert.equal(checkWinCondition(crewTaskDone, true)?.winner, 'IMPOSTORS');
});

test('Doors auto-open for nearby alive players and occlude vision when closed or locked', () => {
  const map = MAPS.skeld;
  const door = map.doors[0];
  const doorCx = door.rect.x + door.rect.w * 0.5;
  const doorCy = door.rect.y + door.rect.h * 0.5;
  const now = 10_000;

  const farPlayer = makePlayer({ id: 'far', x: doorCx + 500, y: doorCy + 500, alive: true });
  assert.equal(isDoorOpen(door, {}, [farPlayer], now), false);

  const nearPlayer = makePlayer({ id: 'near', x: doorCx, y: doorCy + 60, alive: true });
  assert.equal(isDoorOpen(door, {}, [nearPlayer], now), true);

  // Locked door stays shut even when player stands beside it
  const lockedDoors = { [door.id]: now + 8000 };
  assert.equal(isDoorOpen(door, lockedDoors, [nearPlayer], now), false);

  const occludingClosed = getVisionOccludingRects(map, {}, [farPlayer], now);
  const occludingOpen = getVisionOccludingRects(map, {}, [nearPlayer], now);
  assert.equal(occludingClosed.length, map.walls.length + map.doors.length);
  assert.ok(occludingOpen.length < occludingClosed.length);
});

test('getRoomPlayerCounts counts alive visible players inside each room', () => {
  const map = MAPS.skeld;
  const caf = map.rooms.find((r) => r.id === 'cafeteria')!;
  const players = [
    makePlayer({ id: 'p1', x: caf.x + 80, y: caf.y + 80, alive: true }),
    makePlayer({ id: 'p2', x: caf.x + 120, y: caf.y + 120, alive: false }),
    makePlayer({ id: 'p3', x: caf.x + 140, y: caf.y + 140, alive: true, inVentId: 'v_sk_caf' }),
  ];
  const counts = getRoomPlayerCounts(map, players);
  const cafEntry = counts.find((c) => c.roomId === 'cafeteria');
  assert.equal(cafEntry?.count, 1);
});

test('All 3 maps have clear spawns, interactive points, tasks, vents, and sabotage nodes with zero wall overlaps', () => {
  for (const map of Object.values(MAPS)) {
    assert.ok(map.doors.length >= 7, `${map.id} should have enclosed doorway doors`);
    assert.ok(map.rooms.every((r) => r.w >= 160 && r.h >= 160), `${map.id} rooms must be navigable`);

    const wallCheck = (label: string, pt: { x: number; y: number }, r = 18) => {
      const resolved = resolveCircleRectCollision(pt.x, pt.y, r, map.walls);
      assert.equal(resolved.x, pt.x, `${map.id} ${label} X (${pt.x}) overlaps a wall (pushed to ${resolved.x})`);
      assert.equal(resolved.y, pt.y, `${map.id} ${label} Y (${pt.y}) overlaps a wall (pushed to ${resolved.y})`);
    };

    wallCheck('spawnCenter', map.spawnCenter, 18);
    wallCheck('meetingButton', map.meetingButton, 18);
    wallCheck('securityTerminal', map.securityTerminal, 18);
    wallCheck('adminTable', map.adminTable, 18);

    for (const task of map.tasks) {
      wallCheck(`task:${task.id}`, task, 18);
    }
    for (const vent of map.vents) {
      wallCheck(`vent:${vent.id}`, vent, 18);
    }
    for (const tp of map.teleporters) {
      wallCheck(`teleporter:${tp.id}`, tp, 18);
    }
    for (const node of map.sabotageNodes) {
      wallCheck(`sabotage:${node.id}`, node, 18);
    }
  }
});

