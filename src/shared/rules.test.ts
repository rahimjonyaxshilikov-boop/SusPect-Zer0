import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignRoles,
  calculateTaskProgress,
  canPlayerKill,
  checkWinCondition,
  computeVisibilityPolygon,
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

test('All 3 maps have clear spawn centers not inside solid walls', () => {
  for (const map of Object.values(MAPS)) {
    const resolved = resolveCircleRectCollision(map.spawnCenter.x, map.spawnCenter.y, 18, map.walls);
    assert.equal(resolved.x, map.spawnCenter.x, `${map.id} spawnCenter X collides with wall`);
    assert.equal(resolved.y, map.spawnCenter.y, `${map.id} spawnCenter Y collides with wall`);
  }
});
