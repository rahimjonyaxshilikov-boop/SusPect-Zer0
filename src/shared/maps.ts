import type { MapId, TaskKind } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RoomZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  floorStyle: 'metal' | 'tile' | 'grid' | 'cyber' | 'ice' | 'snow' | 'reactor';
  accent: string;
}

export interface TaskStation {
  id: string;
  kind: TaskKind;
  title: string;
  roomName: string;
  x: number;
  y: number;
}

export interface VentNode {
  id: string;
  groupId: string;
  x: number;
  y: number;
  label: string;
}

export interface TeleporterPad {
  id: string;
  targetId: string;
  x: number;
  y: number;
  label: string;
  color: string;
}

export interface SecurityCamera {
  id: string;
  label: string;
  x: number;
  y: number;
  lookAngle: number;
}

export interface MapDoor {
  id: string;
  roomName: string;
  rect: Rect;
  orientation: 'H' | 'V';
}

export interface SabotageNode {
  id: string;
  sabotage: 'LIGHTS' | 'COMMS' | 'OXYGEN';
  label: string;
  x: number;
  y: number;
}

export interface MapProp {
  kind:
    | 'table'
    | 'console'
    | 'crate'
    | 'reactor_core'
    | 'med_scanner'
    | 'server_rack'
    | 'cryo_pod'
    | 'ice_crystal'
    | 'admin_table';
  x: number;
  y: number;
  w: number;
  h: number;
  solid?: boolean;
}

export interface GameMap {
  id: MapId;
  name: string;
  subtitle: string;
  themeColor: string;
  width: number;
  height: number;
  spawnCenter: { x: number; y: number };
  meetingButton: { x: number; y: number };
  securityTerminal: { x: number; y: number };
  adminTable: { x: number; y: number };
  rooms: RoomZone[];
  walls: Rect[];
  doors: MapDoor[];
  tasks: TaskStation[];
  vents: VentNode[];
  teleporters: TeleporterPad[];
  cameras: SecurityCamera[];
  sabotageNodes: SabotageNode[];
  props: MapProp[];
  hasSnowstorm?: boolean;
}

interface DoorOpening {
  side: 'N' | 'S' | 'W' | 'E';
  offset: number; // distance from room top-left corner along the edge
  size: number; // >= 130px so movement is always spacious
  doorId?: string;
  doorLabel?: string;
}

const WALL_T = 26;

/**
 * Automatically builds 4-sided perimeter walls around a room leaving clean doorways,
 * and registers interactive sliding bulkhead doors inside each doorway.
 */
function encloseRoom(
  room: RoomZone,
  openings: DoorOpening[],
  wallsOut: Rect[],
  doorsOut: MapDoor[]
): void {
  const { x, y, w, h } = room;

  const buildHorizontalEdge = (edgeY: number, side: 'N' | 'S') => {
    const gaps = openings
      .filter((o) => o.side === side)
      .sort((a, b) => a.offset - b.offset);
    let cursor = 0;
    for (const gap of gaps) {
      const gapStart = Math.max(cursor, gap.offset);
      const gapEnd = Math.min(w, gapStart + gap.size);
      if (gapStart > cursor) {
        wallsOut.push({ x: x + cursor, y: edgeY, w: gapStart - cursor, h: WALL_T });
      }
      if (gap.doorId) {
        doorsOut.push({
          id: gap.doorId,
          roomName: gap.doorLabel || room.name,
          rect: { x: x + gapStart, y: edgeY, w: gapEnd - gapStart, h: WALL_T },
          orientation: 'H',
        });
      }
      cursor = gapEnd;
    }
    if (cursor < w) {
      wallsOut.push({ x: x + cursor, y: edgeY, w: w - cursor, h: WALL_T });
    }
  };

  const buildVerticalEdge = (edgeX: number, side: 'W' | 'E') => {
    const gaps = openings
      .filter((o) => o.side === side)
      .sort((a, b) => a.offset - b.offset);
    let cursor = WALL_T;
    const limit = h - WALL_T;
    for (const gap of gaps) {
      const gapStart = Math.max(cursor, gap.offset);
      const gapEnd = Math.min(limit, gapStart + gap.size);
      if (gapStart > cursor) {
        wallsOut.push({ x: edgeX, y: y + cursor, w: WALL_T, h: gapStart - cursor });
      }
      if (gap.doorId) {
        doorsOut.push({
          id: gap.doorId,
          roomName: gap.doorLabel || room.name,
          rect: { x: edgeX, y: y + gapStart, w: WALL_T, h: gapEnd - gapStart },
          orientation: 'V',
        });
      }
      cursor = gapEnd;
    }
    if (cursor < limit) {
      wallsOut.push({ x: edgeX, y: y + cursor, w: WALL_T, h: limit - cursor });
    }
  };

  buildHorizontalEdge(y, 'N');
  buildHorizontalEdge(y + h - WALL_T, 'S');
  buildVerticalEdge(x, 'W');
  buildVerticalEdge(x + w - WALL_T, 'E');
}

