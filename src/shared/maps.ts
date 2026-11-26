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
  kind: 'table' | 'console' | 'crate' | 'reactor_core' | 'med_scanner' | 'server_rack' | 'cryo_pod' | 'ice_crystal' | 'pine_sensor';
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

// Helper to build perimeter walls around a bounding box while keeping open corridors
const wall = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

export const MAPS: Record<MapId, GameMap> = {
  // =========================================================================
  // MAP 1: THE SKELD REBORN
  // =========================================================================
  skeld: {
    id: 'skeld',
    name: 'The Skeld Reborn',
    subtitle: 'Classic orbital cruiser with upgraded corridors and dual reactor loops',
    themeColor: '#38bdf8',
    width: 2400,
    height: 1600,
    spawnCenter: { x: 1200, y: 520 },
    meetingButton: { x: 1200, y: 460 },
    securityTerminal: { x: 560, y: 780 },
    rooms: [
      { id: 'cafeteria', name: 'Cafeteria', x: 960, y: 240, w: 480, h: 420, floorStyle: 'tile', accent: '#38bdf8' },
      { id: 'upper_engine', name: 'Upper Engine', x: 260, y: 240, w: 380, h: 320, floorStyle: 'metal', accent: '#f59e0b' },
      { id: 'reactor', name: 'Reactor', x: 140, y: 600, w: 280, h: 420, floorStyle: 'reactor', accent: '#ef4444' },
      { id: 'security', name: 'Security', x: 480, y: 660, w: 240, h: 260, floorStyle: 'grid', accent: '#a855f7' },
      { id: 'lower_engine', name: 'Lower Engine', x: 260, y: 1040, w: 380, h: 320, floorStyle: 'metal', accent: '#f59e0b' },
      { id: 'medbay', name: 'MedBay', x: 760, y: 520, w: 200, h: 280, floorStyle: 'tile', accent: '#10b981' },
      { id: 'electrical', name: 'Electrical', x: 760, y: 920, w: 240, h: 300, floorStyle: 'grid', accent: '#eab308' },
      { id: 'storage', name: 'Storage', x: 1060, y: 960, w: 320, h: 400, floorStyle: 'metal', accent: '#94a3b8' },
      { id: 'admin', name: 'Admin', x: 1440, y: 740, w: 260, h: 260, floorStyle: 'grid', accent: '#22c55e' },
      { id: 'weapons', name: 'Weapons', x: 1620, y: 240, w: 360, h: 320, floorStyle: 'metal', accent: '#f97316' },
      { id: 'o2', name: 'O2 Chamber', x: 1520, y: 560, w: 220, h: 180, floorStyle: 'tile', accent: '#06b6d4' },
      { id: 'navigation', name: 'Navigation', x: 1960, y: 640, w: 300, h: 360, floorStyle: 'grid', accent: '#3b82f6' },
      { id: 'shields', name: 'Shields', x: 1660, y: 1040, w: 340, h: 320, floorStyle: 'metal', accent: '#06b6d4' },
      { id: 'comms', name: 'Communications', x: 1420, y: 1120, w: 220, h: 240, floorStyle: 'grid', accent: '#ec4899' },
    ],
    walls: [
      // Outer hull boundary
      wall(80, 140, 2240, 40),
      wall(80, 1420, 2240, 40),
      wall(80, 180, 40, 1240),
      wall(2280, 180, 40, 1240),

      // Central structural dividers with generous 140px+ doorways
      // Cafeteria left wall (doors at y=360..500)
      wall(940, 180, 32, 180),
      wall(940, 500, 32, 180),
      // Cafeteria right wall (doors at y=360..500)
      wall(1440, 180, 32, 180),
      wall(1440, 500, 32, 180),
      // Cafeteria bottom wall (door at x=1130..1290)
      wall(940, 660, 190, 32),
      wall(1290, 660, 150, 32),

      // Upper Engine / Reactor / Security / Lower Engine blocks
      wall(640, 180, 32, 180),
      wall(640, 500, 32, 160),
      wall(420, 560, 40, 140),
      wall(420, 880, 40, 160),
      wall(640, 960, 32, 140),
      wall(640, 1240, 32, 180),

      // MedBay & Electrical partition
      wall(740, 780, 260, 32),
      wall(1000, 780, 32, 180),

      // Storage divider (open top/bottom/sides)
      wall(1040, 960, 32, 160),
      wall(1380, 960, 32, 160),

      // Weapons / O2 / Admin / Navigation / Shields
      wall(1600, 180, 32, 160),
      wall(1760, 540, 32, 220),
      wall(1440, 1000, 260, 32),
      wall(1920, 560, 32, 140),
      wall(1920, 860, 32, 180),
    ],
    doors: [
      { id: 'sk_caf_left', roomName: 'Cafeteria West', rect: { x: 940, y: 360, w: 32, h: 140 }, orientation: 'V' },
      { id: 'sk_caf_right', roomName: 'Cafeteria East', rect: { x: 1440, y: 360, w: 32, h: 140 }, orientation: 'V' },
      { id: 'sk_caf_south', roomName: 'Cafeteria South', rect: { x: 1130, y: 660, w: 160, h: 32 }, orientation: 'H' },
      { id: 'sk_eng_top', roomName: 'Upper Engine', rect: { x: 640, y: 360, w: 32, h: 140 }, orientation: 'V' },
      { id: 'sk_eng_bot', roomName: 'Lower Engine', rect: { x: 640, y: 1100, w: 32, h: 140 }, orientation: 'V' },
      { id: 'sk_nav_west', roomName: 'Navigation', rect: { x: 1920, y: 700, w: 32, h: 160 }, orientation: 'V' },
    ],
    tasks: [
      { id: 't_sk_wiring1', kind: 'WIRING', title: 'Fix Wiring', roomName: 'Electrical', x: 820, y: 1000 },
      { id: 't_sk_wiring2', kind: 'WIRING', title: 'Fix Wiring', roomName: 'Storage', x: 1220, y: 1140 },
      { id: 't_sk_card', kind: 'SWIPE_CARD', title: 'Swipe Admin Card', roomName: 'Admin', x: 1560, y: 860 },
      { id: 't_sk_download', kind: 'DOWNLOAD', title: 'Download Data', roomName: 'Communications', x: 1520, y: 1240 },
      { id: 't_sk_asteroids', kind: 'ASTEROIDS', title: 'Clear Asteroids', roomName: 'Weapons', x: 1800, y: 380 },
      { id: 't_sk_reactor', kind: 'REACTOR_SIMON', title: 'Start Reactor', roomName: 'Reactor', x: 240, y: 810 },
      { id: 't_sk_fuel1', kind: 'FUEL', title: 'Fuel Upper Engine', roomName: 'Upper Engine', x: 420, y: 360 },
      { id: 't_sk_fuel2', kind: 'FUEL', title: 'Fuel Lower Engine', roomName: 'Lower Engine', x: 420, y: 1190 },
      { id: 't_sk_med', kind: 'DOWNLOAD', title: 'Upload Med Logs', roomName: 'MedBay', x: 860, y: 630 },
      { id: 't_sk_nav', kind: 'ASTEROIDS', title: 'Chart Course', roomName: 'Navigation', x: 2120, y: 820 },
    ],
    vents: [
      { id: 'v_sk_med', groupId: 'west', x: 820, y: 720, label: 'MedBay' },
      { id: 'v_sk_elec', groupId: 'west', x: 880, y: 1140, label: 'Electrical' },
      { id: 'v_sk_sec', groupId: 'west', x: 560, y: 700, label: 'Security' },
      { id: 'v_sk_caf', groupId: 'east', x: 1350, y: 310, label: 'Cafeteria' },
      { id: 'v_sk_admin', groupId: 'east', x: 1520, y: 940, label: 'Admin' },
      { id: 'v_sk_nav', groupId: 'east', x: 2140, y: 700, label: 'Navigation' },
    ],
    teleporters: [],
    cameras: [
      { id: 'cam_sk_1', label: 'Cafeteria Corridor', x: 980, y: 620, lookAngle: 0.7 },
      { id: 'cam_sk_2', label: 'Reactor Hall', x: 440, y: 780, lookAngle: 3.14 },
      { id: 'cam_sk_3', label: 'Admin Crossway', x: 1460, y: 760, lookAngle: 2.3 },
      { id: 'cam_sk_4', label: 'Navigation Approach', x: 1940, y: 780, lookAngle: 0 },
    ],
    sabotageNodes: [
      { id: 'sab_sk_lights', sabotage: 'LIGHTS', label: 'Breaker Panel', x: 810, y: 960 },
      { id: 'sab_sk_comms', sabotage: 'COMMS', label: 'Comms Array', x: 1560, y: 1200 },
      { id: 'sab_sk_o2_a', sabotage: 'OXYGEN', label: 'O2 Filter Alpha', x: 1620, y: 640 },
      { id: 'sab_sk_o2_b', sabotage: 'OXYGEN', label: 'O2 Filter Admin', x: 1590, y: 800 },
    ],
    props: [
      { kind: 'table', x: 1140, y: 400, w: 120, h: 120, solid: true },
      { kind: 'reactor_core', x: 200, y: 750, w: 90, h: 110, solid: true },
      { kind: 'med_scanner', x: 820, y: 560, w: 72, h: 72, solid: false },
      { kind: 'crate', x: 1140, y: 1080, w: 70, h: 70, solid: true },
      { kind: 'crate', x: 1240, y: 1200, w: 64, h: 64, solid: true },
      { kind: 'console', x: 520, y: 760, w: 80, h: 44, solid: true },
      { kind: 'console', x: 1750, y: 310, w: 90, h: 48, solid: true },
    ],
  },

  // =========================================================================
  // MAP 2: CYBER STATION (Neon Outpost + Teleporters + Laser Doors)
  // =========================================================================
  cyber: {
    id: 'cyber',
    name: 'Cyber Station',
    subtitle: 'Neon-lit orbital outpost with bidirectional warp pads & laser gates',
    themeColor: '#a855f7',
    width: 2400,
    height: 1600,
    spawnCenter: { x: 1200, y: 780 },
    meetingButton: { x: 1200, y: 720 },
    securityTerminal: { x: 1200, y: 1140 },
    rooms: [
      { id: 'neon_hub', name: 'Neon Hub', x: 940, y: 560, w: 520, h: 440, floorStyle: 'cyber', accent: '#a855f7' },
      { id: 'data_vault', name: 'Data Vault', x: 260, y: 220, w: 460, h: 360, floorStyle: 'grid', accent: '#38bdf8' },
      { id: 'cryo_bay', name: 'Cryo Bay', x: 260, y: 980, w: 460, h: 380, floorStyle: 'cyber', accent: '#06b6d4' },
      { id: 'quantum_lab', name: 'Quantum Lab', x: 1680, y: 220, w: 460, h: 360, floorStyle: 'cyber', accent: '#ec4899' },
      { id: 'laser_array', name: 'Laser Array', x: 1680, y: 980, w: 460, h: 380, floorStyle: 'reactor', accent: '#f43f5e' },
      { id: 'obs_deck', name: 'Observation Deck', x: 960, y: 180, w: 480, h: 240, floorStyle: 'tile', accent: '#818cf8' },
      { id: 'dock_alpha', name: 'Dock Alpha', x: 960, y: 1100, w: 480, h: 280, floorStyle: 'metal', accent: '#22d3ee' },
    ],
    walls: [
      wall(80, 120, 2240, 40),
      wall(80, 1440, 2240, 40),
      wall(80, 160, 40, 1280),
      wall(2280, 160, 40, 1280),

      // Neon Hub enclosure with 4 cardinal gateways (160px wide)
      wall(920, 540, 200, 32),
      wall(1280, 540, 200, 32),
      wall(920, 1000, 200, 32),
      wall(1280, 1000, 200, 32),
      wall(920, 572, 32, 150),
      wall(920, 860, 32, 140),
      wall(1448, 572, 32, 150),
      wall(1448, 860, 32, 140),

      // Corner sector pillars / partitions
      wall(720, 220, 32, 180),
      wall(720, 1180, 32, 180),
      wall(1648, 220, 32, 180),
      wall(1648, 1180, 32, 180),
      wall(280, 740, 280, 32),
      wall(1840, 740, 280, 32),
    ],
    doors: [
      { id: 'cy_hub_n', roomName: 'Hub North Gate', rect: { x: 1120, y: 540, w: 160, h: 32 }, orientation: 'H' },
      { id: 'cy_hub_s', roomName: 'Hub South Gate', rect: { x: 1120, y: 1000, w: 160, h: 32 }, orientation: 'H' },
      { id: 'cy_hub_w', roomName: 'Hub West Laser', rect: { x: 920, y: 722, w: 32, h: 138 }, orientation: 'V' },
      { id: 'cy_hub_e', roomName: 'Hub East Laser', rect: { x: 1448, y: 722, w: 32, h: 138 }, orientation: 'V' },
    ],
    tasks: [
      { id: 't_cy_wire1', kind: 'WIRING', title: 'Reroute Fiber Grid', roomName: 'Data Vault', x: 420, y: 360 },
      { id: 't_cy_dl1', kind: 'DOWNLOAD', title: 'Sync Neural Core', roomName: 'Data Vault', x: 560, y: 450 },
      { id: 't_cy_fuel', kind: 'FUEL', title: 'Refill Cryo Coolant', roomName: 'Cryo Bay', x: 430, y: 1160 },
      { id: 't_cy_simon', kind: 'REACTOR_SIMON', title: 'Calibrate Quantum Matrix', roomName: 'Quantum Lab', x: 1900, y: 380 },
      { id: 't_cy_ast', kind: 'ASTEROIDS', title: 'Target Orbital Debris', roomName: 'Observation Deck', x: 1200, y: 290 },
      { id: 't_cy_card', kind: 'SWIPE_CARD', title: 'Authorize Dock Gate', roomName: 'Dock Alpha', x: 1100, y: 1250 },
      { id: 't_cy_wire2', kind: 'WIRING', title: 'Tune Laser Conduit', roomName: 'Laser Array', x: 1920, y: 1150 },
      { id: 't_cy_dl2', kind: 'DOWNLOAD', title: 'Decrypt Telemetry', roomName: 'Neon Hub', x: 1340, y: 660 },
    ],
    vents: [
      { id: 'v_cy_vault', groupId: 'alpha', x: 320, y: 500, label: 'Data Vault' },
      { id: 'v_cy_cryo', groupId: 'alpha', x: 320, y: 1060, label: 'Cryo Bay' },
      { id: 'v_cy_obs', groupId: 'beta', x: 1030, y: 260, label: 'Observation' },
      { id: 'v_cy_quantum', groupId: 'beta', x: 2050, y: 300, label: 'Quantum Lab' },
      { id: 'v_cy_laser', groupId: 'beta', x: 2050, y: 1260, label: 'Laser Array' },
    ],
    teleporters: [
      { id: 'tp_nw', targetId: 'tp_se', x: 620, y: 300, label: 'Warp NW -> SE', color: '#22d3ee' },
      { id: 'tp_se', targetId: 'tp_nw', x: 1780, y: 1260, label: 'Warp SE -> NW', color: '#22d3ee' },
      { id: 'tp_ne', targetId: 'tp_sw', x: 1780, y: 300, label: 'Warp NE -> SW', color: '#ec4899' },
      { id: 'tp_sw', targetId: 'tp_ne', x: 620, y: 1260, label: 'Warp SW -> NE', color: '#ec4899' },
    ],
    cameras: [
      { id: 'cam_cy_1', label: 'Observation North', x: 1200, y: 420, lookAngle: 1.57 },
      { id: 'cam_cy_2', label: 'Data Vault Entry', x: 740, y: 460, lookAngle: 3.14 },
      { id: 'cam_cy_3', label: 'Quantum Corridor', x: 1620, y: 460, lookAngle: 0 },
      { id: 'cam_cy_4', label: 'Dock Alpha Terminal', x: 1200, y: 1080, lookAngle: -1.57 },
    ],
    sabotageNodes: [
      { id: 'sab_cy_lights', sabotage: 'LIGHTS', label: 'Neon Power Relay', x: 380, y: 1240 },
      { id: 'sab_cy_comms', sabotage: 'COMMS', label: 'Firewall Node', x: 1320, y: 1250 },
      { id: 'sab_cy_o2_a', sabotage: 'OXYGEN', label: 'Life Support West', x: 520, y: 310 },
      { id: 'sab_cy_o2_b', sabotage: 'OXYGEN', label: 'Life Support East', x: 1880, y: 1080 },
    ],
    props: [
      { kind: 'table', x: 1140, y: 660, w: 120, h: 120, solid: true },
      { kind: 'server_rack', x: 340, y: 280, w: 80, h: 110, solid: true },
      { kind: 'server_rack', x: 460, y: 280, w: 80, h: 110, solid: true },
      { kind: 'cryo_pod', x: 360, y: 1080, w: 72, h: 90, solid: true },
      { kind: 'reactor_core', x: 1860, y: 1140, w: 100, h: 100, solid: true },
      { kind: 'console', x: 1160, y: 1120, w: 80, h: 48, solid: true },
    ],
  },

  // =========================================================================
  // MAP 3: SUBZERO RESEARCH LAB (Arctic Base + Snowstorm + Tunnels)
  // =========================================================================
  subzero: {
    id: 'subzero',
    name: 'Subzero Research Lab',
    subtitle: 'Arctic exoplanet station with raging snowstorms & subterranean ice tunnels',
    themeColor: '#67e8f9',
    width: 2400,
    height: 1600,
    spawnCenter: { x: 1200, y: 760 },
    meetingButton: { x: 1200, y: 700 },
    securityTerminal: { x: 1180, y: 400 },
    hasSnowstorm: true,
    rooms: [
      { id: 'atrium', name: 'Main Atrium', x: 960, y: 540, w: 480, h: 420, floorStyle: 'tile', accent: '#67e8f9' },
      { id: 'decon', name: 'Decontamination', x: 960, y: 240, w: 480, h: 240, floorStyle: 'grid', accent: '#10b981' },
      { id: 'courtyard', name: 'Snowstorm Courtyard', x: 220, y: 240, w: 660, h: 620, floorStyle: 'snow', accent: '#e0f2fe' },
      { id: 'drill_bay', name: 'Drill Bay', x: 220, y: 940, w: 580, h: 420, floorStyle: 'metal', accent: '#f59e0b' },
      { id: 'ice_tunnel', name: 'Ice Cavern Tunnel', x: 880, y: 1080, w: 640, h: 300, floorStyle: 'ice', accent: '#38bdf8' },
      { id: 'specimen_lab', name: 'Specimen Lab', x: 1580, y: 240, w: 560, h: 440, floorStyle: 'tile', accent: '#22c55e' },
      { id: 'geothermal', name: 'Geothermal Core', x: 1620, y: 840, w: 540, h: 520, floorStyle: 'reactor', accent: '#f97316' },
    ],
    walls: [
      wall(80, 120, 2240, 40),
      wall(80, 1440, 2240, 40),
      wall(80, 160, 40, 1280),
      wall(2280, 160, 40, 1280),

      // Atrium walls with doorways
      wall(940, 520, 180, 32),
      wall(1280, 520, 180, 32),
      wall(940, 960, 180, 32),
      wall(1280, 960, 180, 32),
      wall(940, 552, 32, 130),
      wall(940, 820, 32, 140),
      wall(1428, 552, 32, 130),
      wall(1428, 820, 32, 140),

      // Courtyard / Drill Bay barrier
      wall(220, 880, 220, 32),
      wall(600, 880, 220, 32),

      // Specimen Lab / Geothermal barrier
      wall(1560, 720, 240, 32),
      wall(1960, 720, 240, 32),
    ],
    doors: [
      { id: 'sz_decon_s', roomName: 'Decon Airlock', rect: { x: 1120, y: 520, w: 160, h: 32 }, orientation: 'H' },
      { id: 'sz_tunnel_n', roomName: 'Tunnel Hatch', rect: { x: 1120, y: 960, w: 160, h: 32 }, orientation: 'H' },
      { id: 'sz_west_airlock', roomName: 'Storm Airlock', rect: { x: 940, y: 682, w: 32, h: 138 }, orientation: 'V' },
      { id: 'sz_east_airlock', roomName: 'Lab Airlock', rect: { x: 1428, y: 682, w: 32, h: 138 }, orientation: 'V' },
    ],
    tasks: [
      { id: 't_sz_fuel', kind: 'FUEL', title: 'Refuel Ice Drill', roomName: 'Drill Bay', x: 460, y: 1140 },
      { id: 't_sz_simon', kind: 'REACTOR_SIMON', title: 'Stabilize Geothermal Core', roomName: 'Geothermal Core', x: 1890, y: 1100 },
      { id: 't_sz_wire1', kind: 'WIRING', title: 'Thaw Sensor Conduit', roomName: 'Snowstorm Courtyard', x: 520, y: 500 },
      { id: 't_sz_dl1', kind: 'DOWNLOAD', title: 'Log Weather Telemetry', roomName: 'Decontamination', x: 1320, y: 360 },
      { id: 't_sz_card', kind: 'SWIPE_CARD', title: 'Unlock Bio Containment', roomName: 'Specimen Lab', x: 1820, y: 440 },
      { id: 't_sz_ast', kind: 'ASTEROIDS', title: 'Clear Radar Blips', roomName: 'Main Atrium', x: 1340, y: 640 },
      { id: 't_sz_wire2', kind: 'WIRING', title: 'Repair Tunnel Heaters', roomName: 'Ice Cavern Tunnel', x: 1200, y: 1240 },
      { id: 't_sz_dl2', kind: 'DOWNLOAD', title: 'Analyze Core Sample', roomName: 'Specimen Lab', x: 1980, y: 540 },
    ],
    vents: [
      { id: 'v_sz_tunnel_w', groupId: 'ice', x: 930, y: 1220, label: 'Tunnel West' },
      { id: 'v_sz_tunnel_e', groupId: 'ice', x: 1470, y: 1220, label: 'Tunnel East' },
      { id: 'v_sz_drill', groupId: 'ice', x: 300, y: 1240, label: 'Drill Bay' },
      { id: 'v_sz_decon', groupId: 'lab', x: 1020, y: 320, label: 'Decontamination' },
      { id: 'v_sz_spec', groupId: 'lab', x: 2040, y: 340, label: 'Specimen Lab' },
      { id: 'v_sz_geo', groupId: 'lab', x: 2040, y: 940, label: 'Geothermal' },
    ],
    teleporters: [],
    cameras: [
      { id: 'cam_sz_1', label: 'Storm Courtyard', x: 780, y: 560, lookAngle: 3.14 },
      { id: 'cam_sz_2', label: 'Ice Tunnel', x: 1200, y: 1120, lookAngle: 1.57 },
      { id: 'cam_sz_3', label: 'Specimen Hall', x: 1640, y: 520, lookAngle: 0 },
      { id: 'cam_sz_4', label: 'Geothermal Gate', x: 1680, y: 880, lookAngle: 0.8 },
    ],
    sabotageNodes: [
      { id: 'sab_sz_lights', sabotage: 'LIGHTS', label: 'Substation Heater', x: 360, y: 1060 },
      { id: 'sab_sz_comms', sabotage: 'COMMS', label: 'Satellite Dish', x: 420, y: 360 },
      { id: 'sab_sz_o2_a', sabotage: 'OXYGEN', label: 'Thermal Vent A', x: 1760, y: 960 },
      { id: 'sab_sz_o2_b', sabotage: 'OXYGEN', label: 'Thermal Vent B', x: 1060, y: 360 },
    ],
    props: [
      { kind: 'table', x: 1140, y: 640, w: 120, h: 120, solid: true },
      { kind: 'ice_crystal', x: 340, y: 440, w: 64, h: 64, solid: true },
      { kind: 'ice_crystal', x: 640, y: 660, w: 72, h: 72, solid: true },
      { kind: 'ice_crystal', x: 1020, y: 1200, w: 68, h: 68, solid: true },
      { kind: 'reactor_core', x: 1840, y: 1040, w: 104, h: 104, solid: true },
      { kind: 'med_scanner', x: 1740, y: 360, w: 76, h: 76, solid: false },
      { kind: 'console', x: 1140, y: 380, w: 80, h: 46, solid: true },
    ],
  },
};

export function getMap(mapId: MapId): GameMap {
  return MAPS[mapId] || MAPS.skeld;
}