function buildMap1Skeld(): GameMap {
  const rooms: RoomZone[] = [
    { id: 'cafeteria', name: 'Cafeteria', x: 960, y: 180, w: 480, h: 420, floorStyle: 'tile', accent: '#38bdf8' },
    { id: 'upper_engine', name: 'Upper Engine', x: 180, y: 180, w: 380, h: 320, floorStyle: 'metal', accent: '#f59e0b' },
    { id: 'reactor', name: 'Reactor', x: 140, y: 600, w: 280, h: 400, floorStyle: 'reactor', accent: '#ef4444' },
    { id: 'security', name: 'Security', x: 520, y: 660, w: 240, h: 260, floorStyle: 'grid', accent: '#a855f7' },
    { id: 'lower_engine', name: 'Lower Engine', x: 180, y: 1100, w: 380, h: 320, floorStyle: 'metal', accent: '#f59e0b' },
    { id: 'medbay', name: 'MedBay', x: 700, y: 360, w: 210, h: 250, floorStyle: 'tile', accent: '#10b981' },
    { id: 'electrical', name: 'Electrical', x: 760, y: 980, w: 240, h: 280, floorStyle: 'grid', accent: '#eab308' },
    { id: 'storage', name: 'Storage', x: 1050, y: 980, w: 320, h: 420, floorStyle: 'metal', accent: '#94a3b8' },
    { id: 'admin', name: 'Admin', x: 1460, y: 740, w: 280, h: 260, floorStyle: 'grid', accent: '#22c55e' },
    { id: 'weapons', name: 'Weapons', x: 1620, y: 180, w: 360, h: 320, floorStyle: 'metal', accent: '#f97316' },
    { id: 'o2', name: 'O2 Chamber', x: 1520, y: 540, w: 220, h: 160, floorStyle: 'tile', accent: '#06b6d4' },
    { id: 'navigation', name: 'Navigation', x: 1960, y: 620, w: 300, h: 360, floorStyle: 'grid', accent: '#3b82f6' },
    { id: 'shields', name: 'Shields', x: 1700, y: 1100, w: 340, h: 300, floorStyle: 'metal', accent: '#06b6d4' },
    { id: 'comms', name: 'Communications', x: 1420, y: 1140, w: 230, h: 260, floorStyle: 'grid', accent: '#ec4899' },
  ];

  const walls: Rect[] = [
    // Outer station hull
    { x: 80, y: 120, w: 2240, h: 32 },
    { x: 80, y: 1448, w: 2240, h: 32 },
    { x: 80, y: 152, w: 32, h: 1296 },
    { x: 2288, y: 152, w: 32, h: 1296 },
  ];
  const doors: MapDoor[] = [];

  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));

  encloseRoom(byId.cafeteria, [
    { side: 'W', offset: 140, size: 140, doorId: 'sk_caf_w', doorLabel: 'Cafeteria West' },
    { side: 'E', offset: 140, size: 140, doorId: 'sk_caf_e', doorLabel: 'Cafeteria East' },
    { side: 'S', offset: 160, size: 160, doorId: 'sk_caf_s', doorLabel: 'Cafeteria South' },
  ], walls, doors);

  encloseRoom(byId.upper_engine, [
    { side: 'E', offset: 90, size: 140, doorId: 'sk_ueng_e', doorLabel: 'Upper Engine' },
    { side: 'S', offset: 120, size: 140, doorId: 'sk_ueng_s', doorLabel: 'Reactor North' },
  ], walls, doors);

  encloseRoom(byId.reactor, [
    { side: 'E', offset: 130, size: 140, doorId: 'sk_reac_e', doorLabel: 'Reactor Core' },
  ], walls, doors);

  encloseRoom(byId.security, [
    { side: 'W', offset: 60, size: 140, doorId: 'sk_sec_w', doorLabel: 'Security West' },
    { side: 'E', offset: 60, size: 140, doorId: 'sk_sec_e', doorLabel: 'Security East' },
  ], walls, doors);

  encloseRoom(byId.lower_engine, [
    { side: 'N', offset: 120, size: 140 },
    { side: 'E', offset: 90, size: 140, doorId: 'sk_leng_e', doorLabel: 'Lower Engine' },
  ], walls, doors);

  encloseRoom(byId.medbay, [
    { side: 'N', offset: 40, size: 130, doorId: 'sk_med_n', doorLabel: 'MedBay Door' },
  ], walls, doors);

  encloseRoom(byId.electrical, [
    { side: 'S', offset: 50, size: 140, doorId: 'sk_elec_s', doorLabel: 'Electrical' },
  ], walls, doors);

  encloseRoom(byId.storage, [
    { side: 'N', offset: 90, size: 140, doorId: 'sk_stor_n', doorLabel: 'Storage North' },
    { side: 'W', offset: 140, size: 140 },
    { side: 'E', offset: 140, size: 140 },
  ], walls, doors);

  encloseRoom(byId.admin, [
    { side: 'W', offset: 60, size: 140, doorId: 'sk_adm_w', doorLabel: 'Admin West' },
  ], walls, doors);

  encloseRoom(byId.weapons, [
    { side: 'W', offset: 90, size: 140, doorId: 'sk_wep_w', doorLabel: 'Weapons' },
    { side: 'S', offset: 110, size: 140 },
  ], walls, doors);

  encloseRoom(byId.o2, [
    { side: 'E', offset: 28, size: 108, doorId: 'sk_o2_e', doorLabel: 'O2 Chamber' },
  ], walls, doors);

  encloseRoom(byId.navigation, [
    { side: 'W', offset: 110, size: 140, doorId: 'sk_nav_w', doorLabel: 'Navigation' },
  ], walls, doors);

  encloseRoom(byId.shields, [
    { side: 'N', offset: 100, size: 140, doorId: 'sk_shd_n', doorLabel: 'Shields' },
    { side: 'W', offset: 80, size: 140 },
  ], walls, doors);

  encloseRoom(byId.comms, [
    { side: 'N', offset: 45, size: 140, doorId: 'sk_com_n', doorLabel: 'Comms' },
  ], walls, doors);

  return {
    id: 'skeld',
    name: 'The Skeld Reborn',
    subtitle: 'Enclosed orbital cruiser with 14 walled sectors, sliding airlocks & admin radar',
    themeColor: '#38bdf8',
    width: 2400,
    height: 1600,
    spawnCenter: { x: 1200, y: 495 },
    meetingButton: { x: 1200, y: 390 },
    securityTerminal: { x: 640, y: 790 },
    adminTable: { x: 1610, y: 860 },
    rooms,
    walls,
    doors,
    tasks: [
      { id: 't_sk_wiring1', kind: 'WIRING', title: 'Fix Wiring', roomName: 'Electrical', x: 870, y: 1080 },
      { id: 't_sk_wiring2', kind: 'WIRING', title: 'Fix Wiring', roomName: 'Storage', x: 1210, y: 1280 },
      { id: 't_sk_card', kind: 'SWIPE_CARD', title: 'Swipe Admin Card', roomName: 'Admin', x: 1580, y: 795 },
      { id: 't_sk_download', kind: 'DOWNLOAD', title: 'Download Data', roomName: 'Communications', x: 1535, y: 1270 },
      { id: 't_sk_asteroids', kind: 'ASTEROIDS', title: 'Clear Asteroids', roomName: 'Weapons', x: 1800, y: 340 },
      { id: 't_sk_reactor', kind: 'REACTOR_SIMON', title: 'Start Reactor', roomName: 'Reactor', x: 325, y: 800 },
      { id: 't_sk_fuel1', kind: 'FUEL', title: 'Fuel Upper Engine', roomName: 'Upper Engine', x: 350, y: 330 },
      { id: 't_sk_fuel2', kind: 'FUEL', title: 'Fuel Lower Engine', roomName: 'Lower Engine', x: 350, y: 1270 },
      { id: 't_sk_medscan', kind: 'BIO_SCAN', title: 'Submit Bio-Scan', roomName: 'MedBay', x: 805, y: 490 },
      { id: 't_sk_trash', kind: 'EJECT_TRASH', title: 'Empty O2 Chute', roomName: 'O2 Chamber', x: 1610, y: 620 },
      { id: 't_sk_nav', kind: 'ASTEROIDS', title: 'Chart Course', roomName: 'Navigation', x: 2120, y: 800 },
    ],
    vents: [
      { id: 'v_sk_med', groupId: 'west', x: 755, y: 550, label: 'MedBay' },
      { id: 'v_sk_elec', groupId: 'west', x: 935, y: 1050, label: 'Electrical' },
      { id: 'v_sk_sec', groupId: 'west', x: 580, y: 720, label: 'Security' },
      { id: 'v_sk_caf', groupId: 'east', x: 1360, y: 250, label: 'Cafeteria' },
      { id: 'v_sk_admin', groupId: 'east', x: 1660, y: 940, label: 'Admin' },
      { id: 'v_sk_nav', groupId: 'east', x: 2180, y: 690, label: 'Navigation' },
    ],
    teleporters: [],
    cameras: [
      { id: 'cam_sk_1', label: 'Cafeteria West Hall', x: 930, y: 630, lookAngle: 2.6 },
      { id: 'cam_sk_2', label: 'Reactor Junction', x: 460, y: 780, lookAngle: 3.14 },
      { id: 'cam_sk_3', label: 'Admin Crossway', x: 1410, y: 740, lookAngle: 2.3 },
      { id: 'cam_sk_4', label: 'Navigation Hall', x: 1900, y: 780, lookAngle: 0 },
    ],
    sabotageNodes: [
      { id: 'sab_sk_lights', sabotage: 'LIGHTS', label: 'Breaker Panel', x: 820, y: 1040 },
      { id: 'sab_sk_comms', sabotage: 'COMMS', label: 'Comms Array', x: 1580, y: 1320 },
      { id: 'sab_sk_o2_a', sabotage: 'OXYGEN', label: 'O2 Filter', x: 1580, y: 600 },
      { id: 'sab_sk_o2_b', sabotage: 'OXYGEN', label: 'Admin Filter', x: 1530, y: 920 },
    ],
    props: [
      { kind: 'table', x: 1140, y: 330, w: 120, h: 120, solid: true },
      { kind: 'reactor_core', x: 185, y: 745, w: 90, h: 110, solid: true },
      { kind: 'med_scanner', x: 770, y: 455, w: 72, h: 72, solid: false },
      { kind: 'crate', x: 1120, y: 1090, w: 68, h: 68, solid: true },
      { kind: 'crate', x: 1230, y: 1180, w: 64, h: 64, solid: true },
      { kind: 'console', x: 600, y: 770, w: 80, h: 42, solid: true },
      { kind: 'admin_table', x: 1565, y: 840, w: 90, h: 46, solid: true },
      { kind: 'console', x: 1750, y: 245, w: 90, h: 46, solid: true },
    ],
  };
}

function buildMap2Cyber(): GameMap {
  const rooms: RoomZone[] = [
    { id: 'neon_hub', name: 'Neon Hub', x: 940, y: 560, w: 520, h: 440, floorStyle: 'cyber', accent: '#a855f7' },
    { id: 'data_vault', name: 'Data Vault', x: 220, y: 200, w: 480, h: 380, floorStyle: 'grid', accent: '#38bdf8' },
    { id: 'cryo_bay', name: 'Cryo Bay', x: 220, y: 980, w: 480, h: 380, floorStyle: 'cyber', accent: '#06b6d4' },
    { id: 'quantum_lab', name: 'Quantum Lab', x: 1700, y: 200, w: 480, h: 380, floorStyle: 'cyber', accent: '#ec4899' },
    { id: 'laser_array', name: 'Laser Array', x: 1700, y: 980, w: 480, h: 380, floorStyle: 'reactor', accent: '#f43f5e' },
    { id: 'obs_deck', name: 'Observation Deck', x: 950, y: 180, w: 500, h: 240, floorStyle: 'tile', accent: '#818cf8' },
    { id: 'dock_alpha', name: 'Dock Alpha', x: 950, y: 1120, w: 500, h: 280, floorStyle: 'metal', accent: '#22d3ee' },
  ];

  const walls: Rect[] = [
    { x: 80, y: 120, w: 2240, h: 32 },
    { x: 80, y: 1448, w: 2240, h: 32 },
    { x: 80, y: 152, w: 32, h: 1296 },
    { x: 2288, y: 152, w: 32, h: 1296 },
    // Mid-corridor structural blast dividers
    { x: 240, y: 760, w: 280, h: 32 },
    { x: 1880, y: 760, w: 280, h: 32 },
  ];
  const doors: MapDoor[] = [];
  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));

  encloseRoom(byId.neon_hub, [
    { side: 'N', offset: 185, size: 150, doorId: 'cy_hub_n', doorLabel: 'Hub North Gate' },
    { side: 'S', offset: 185, size: 150, doorId: 'cy_hub_s', doorLabel: 'Hub South Gate' },
    { side: 'W', offset: 145, size: 150, doorId: 'cy_hub_w', doorLabel: 'Hub West Laser' },
    { side: 'E', offset: 145, size: 150, doorId: 'cy_hub_e', doorLabel: 'Hub East Laser' },
  ], walls, doors);

  encloseRoom(byId.data_vault, [
    { side: 'E', offset: 120, size: 140, doorId: 'cy_vault_e', doorLabel: 'Data Vault East' },
    { side: 'S', offset: 170, size: 140, doorId: 'cy_vault_s', doorLabel: 'Data Vault South' },
  ], walls, doors);

  encloseRoom(byId.cryo_bay, [
    { side: 'N', offset: 170, size: 140, doorId: 'cy_cryo_n', doorLabel: 'Cryo North' },
    { side: 'E', offset: 120, size: 140, doorId: 'cy_cryo_e', doorLabel: 'Cryo East' },
  ], walls, doors);

  encloseRoom(byId.quantum_lab, [
    { side: 'W', offset: 120, size: 140, doorId: 'cy_quan_w', doorLabel: 'Quantum West' },
    { side: 'S', offset: 170, size: 140, doorId: 'cy_quan_s', doorLabel: 'Quantum South' },
  ], walls, doors);

  encloseRoom(byId.laser_array, [
    { side: 'N', offset: 170, size: 140, doorId: 'cy_las_n', doorLabel: 'Laser North' },
    { side: 'W', offset: 120, size: 140, doorId: 'cy_las_w', doorLabel: 'Laser West' },
  ], walls, doors);

  encloseRoom(byId.obs_deck, [
    { side: 'S', offset: 175, size: 150, doorId: 'cy_obs_s', doorLabel: 'Observation Gate' },
  ], walls, doors);

  encloseRoom(byId.dock_alpha, [
    { side: 'N', offset: 175, size: 150, doorId: 'cy_dock_n', doorLabel: 'Dock Alpha Gate' },
  ], walls, doors);

  return {
    id: 'cyber',
    name: 'Cyber Station',
    subtitle: 'Neon-lit walled outpost with laser gates, warp pads & biometric cyber bay',
    themeColor: '#a855f7',
    width: 2400,
    height: 1600,
    spawnCenter: { x: 1200, y: 830 },
    meetingButton: { x: 1200, y: 720 },
    securityTerminal: { x: 1180, y: 1200 },
    adminTable: { x: 1050, y: 820 },
    rooms,
    walls,
    doors,
    tasks: [
      { id: 't_cy_wire1', kind: 'WIRING', title: 'Reroute Fiber Grid', roomName: 'Data Vault', x: 560, y: 310 },
      { id: 't_cy_dl1', kind: 'DOWNLOAD', title: 'Sync Neural Core', roomName: 'Data Vault', x: 540, y: 470 },
      { id: 't_cy_fuel', kind: 'FUEL', title: 'Refill Cryo Coolant', roomName: 'Cryo Bay', x: 500, y: 1180 },
      { id: 't_cy_simon', kind: 'REACTOR_SIMON', title: 'Calibrate Quantum Matrix', roomName: 'Quantum Lab', x: 1940, y: 380 },
      { id: 't_cy_bioscan', kind: 'BIO_SCAN', title: 'Quantum Bio-Scan', roomName: 'Quantum Lab', x: 1800, y: 460 },
      { id: 't_cy_ast', kind: 'ASTEROIDS', title: 'Target Orbital Debris', roomName: 'Observation Deck', x: 1200, y: 280 },
      { id: 't_cy_card', kind: 'SWIPE_CARD', title: 'Authorize Dock Gate', roomName: 'Dock Alpha', x: 1060, y: 1290 },
      { id: 't_cy_trash', kind: 'EJECT_TRASH', title: 'Purge Dock Chute', roomName: 'Dock Alpha', x: 1350, y: 1290 },
      { id: 't_cy_wire2', kind: 'WIRING', title: 'Tune Laser Conduit', roomName: 'Laser Array', x: 2040, y: 1100 },
      { id: 't_cy_dl2', kind: 'DOWNLOAD', title: 'Decrypt Telemetry', roomName: 'Neon Hub', x: 1350, y: 660 },
    ],
    vents: [
      { id: 'v_cy_vault', groupId: 'alpha', x: 290, y: 510, label: 'Data Vault' },
      { id: 'v_cy_cryo', groupId: 'alpha', x: 290, y: 1060, label: 'Cryo Bay' },
      { id: 'v_cy_obs', groupId: 'beta', x: 1020, y: 260, label: 'Observation' },
      { id: 'v_cy_quantum', groupId: 'beta', x: 2100, y: 270, label: 'Quantum Lab' },
      { id: 'v_cy_laser', groupId: 'beta', x: 2100, y: 1290, label: 'Laser Array' },
    ],
    teleporters: [
      { id: 'tp_nw', targetId: 'tp_se', x: 615, y: 280, label: 'Warp NW -> SE', color: '#22d3ee' },
      { id: 'tp_se', targetId: 'tp_nw', x: 1785, y: 1280, label: 'Warp SE -> NW', color: '#22d3ee' },
      { id: 'tp_ne', targetId: 'tp_sw', x: 1785, y: 280, label: 'Warp NE -> SW', color: '#ec4899' },
      { id: 'tp_sw', targetId: 'tp_ne', x: 615, y: 1280, label: 'Warp SW -> NE', color: '#ec4899' },
    ],
    cameras: [
      { id: 'cam_cy_1', label: 'North Plaza', x: 1200, y: 490, lookAngle: 1.57 },
      { id: 'cam_cy_2', label: 'West Conduit', x: 760, y: 460, lookAngle: 3.14 },
      { id: 'cam_cy_3', label: 'East Conduit', x: 1620, y: 460, lookAngle: 0 },
      { id: 'cam_cy_4', label: 'South Plaza', x: 1200, y: 1060, lookAngle: -1.57 },
    ],
    sabotageNodes: [
      { id: 'sab_cy_lights', sabotage: 'LIGHTS', label: 'Neon Power Relay', x: 350, y: 1280 },
      { id: 'sab_cy_comms', sabotage: 'COMMS', label: 'Firewall Node', x: 1320, y: 1180 },
      { id: 'sab_cy_o2_a', sabotage: 'OXYGEN', label: 'Life Support West', x: 420, y: 500 },
      { id: 'sab_cy_o2_b', sabotage: 'OXYGEN', label: 'Life Support East', x: 1790, y: 1060 },
    ],
    props: [
      { kind: 'table', x: 1140, y: 660, w: 120, h: 120, solid: true },
      { kind: 'admin_table', x: 1005, y: 800, w: 90, h: 46, solid: true },
      { kind: 'server_rack', x: 300, y: 265, w: 74, h: 100, solid: true },
      { kind: 'server_rack', x: 400, y: 265, w: 74, h: 100, solid: true },
      { kind: 'cryo_pod', x: 320, y: 1100, w: 72, h: 90, solid: true },
      { kind: 'med_scanner', x: 1765, y: 425, w: 70, h: 70, solid: false },
      { kind: 'reactor_core', x: 1900, y: 1150, w: 96, h: 96, solid: true },
      { kind: 'console', x: 1140, y: 1180, w: 80, h: 46, solid: true },
    ],
  };
}

function buildMap3Subzero(): GameMap {
  const rooms: RoomZone[] = [
    { id: 'atrium', name: 'Main Atrium', x: 960, y: 540, w: 480, h: 420, floorStyle: 'tile', accent: '#67e8f9' },
    { id: 'decon', name: 'Decontamination', x: 960, y: 200, w: 480, h: 250, floorStyle: 'grid', accent: '#10b981' },
    { id: 'courtyard', name: 'Snowstorm Courtyard', x: 180, y: 200, w: 660, h: 640, floorStyle: 'snow', accent: '#e0f2fe' },
    { id: 'drill_bay', name: 'Drill Bay', x: 180, y: 940, w: 600, h: 440, floorStyle: 'metal', accent: '#f59e0b' },
    { id: 'ice_tunnel', name: 'Ice Cavern Tunnel', x: 880, y: 1100, w: 640, h: 300, floorStyle: 'ice', accent: '#38bdf8' },
    { id: 'specimen_lab', name: 'Specimen Lab', x: 1580, y: 200, w: 580, h: 460, floorStyle: 'tile', accent: '#22c55e' },
    { id: 'geothermal', name: 'Geothermal Core', x: 1620, y: 820, w: 540, h: 540, floorStyle: 'reactor', accent: '#f97316' },
  ];

  const walls: Rect[] = [
    { x: 80, y: 120, w: 2240, h: 32 },
    { x: 80, y: 1448, w: 2240, h: 32 },
    { x: 80, y: 152, w: 32, h: 1296 },
    { x: 2288, y: 152, w: 32, h: 1296 },
  ];
  const doors: MapDoor[] = [];
  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));

  encloseRoom(byId.atrium, [
    { side: 'N', offset: 170, size: 140, doorId: 'sz_atr_n', doorLabel: 'Decon Airlock' },
    { side: 'S', offset: 170, size: 140, doorId: 'sz_atr_s', doorLabel: 'Tunnel Hatch' },
    { side: 'W', offset: 140, size: 140, doorId: 'sz_atr_w', doorLabel: 'Storm Airlock' },
    { side: 'E', offset: 140, size: 140, doorId: 'sz_atr_e', doorLabel: 'Lab Airlock' },
  ], walls, doors);

  encloseRoom(byId.decon, [
    { side: 'S', offset: 170, size: 140, doorId: 'sz_dec_s', doorLabel: 'Decon Inner' },
    { side: 'W', offset: 55, size: 140, doorId: 'sz_dec_w', doorLabel: 'Courtyard Gate' },
    { side: 'E', offset: 55, size: 140, doorId: 'sz_dec_e', doorLabel: 'Specimen Gate' },
  ], walls, doors);

  encloseRoom(byId.courtyard, [
    { side: 'E', offset: 250, size: 150, doorId: 'sz_crt_e', doorLabel: 'Storm Bulkhead' },
    { side: 'S', offset: 250, size: 150, doorId: 'sz_crt_s', doorLabel: 'Drill Bay Gate' },
  ], walls, doors);

  encloseRoom(byId.drill_bay, [
    { side: 'N', offset: 230, size: 150 },
    { side: 'E', offset: 150, size: 150, doorId: 'sz_drl_e', doorLabel: 'Ice Tunnel West' },
  ], walls, doors);

  encloseRoom(byId.ice_tunnel, [
    { side: 'N', offset: 250, size: 140 },
    { side: 'W', offset: 80, size: 140 },
    { side: 'E', offset: 80, size: 140, doorId: 'sz_tun_e', doorLabel: 'Geothermal Tunnel' },
  ], walls, doors);

  encloseRoom(byId.specimen_lab, [
    { side: 'W', offset: 160, size: 140, doorId: 'sz_spc_w', doorLabel: 'Specimen West' },
    { side: 'S', offset: 220, size: 140, doorId: 'sz_spc_s', doorLabel: 'Geothermal North' },
  ], walls, doors);

  encloseRoom(byId.geothermal, [
    { side: 'N', offset: 200, size: 140 },
    { side: 'W', offset: 200, size: 140, doorId: 'sz_geo_w', doorLabel: 'Core West Door' },
  ], walls, doors);

  return {
    id: 'subzero',
    name: 'Subzero Research Lab',
    subtitle: 'Walled arctic outpost with raging snowstorms, airlocks & ice cavern tunnels',
    themeColor: '#67e8f9',
    width: 2400,
    height: 1600,
    spawnCenter: { x: 1200, y: 800 },
    meetingButton: { x: 1200, y: 700 },
    securityTerminal: { x: 1180, y: 340 },
    adminTable: { x: 1050, y: 830 },
    hasSnowstorm: true,
    rooms,
    walls,
    doors,
    tasks: [
      { id: 't_sz_fuel', kind: 'FUEL', title: 'Refuel Ice Drill', roomName: 'Drill Bay', x: 460, y: 1140 },
      { id: 't_sz_trash', kind: 'EJECT_TRASH', title: 'Clear Drill Hopper', roomName: 'Drill Bay', x: 640, y: 1260 },
      { id: 't_sz_simon', kind: 'REACTOR_SIMON', title: 'Stabilize Geothermal Core', roomName: 'Geothermal Core', x: 2040, y: 1100 },
      { id: 't_sz_wire1', kind: 'WIRING', title: 'Thaw Sensor Conduit', roomName: 'Snowstorm Courtyard', x: 480, y: 380 },
      { id: 't_sz_dl1', kind: 'DOWNLOAD', title: 'Log Weather Telemetry', roomName: 'Decontamination', x: 1330, y: 320 },
      { id: 't_sz_card', kind: 'SWIPE_CARD', title: 'Unlock Bio Containment', roomName: 'Specimen Lab', x: 1900, y: 490 },
      { id: 't_sz_bioscan', kind: 'BIO_SCAN', title: 'Scan Cryo Specimen', roomName: 'Specimen Lab', x: 1780, y: 360 },
      { id: 't_sz_ast', kind: 'ASTEROIDS', title: 'Clear Radar Blips', roomName: 'Main Atrium', x: 1350, y: 630 },
      { id: 't_sz_wire2', kind: 'WIRING', title: 'Repair Tunnel Heaters', roomName: 'Ice Cavern Tunnel', x: 1220, y: 1290 },
    ],
    vents: [
      { id: 'v_sz_tunnel_w', groupId: 'ice', x: 960, y: 1320, label: 'Tunnel West' },
      { id: 'v_sz_tunnel_e', groupId: 'ice', x: 1440, y: 1320, label: 'Tunnel East' },
      { id: 'v_sz_drill', groupId: 'ice', x: 260, y: 1290, label: 'Drill Bay' },
      { id: 'v_sz_decon', groupId: 'lab', x: 1030, y: 280, label: 'Decontamination' },
      { id: 'v_sz_spec', groupId: 'lab', x: 2070, y: 290, label: 'Specimen Lab' },
      { id: 'v_sz_geo', groupId: 'lab', x: 2070, y: 900, label: 'Geothermal' },
    ],
    teleporters: [],
    cameras: [
      { id: 'cam_sz_1', label: 'Storm Airlock', x: 890, y: 560, lookAngle: 3.14 },
      { id: 'cam_sz_2', label: 'Ice Tunnel', x: 1200, y: 1060, lookAngle: 1.57 },
      { id: 'cam_sz_3', label: 'Specimen Hall', x: 1520, y: 500, lookAngle: 0 },
      { id: 'cam_sz_4', label: 'Geothermal Gate', x: 1580, y: 920, lookAngle: 0.8 },
    ],
    sabotageNodes: [
      { id: 'sab_sz_lights', sabotage: 'LIGHTS', label: 'Substation Heater', x: 310, y: 1050 },
      { id: 'sab_sz_comms', sabotage: 'COMMS', label: 'Satellite Dish', x: 350, y: 290 },
      { id: 'sab_sz_o2_a', sabotage: 'OXYGEN', label: 'Thermal Vent A', x: 1720, y: 940 },
      { id: 'sab_sz_o2_b', sabotage: 'OXYGEN', label: 'Thermal Vent B', x: 1050, y: 380 },
    ],
    props: [
      { kind: 'table', x: 1140, y: 640, w: 120, h: 120, solid: true },
      { kind: 'admin_table', x: 1005, y: 810, w: 90, h: 46, solid: true },
      { kind: 'ice_crystal', x: 300, y: 450, w: 64, h: 64, solid: true },
      { kind: 'ice_crystal', x: 630, y: 630, w: 72, h: 72, solid: true },
      { kind: 'ice_crystal', x: 1020, y: 1180, w: 64, h: 64, solid: true },
      { kind: 'reactor_core', x: 1840, y: 1040, w: 100, h: 100, solid: true },
      { kind: 'med_scanner', x: 1745, y: 325, w: 72, h: 72, solid: false },
      { kind: 'console', x: 1140, y: 315, w: 80, h: 46, solid: true },
    ],
  };
}

export const MAPS: Record<MapId, GameMap> = {
  skeld: buildMap1Skeld(),
  cyber: buildMap2Cyber(),
  subzero: buildMap3Subzero(),
};

export function getMap(mapId: MapId): GameMap {
  return MAPS[mapId] || MAPS.skeld;
}
