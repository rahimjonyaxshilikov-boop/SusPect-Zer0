// server.ts
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer } from "ws";

// src/shared/maps.ts
var wall = (x, y, w, h) => ({ x, y, w, h });
var MAPS = {
  // =========================================================================
  // MAP 1: THE SKELD REBORN
  // =========================================================================
  skeld: {
    id: "skeld",
    name: "The Skeld Reborn",
    subtitle: "Classic orbital cruiser with upgraded corridors and dual reactor loops",
    themeColor: "#38bdf8",
    width: 2400,
    height: 1600,
    spawnCenter: { x: 1200, y: 520 },
    meetingButton: { x: 1200, y: 460 },
    securityTerminal: { x: 560, y: 780 },
    rooms: [
      { id: "cafeteria", name: "Cafeteria", x: 960, y: 240, w: 480, h: 420, floorStyle: "tile", accent: "#38bdf8" },
      { id: "upper_engine", name: "Upper Engine", x: 260, y: 240, w: 380, h: 320, floorStyle: "metal", accent: "#f59e0b" },
      { id: "reactor", name: "Reactor", x: 140, y: 600, w: 280, h: 420, floorStyle: "reactor", accent: "#ef4444" },
      { id: "security", name: "Security", x: 480, y: 660, w: 240, h: 260, floorStyle: "grid", accent: "#a855f7" },
      { id: "lower_engine", name: "Lower Engine", x: 260, y: 1040, w: 380, h: 320, floorStyle: "metal", accent: "#f59e0b" },
      { id: "medbay", name: "MedBay", x: 760, y: 520, w: 200, h: 280, floorStyle: "tile", accent: "#10b981" },
      { id: "electrical", name: "Electrical", x: 760, y: 920, w: 240, h: 300, floorStyle: "grid", accent: "#eab308" },
      { id: "storage", name: "Storage", x: 1060, y: 960, w: 320, h: 400, floorStyle: "metal", accent: "#94a3b8" },
      { id: "admin", name: "Admin", x: 1440, y: 740, w: 260, h: 260, floorStyle: "grid", accent: "#22c55e" },
      { id: "weapons", name: "Weapons", x: 1620, y: 240, w: 360, h: 320, floorStyle: "metal", accent: "#f97316" },
      { id: "o2", name: "O2 Chamber", x: 1520, y: 560, w: 220, h: 180, floorStyle: "tile", accent: "#06b6d4" },
      { id: "navigation", name: "Navigation", x: 1960, y: 640, w: 300, h: 360, floorStyle: "grid", accent: "#3b82f6" },
      { id: "shields", name: "Shields", x: 1660, y: 1040, w: 340, h: 320, floorStyle: "metal", accent: "#06b6d4" },
      { id: "comms", name: "Communications", x: 1420, y: 1120, w: 220, h: 240, floorStyle: "grid", accent: "#ec4899" }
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
      wall(1e3, 780, 32, 180),
      // Storage divider (open top/bottom/sides)
      wall(1040, 960, 32, 160),
      wall(1380, 960, 32, 160),
      // Weapons / O2 / Admin / Navigation / Shields
      wall(1600, 180, 32, 160),
      wall(1760, 540, 32, 220),
      wall(1440, 1e3, 260, 32),
      wall(1920, 560, 32, 140),
      wall(1920, 860, 32, 180)
    ],
    doors: [
      { id: "sk_caf_left", roomName: "Cafeteria West", rect: { x: 940, y: 360, w: 32, h: 140 }, orientation: "V" },
      { id: "sk_caf_right", roomName: "Cafeteria East", rect: { x: 1440, y: 360, w: 32, h: 140 }, orientation: "V" },
      { id: "sk_caf_south", roomName: "Cafeteria South", rect: { x: 1130, y: 660, w: 160, h: 32 }, orientation: "H" },
      { id: "sk_eng_top", roomName: "Upper Engine", rect: { x: 640, y: 360, w: 32, h: 140 }, orientation: "V" },
      { id: "sk_eng_bot", roomName: "Lower Engine", rect: { x: 640, y: 1100, w: 32, h: 140 }, orientation: "V" },
      { id: "sk_nav_west", roomName: "Navigation", rect: { x: 1920, y: 700, w: 32, h: 160 }, orientation: "V" }
    ],
    tasks: [
      { id: "t_sk_wiring1", kind: "WIRING", title: "Fix Wiring", roomName: "Electrical", x: 820, y: 1e3 },
      { id: "t_sk_wiring2", kind: "WIRING", title: "Fix Wiring", roomName: "Storage", x: 1220, y: 1140 },
      { id: "t_sk_card", kind: "SWIPE_CARD", title: "Swipe Admin Card", roomName: "Admin", x: 1560, y: 860 },
      { id: "t_sk_download", kind: "DOWNLOAD", title: "Download Data", roomName: "Communications", x: 1520, y: 1240 },
      { id: "t_sk_asteroids", kind: "ASTEROIDS", title: "Clear Asteroids", roomName: "Weapons", x: 1800, y: 380 },
      { id: "t_sk_reactor", kind: "REACTOR_SIMON", title: "Start Reactor", roomName: "Reactor", x: 240, y: 810 },
      { id: "t_sk_fuel1", kind: "FUEL", title: "Fuel Upper Engine", roomName: "Upper Engine", x: 420, y: 360 },
      { id: "t_sk_fuel2", kind: "FUEL", title: "Fuel Lower Engine", roomName: "Lower Engine", x: 420, y: 1190 },
      { id: "t_sk_med", kind: "DOWNLOAD", title: "Upload Med Logs", roomName: "MedBay", x: 860, y: 630 },
      { id: "t_sk_nav", kind: "ASTEROIDS", title: "Chart Course", roomName: "Navigation", x: 2120, y: 820 }
    ],
    vents: [
      { id: "v_sk_med", groupId: "west", x: 820, y: 720, label: "MedBay" },
      { id: "v_sk_elec", groupId: "west", x: 880, y: 1140, label: "Electrical" },
      { id: "v_sk_sec", groupId: "west", x: 560, y: 700, label: "Security" },
      { id: "v_sk_caf", groupId: "east", x: 1350, y: 310, label: "Cafeteria" },
      { id: "v_sk_admin", groupId: "east", x: 1520, y: 940, label: "Admin" },
      { id: "v_sk_nav", groupId: "east", x: 2140, y: 700, label: "Navigation" }
    ],
    teleporters: [],
    cameras: [
      { id: "cam_sk_1", label: "Cafeteria Corridor", x: 980, y: 620, lookAngle: 0.7 },
      { id: "cam_sk_2", label: "Reactor Hall", x: 440, y: 780, lookAngle: 3.14 },
      { id: "cam_sk_3", label: "Admin Crossway", x: 1460, y: 760, lookAngle: 2.3 },
      { id: "cam_sk_4", label: "Navigation Approach", x: 1940, y: 780, lookAngle: 0 }
    ],
    sabotageNodes: [
      { id: "sab_sk_lights", sabotage: "LIGHTS", label: "Breaker Panel", x: 810, y: 960 },
      { id: "sab_sk_comms", sabotage: "COMMS", label: "Comms Array", x: 1560, y: 1200 },
      { id: "sab_sk_o2_a", sabotage: "OXYGEN", label: "O2 Filter Alpha", x: 1620, y: 640 },
      { id: "sab_sk_o2_b", sabotage: "OXYGEN", label: "O2 Filter Admin", x: 1590, y: 800 }
    ],
    props: [
      { kind: "table", x: 1140, y: 400, w: 120, h: 120, solid: true },
      { kind: "reactor_core", x: 200, y: 750, w: 90, h: 110, solid: true },
      { kind: "med_scanner", x: 820, y: 560, w: 72, h: 72, solid: false },
      { kind: "crate", x: 1140, y: 1080, w: 70, h: 70, solid: true },
      { kind: "crate", x: 1240, y: 1200, w: 64, h: 64, solid: true },
      { kind: "console", x: 520, y: 760, w: 80, h: 44, solid: true },
      { kind: "console", x: 1750, y: 310, w: 90, h: 48, solid: true }
    ]
  },
  // =========================================================================
  // MAP 2: CYBER STATION (Neon Outpost + Teleporters + Laser Doors)
  // =========================================================================
  cyber: {
    id: "cyber",
    name: "Cyber Station",
    subtitle: "Neon-lit orbital outpost with bidirectional warp pads & laser gates",
    themeColor: "#a855f7",
    width: 2400,
    height: 1600,
    spawnCenter: { x: 1200, y: 780 },
    meetingButton: { x: 1200, y: 720 },
    securityTerminal: { x: 1200, y: 1140 },
    rooms: [
      { id: "neon_hub", name: "Neon Hub", x: 940, y: 560, w: 520, h: 440, floorStyle: "cyber", accent: "#a855f7" },
      { id: "data_vault", name: "Data Vault", x: 260, y: 220, w: 460, h: 360, floorStyle: "grid", accent: "#38bdf8" },
      { id: "cryo_bay", name: "Cryo Bay", x: 260, y: 980, w: 460, h: 380, floorStyle: "cyber", accent: "#06b6d4" },
      { id: "quantum_lab", name: "Quantum Lab", x: 1680, y: 220, w: 460, h: 360, floorStyle: "cyber", accent: "#ec4899" },
      { id: "laser_array", name: "Laser Array", x: 1680, y: 980, w: 460, h: 380, floorStyle: "reactor", accent: "#f43f5e" },
      { id: "obs_deck", name: "Observation Deck", x: 960, y: 180, w: 480, h: 240, floorStyle: "tile", accent: "#818cf8" },
      { id: "dock_alpha", name: "Dock Alpha", x: 960, y: 1100, w: 480, h: 280, floorStyle: "metal", accent: "#22d3ee" }
    ],
    walls: [
      wall(80, 120, 2240, 40),
      wall(80, 1440, 2240, 40),
      wall(80, 160, 40, 1280),
      wall(2280, 160, 40, 1280),
      // Neon Hub enclosure with 4 cardinal gateways (160px wide)
      wall(920, 540, 200, 32),
      wall(1280, 540, 200, 32),
      wall(920, 1e3, 200, 32),
      wall(1280, 1e3, 200, 32),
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
      wall(1840, 740, 280, 32)
    ],
    doors: [
      { id: "cy_hub_n", roomName: "Hub North Gate", rect: { x: 1120, y: 540, w: 160, h: 32 }, orientation: "H" },
      { id: "cy_hub_s", roomName: "Hub South Gate", rect: { x: 1120, y: 1e3, w: 160, h: 32 }, orientation: "H" },
      { id: "cy_hub_w", roomName: "Hub West Laser", rect: { x: 920, y: 722, w: 32, h: 138 }, orientation: "V" },
      { id: "cy_hub_e", roomName: "Hub East Laser", rect: { x: 1448, y: 722, w: 32, h: 138 }, orientation: "V" }
    ],
    tasks: [
      { id: "t_cy_wire1", kind: "WIRING", title: "Reroute Fiber Grid", roomName: "Data Vault", x: 420, y: 360 },
      { id: "t_cy_dl1", kind: "DOWNLOAD", title: "Sync Neural Core", roomName: "Data Vault", x: 560, y: 450 },
      { id: "t_cy_fuel", kind: "FUEL", title: "Refill Cryo Coolant", roomName: "Cryo Bay", x: 430, y: 1160 },
      { id: "t_cy_simon", kind: "REACTOR_SIMON", title: "Calibrate Quantum Matrix", roomName: "Quantum Lab", x: 1900, y: 380 },
      { id: "t_cy_ast", kind: "ASTEROIDS", title: "Target Orbital Debris", roomName: "Observation Deck", x: 1200, y: 290 },
      { id: "t_cy_card", kind: "SWIPE_CARD", title: "Authorize Dock Gate", roomName: "Dock Alpha", x: 1100, y: 1250 },
      { id: "t_cy_wire2", kind: "WIRING", title: "Tune Laser Conduit", roomName: "Laser Array", x: 1920, y: 1150 },
      { id: "t_cy_dl2", kind: "DOWNLOAD", title: "Decrypt Telemetry", roomName: "Neon Hub", x: 1340, y: 660 }
    ],
    vents: [
      { id: "v_cy_vault", groupId: "alpha", x: 320, y: 500, label: "Data Vault" },
      { id: "v_cy_cryo", groupId: "alpha", x: 320, y: 1060, label: "Cryo Bay" },
      { id: "v_cy_obs", groupId: "beta", x: 1030, y: 260, label: "Observation" },
      { id: "v_cy_quantum", groupId: "beta", x: 2050, y: 300, label: "Quantum Lab" },
      { id: "v_cy_laser", groupId: "beta", x: 2050, y: 1260, label: "Laser Array" }
    ],
    teleporters: [
      { id: "tp_nw", targetId: "tp_se", x: 620, y: 300, label: "Warp NW -> SE", color: "#22d3ee" },
      { id: "tp_se", targetId: "tp_nw", x: 1780, y: 1260, label: "Warp SE -> NW", color: "#22d3ee" },
      { id: "tp_ne", targetId: "tp_sw", x: 1780, y: 300, label: "Warp NE -> SW", color: "#ec4899" },
      { id: "tp_sw", targetId: "tp_ne", x: 620, y: 1260, label: "Warp SW -> NE", color: "#ec4899" }
    ],
    cameras: [
      { id: "cam_cy_1", label: "Observation North", x: 1200, y: 420, lookAngle: 1.57 },
      { id: "cam_cy_2", label: "Data Vault Entry", x: 740, y: 460, lookAngle: 3.14 },
      { id: "cam_cy_3", label: "Quantum Corridor", x: 1620, y: 460, lookAngle: 0 },
      { id: "cam_cy_4", label: "Dock Alpha Terminal", x: 1200, y: 1080, lookAngle: -1.57 }
    ],
    sabotageNodes: [
      { id: "sab_cy_lights", sabotage: "LIGHTS", label: "Neon Power Relay", x: 380, y: 1240 },
      { id: "sab_cy_comms", sabotage: "COMMS", label: "Firewall Node", x: 1320, y: 1250 },
      { id: "sab_cy_o2_a", sabotage: "OXYGEN", label: "Life Support West", x: 520, y: 310 },
      { id: "sab_cy_o2_b", sabotage: "OXYGEN", label: "Life Support East", x: 1880, y: 1080 }
    ],
    props: [
      { kind: "table", x: 1140, y: 660, w: 120, h: 120, solid: true },
      { kind: "server_rack", x: 340, y: 280, w: 80, h: 110, solid: true },
      { kind: "server_rack", x: 460, y: 280, w: 80, h: 110, solid: true },
      { kind: "cryo_pod", x: 360, y: 1080, w: 72, h: 90, solid: true },
      { kind: "reactor_core", x: 1860, y: 1140, w: 100, h: 100, solid: true },
      { kind: "console", x: 1160, y: 1120, w: 80, h: 48, solid: true }
    ]
  },
  // =========================================================================
  // MAP 3: SUBZERO RESEARCH LAB (Arctic Base + Snowstorm + Tunnels)
  // =========================================================================
  subzero: {
    id: "subzero",
    name: "Subzero Research Lab",
    subtitle: "Arctic exoplanet station with raging snowstorms & subterranean ice tunnels",
    themeColor: "#67e8f9",
    width: 2400,
    height: 1600,
    spawnCenter: { x: 1200, y: 760 },
    meetingButton: { x: 1200, y: 700 },
    securityTerminal: { x: 1180, y: 400 },
    hasSnowstorm: true,
    rooms: [
      { id: "atrium", name: "Main Atrium", x: 960, y: 540, w: 480, h: 420, floorStyle: "tile", accent: "#67e8f9" },
      { id: "decon", name: "Decontamination", x: 960, y: 240, w: 480, h: 240, floorStyle: "grid", accent: "#10b981" },
      { id: "courtyard", name: "Snowstorm Courtyard", x: 220, y: 240, w: 660, h: 620, floorStyle: "snow", accent: "#e0f2fe" },
      { id: "drill_bay", name: "Drill Bay", x: 220, y: 940, w: 580, h: 420, floorStyle: "metal", accent: "#f59e0b" },
      { id: "ice_tunnel", name: "Ice Cavern Tunnel", x: 880, y: 1080, w: 640, h: 300, floorStyle: "ice", accent: "#38bdf8" },
      { id: "specimen_lab", name: "Specimen Lab", x: 1580, y: 240, w: 560, h: 440, floorStyle: "tile", accent: "#22c55e" },
      { id: "geothermal", name: "Geothermal Core", x: 1620, y: 840, w: 540, h: 520, floorStyle: "reactor", accent: "#f97316" }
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
      wall(1960, 720, 240, 32)
    ],
    doors: [
      { id: "sz_decon_s", roomName: "Decon Airlock", rect: { x: 1120, y: 520, w: 160, h: 32 }, orientation: "H" },
      { id: "sz_tunnel_n", roomName: "Tunnel Hatch", rect: { x: 1120, y: 960, w: 160, h: 32 }, orientation: "H" },
      { id: "sz_west_airlock", roomName: "Storm Airlock", rect: { x: 940, y: 682, w: 32, h: 138 }, orientation: "V" },
      { id: "sz_east_airlock", roomName: "Lab Airlock", rect: { x: 1428, y: 682, w: 32, h: 138 }, orientation: "V" }
    ],
    tasks: [
      { id: "t_sz_fuel", kind: "FUEL", title: "Refuel Ice Drill", roomName: "Drill Bay", x: 460, y: 1140 },
      { id: "t_sz_simon", kind: "REACTOR_SIMON", title: "Stabilize Geothermal Core", roomName: "Geothermal Core", x: 1890, y: 1100 },
      { id: "t_sz_wire1", kind: "WIRING", title: "Thaw Sensor Conduit", roomName: "Snowstorm Courtyard", x: 520, y: 500 },
      { id: "t_sz_dl1", kind: "DOWNLOAD", title: "Log Weather Telemetry", roomName: "Decontamination", x: 1320, y: 360 },
      { id: "t_sz_card", kind: "SWIPE_CARD", title: "Unlock Bio Containment", roomName: "Specimen Lab", x: 1820, y: 440 },
      { id: "t_sz_ast", kind: "ASTEROIDS", title: "Clear Radar Blips", roomName: "Main Atrium", x: 1340, y: 640 },
      { id: "t_sz_wire2", kind: "WIRING", title: "Repair Tunnel Heaters", roomName: "Ice Cavern Tunnel", x: 1200, y: 1240 },
      { id: "t_sz_dl2", kind: "DOWNLOAD", title: "Analyze Core Sample", roomName: "Specimen Lab", x: 1980, y: 540 }
    ],
    vents: [
      { id: "v_sz_tunnel_w", groupId: "ice", x: 930, y: 1220, label: "Tunnel West" },
      { id: "v_sz_tunnel_e", groupId: "ice", x: 1470, y: 1220, label: "Tunnel East" },
      { id: "v_sz_drill", groupId: "ice", x: 300, y: 1240, label: "Drill Bay" },
      { id: "v_sz_decon", groupId: "lab", x: 1020, y: 320, label: "Decontamination" },
      { id: "v_sz_spec", groupId: "lab", x: 2040, y: 340, label: "Specimen Lab" },
      { id: "v_sz_geo", groupId: "lab", x: 2040, y: 940, label: "Geothermal" }
    ],
    teleporters: [],
    cameras: [
      { id: "cam_sz_1", label: "Storm Courtyard", x: 780, y: 560, lookAngle: 3.14 },
      { id: "cam_sz_2", label: "Ice Tunnel", x: 1200, y: 1120, lookAngle: 1.57 },
      { id: "cam_sz_3", label: "Specimen Hall", x: 1640, y: 520, lookAngle: 0 },
      { id: "cam_sz_4", label: "Geothermal Gate", x: 1680, y: 880, lookAngle: 0.8 }
    ],
    sabotageNodes: [
      { id: "sab_sz_lights", sabotage: "LIGHTS", label: "Substation Heater", x: 360, y: 1060 },
      { id: "sab_sz_comms", sabotage: "COMMS", label: "Satellite Dish", x: 420, y: 360 },
      { id: "sab_sz_o2_a", sabotage: "OXYGEN", label: "Thermal Vent A", x: 1760, y: 960 },
      { id: "sab_sz_o2_b", sabotage: "OXYGEN", label: "Thermal Vent B", x: 1060, y: 360 }
    ],
    props: [
      { kind: "table", x: 1140, y: 640, w: 120, h: 120, solid: true },
      { kind: "ice_crystal", x: 340, y: 440, w: 64, h: 64, solid: true },
      { kind: "ice_crystal", x: 640, y: 660, w: 72, h: 72, solid: true },
      { kind: "ice_crystal", x: 1020, y: 1200, w: 68, h: 68, solid: true },
      { kind: "reactor_core", x: 1840, y: 1040, w: 104, h: 104, solid: true },
      { kind: "med_scanner", x: 1740, y: 360, w: 76, h: 76, solid: false },
      { kind: "console", x: 1140, y: 380, w: 80, h: 46, solid: true }
    ]
  }
};
function getMap(mapId) {
  return MAPS[mapId] || MAPS.skeld;
}

// src/shared/rules.ts
var PLAYER_RADIUS = 18;
var BASE_SPEED = 240;
var KILL_RANGE = 115;
var REPORT_RANGE = 140;
function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}
function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}
function getAllSolidRects(map, doors, now) {
  const rects = [...map.walls];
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
function resolveCircleRectCollision(cx, cy, radius, rects) {
  let x = cx;
  let y = cy;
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
        if (d > 1e-4) {
          const overlap = radius - d;
          x += dx / d * overlap;
          y += dy / d * overlap;
        } else {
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
function assignRoles(playerIds, settings, rng = Math.random) {
  const shuffled = [...playerIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const maxImpostors = Math.max(1, Math.min(settings.impostorCount, Math.floor((shuffled.length - 1) / 2) || 1));
  const roles = {};
  for (let i = 0; i < shuffled.length; i++) {
    if (i < maxImpostors) {
      roles[shuffled[i]] = "IMPOSTOR";
    } else {
      roles[shuffled[i]] = "CREWMATE";
    }
  }
  const crewPool = shuffled.slice(maxImpostors);
  let cursor = 0;
  if (settings.enableSheriff && cursor < crewPool.length) {
    roles[crewPool[cursor++]] = "SHERIFF";
  }
  if (settings.enableEngineer && cursor < crewPool.length) {
    roles[crewPool[cursor++]] = "ENGINEER";
  }
  if (settings.enableScientist && cursor < crewPool.length) {
    roles[crewPool[cursor++]] = "SCIENTIST";
  }
  return roles;
}
function canPlayerKill(killer, target) {
  if (!killer.alive || !target.alive) return false;
  if (killer.id === target.id) return false;
  if (killer.inVentId !== null || target.inVentId !== null) return false;
  if (killer.killCooldownRemaining > 0) return false;
  if (killer.role === "IMPOSTOR") {
    if (target.role === "IMPOSTOR") return false;
  } else if (killer.role === "SHERIFF") {
  } else {
    return false;
  }
  return distSq(killer.x, killer.y, target.x, target.y) <= KILL_RANGE * KILL_RANGE;
}
function resolveKillAction(killer, target) {
  if (killer.role === "SHERIFF") {
    if (target.role === "IMPOSTOR") {
      return { killerDies: false, targetDies: true };
    }
    return { killerDies: true, targetDies: false };
  }
  return { killerDies: false, targetDies: true };
}
function findNearestReportableBody(player, bodies) {
  if (!player.alive) return null;
  let best = null;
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
function tallyVotes(votes, players) {
  const counts = {};
  let skipCount = 0;
  for (const [, choice] of Object.entries(votes)) {
    if (choice === "SKIP") {
      skipCount++;
    } else {
      counts[choice] = (counts[choice] || 0) + 1;
    }
  }
  let topTarget = null;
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
  const aliveImpostorsBefore = players.filter((p) => p.alive && p.role === "IMPOSTOR").length;
  if (topCount === 0 || skipCount >= topCount || tied || !topTarget) {
    return {
      ejectedPlayerId: null,
      ejectedName: null,
      ejectedColorId: null,
      ejectedRole: null,
      reason: skipCount >= topCount && topCount > 0 ? "SKIPPED" : topCount === 0 ? "SKIPPED" : "TIED",
      impostorsRemaining: aliveImpostorsBefore
    };
  }
  const target = players.find((p) => p.id === topTarget);
  if (!target) {
    return {
      ejectedPlayerId: null,
      ejectedName: null,
      ejectedColorId: null,
      ejectedRole: null,
      reason: "SKIPPED",
      impostorsRemaining: aliveImpostorsBefore
    };
  }
  const remaining = target.role === "IMPOSTOR" ? Math.max(0, aliveImpostorsBefore - 1) : aliveImpostorsBefore;
  return {
    ejectedPlayerId: target.id,
    ejectedName: target.name,
    ejectedColorId: target.colorId,
    ejectedRole: target.role,
    reason: "EJECTED",
    impostorsRemaining: remaining
  };
}
function calculateTaskProgress(players) {
  let completed = 0;
  let total = 0;
  for (const p of players) {
    if (p.role === "IMPOSTOR") continue;
    for (const t of p.tasks) {
      total++;
      if (t.completed) completed++;
    }
  }
  return { completed, total };
}
function checkWinCondition(players, oxygenTimedOut) {
  if (oxygenTimedOut) {
    return { winner: "IMPOSTORS", reason: "Life support oxygen depleted." };
  }
  const aliveImpostors = players.filter((p) => p.alive && p.role === "IMPOSTOR").length;
  const aliveCrew = players.filter((p) => p.alive && p.role !== "IMPOSTOR").length;
  if (aliveImpostors === 0 && players.length > 0) {
    return { winner: "CREWMATES", reason: "All impostors were neutralized." };
  }
  if (aliveImpostors >= aliveCrew && aliveImpostors > 0) {
    return { winner: "IMPOSTORS", reason: "Impostors achieved crew parity." };
  }
  const { completed, total } = calculateTaskProgress(players);
  if (total > 0 && completed >= total) {
    return { winner: "CREWMATES", reason: "All station tasks completed." };
  }
  return null;
}

// src/shared/types.ts
var PLAYER_COLORS = [
  { id: "crimson", name: "Crimson", body: "#e63946", shade: "#9e1c27", visor: "#9ad8ff" },
  { id: "cobalt", name: "Cobalt", body: "#2563eb", shade: "#163f9e", visor: "#b6e6ff" },
  { id: "emerald", name: "Emerald", body: "#10b981", shade: "#097350", visor: "#c7f9e5" },
  { id: "amber", name: "Amber", body: "#f59e0b", shade: "#a86504", visor: "#fff0b3" },
  { id: "violet", name: "Violet", body: "#8b5cf6", shade: "#552ca8", visor: "#dfd4ff" },
  { id: "cyan", name: "Cyan", body: "#06b6d4", shade: "#057287", visor: "#cffafe" },
  { id: "rose", name: "Rose", body: "#ec4899", shade: "#9b1c5f", visor: "#ffd6ec" },
  { id: "lime", name: "Lime", body: "#84cc16", shade: "#4e7b08", visor: "#ecfccb" },
  { id: "coral", name: "Coral", body: "#f97316", shade: "#a84407", visor: "#ffedd5" },
  { id: "slate", name: "Titanium", body: "#64748b", shade: "#3c4758", visor: "#e2e8f0" },
  { id: "snow", name: "Frost", body: "#e2e8f0", shade: "#94a3b8", visor: "#7dd3fc" },
  { id: "obsidian", name: "Obsidian", body: "#334155", shade: "#1e293b", visor: "#38bdf8" }
];
var DEFAULT_SETTINGS = {
  mapId: "skeld",
  impostorCount: 1,
  playerSpeed: 1,
  visionRadius: 1,
  killCooldown: 22,
  taskCount: 5,
  meetingCooldown: 15,
  discussionTime: 45,
  enableEngineer: true,
  enableSheriff: true,
  enableScientist: true
};

// src/server/gameRoomManager.ts
var BOT_NAMES = ["Nova", "Vex", "Kael", "Lyra", "Orion", "Zed", "Echo", "Flux", "Aria", "Jax"];
var BOT_HATS = ["none", "visor_cap", "antenna", "beanie", "goggles", "horns"];
var BOT_SKINS = ["standard", "tactical", "lab_coat", "cyber_suit", "arctic"];
function makeId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}
function generateRoomCode(existing) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}
var GameRoomManager = class {
  constructor() {
    this.rooms = /* @__PURE__ */ new Map();
    this.socketToPlayer = /* @__PURE__ */ new Map();
    this.tickInterval = setInterval(() => this.tickAllRooms(), 50);
  }
  destroy() {
    clearInterval(this.tickInterval);
  }
  send(ws, msg) {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }
  broadcast(room, msg, excludePlayerId) {
    const payload = JSON.stringify(msg);
    for (const [pid, ws] of room.sockets.entries()) {
      if (pid === excludePlayerId) continue;
      if (ws.readyState === ws.OPEN) {
        ws.send(payload);
      }
    }
  }
  toPublicState(room) {
    const players = Array.from(room.players.values());
    return {
      roomCode: room.code,
      phase: room.phase,
      settings: room.settings,
      players,
      bodies: room.bodies,
      sabotage: room.sabotage,
      doors: room.doors,
      meetingCallerId: room.meetingCallerId,
      meetingReason: room.meetingReason,
      meetingBodyColorId: room.meetingBodyColorId,
      meetingTimer: Math.ceil(room.meetingTimer),
      votes: room.votes,
      chat: room.chat.slice(-60),
      ejection: room.ejection,
      winner: room.winner,
      winReason: room.winReason,
      taskProgress: calculateTaskProgress(players),
      serverTime: Date.now()
    };
  }
  broadcastState(room) {
    this.broadcast(room, { type: "STATE_SYNC", state: this.toPublicState(room) });
  }
  pickFreeColor(room, preferred) {
    const used = new Set(Array.from(room.players.values()).map((p) => p.colorId));
    if (!used.has(preferred) && PLAYER_COLORS.some((c) => c.id === preferred)) {
      return preferred;
    }
    const free = PLAYER_COLORS.find((c) => !used.has(c.id));
    return free ? free.id : PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)].id;
  }
  handleDisconnect(ws) {
    const meta = this.socketToPlayer.get(ws);
    if (!meta) return;
    this.socketToPlayer.delete(ws);
    const room = this.rooms.get(meta.roomCode);
    if (!room) return;
    room.sockets.delete(meta.playerId);
    const player = room.players.get(meta.playerId);
    if (!player) return;
    if (room.phase === "LOBBY") {
      room.players.delete(meta.playerId);
      if (player.isHost) {
        const nextHuman = Array.from(room.players.values()).find((p) => !p.isBot && p.connected);
        if (nextHuman) nextHuman.isHost = true;
      }
    } else {
      player.connected = false;
      player.alive = false;
      this.evaluateWin(room);
    }
    const hasConnectedHuman = Array.from(room.players.values()).some((p) => !p.isBot && p.connected);
    if (!hasConnectedHuman) {
      this.rooms.delete(room.code);
      return;
    }
    this.broadcastState(room);
  }
  handleMessage(ws, raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.type === "CREATE_ROOM") {
      this.handleCreateRoom(ws, msg);
      return;
    }
    if (msg.type === "JOIN_ROOM") {
      this.handleJoinRoom(ws, msg);
      return;
    }
    const meta = this.socketToPlayer.get(ws);
    if (!meta) {
      this.send(ws, { type: "ERROR", message: "Not connected to a room." });
      return;
    }
    const room = this.rooms.get(meta.roomCode);
    if (!room) {
      this.send(ws, { type: "ERROR", message: "Room no longer exists." });
      return;
    }
    const player = room.players.get(meta.playerId);
    if (!player) return;
    switch (msg.type) {
      case "UPDATE_PROFILE": {
        if (room.phase !== "LOBBY") return;
        const cleanName = msg.name.trim().slice(0, 14);
        if (cleanName) player.name = cleanName;
        const takenByOther = Array.from(room.players.values()).some(
          (p) => p.id !== player.id && p.colorId === msg.colorId
        );
        if (!takenByOther && PLAYER_COLORS.some((c) => c.id === msg.colorId)) {
          player.colorId = msg.colorId;
        }
        player.hatId = msg.hatId;
        player.skinId = msg.skinId;
        this.broadcastState(room);
        break;
      }
      case "UPDATE_SETTINGS": {
        if (!player.isHost || room.phase !== "LOBBY") return;
        room.settings = { ...room.settings, ...msg.settings };
        this.broadcastState(room);
        break;
      }
      case "ADD_BOT": {
        if (!player.isHost || room.phase !== "LOBBY") return;
        if (room.players.size >= 10) return;
        this.spawnBotInRoom(room);
        this.broadcastState(room);
        break;
      }
      case "REMOVE_BOT": {
        if (!player.isHost || room.phase !== "LOBBY") return;
        const target = room.players.get(msg.botId);
        if (target && target.isBot) {
          room.players.delete(msg.botId);
          room.botAI.delete(msg.botId);
          this.broadcastState(room);
        }
        break;
      }
      case "START_GAME": {
        if (!player.isHost || room.phase !== "LOBBY") return;
        if (room.players.size < 3) {
          this.send(ws, { type: "ERROR", message: "Need at least 3 players (add bots or invite friends)." });
          return;
        }
        this.startMatch(room);
        break;
      }
      case "MOVE": {
        if (room.phase !== "PLAYING" || player.inVentId !== null) return;
        const map = getMap(room.settings.mapId);
        const rects = player.alive ? getAllSolidRects(map, room.doors, Date.now()) : [];
        const resolved = player.alive ? resolveCircleRectCollision(msg.x, msg.y, PLAYER_RADIUS, rects) : {
          x: Math.max(80, Math.min(map.width - 80, msg.x)),
          y: Math.max(120, Math.min(map.height - 120, msg.y))
        };
        player.x = resolved.x;
        player.y = resolved.y;
        player.vx = msg.vx;
        player.vy = msg.vy;
        player.facing = msg.facing >= 0 ? 1 : -1;
        this.broadcast(
          room,
          {
            type: "PLAYER_MOVED",
            playerId: player.id,
            x: player.x,
            y: player.y,
            vx: player.vx,
            vy: player.vy,
            facing: player.facing
          },
          player.id
        );
        break;
      }
      case "COMPLETE_TASK": {
        if (room.phase !== "PLAYING" || player.role === "IMPOSTOR") return;
        const task = player.tasks.find((t) => t.id === msg.taskId);
        if (!task || task.completed) return;
        task.completed = true;
        this.broadcast(room, { type: "SOUND_EVENT", event: "TASK" });
        this.evaluateWin(room);
        this.broadcastState(room);
        break;
      }
      case "KILL": {
        if (room.phase !== "PLAYING" || player.role !== "IMPOSTOR") return;
        const target = room.players.get(msg.targetId);
        if (!target || !canPlayerKill(player, target)) return;
        this.executeKill(room, player, target);
        break;
      }
      case "SHERIFF_SHOOT": {
        if (room.phase !== "PLAYING" || player.role !== "SHERIFF") return;
        const target = room.players.get(msg.targetId);
        if (!target || !canPlayerKill(player, target)) return;
        this.executeKill(room, player, target);
        break;
      }
      case "REPORT_BODY": {
        if (room.phase !== "PLAYING" || !player.alive) return;
        const body = room.bodies.find((b) => b.id === msg.bodyId && !b.reported);
        if (!body) return;
        if (distSq(player.x, player.y, body.x, body.y) > 170 * 170) return;
        this.startMeeting(room, player, "BODY", body.colorId);
        break;
      }
      case "CALL_MEETING": {
        if (room.phase !== "PLAYING" || !player.alive || player.emergencyUsed) return;
        if (room.sabotage.active !== null) return;
        const map = getMap(room.settings.mapId);
        if (distSq(player.x, player.y, map.meetingButton.x, map.meetingButton.y) > 150 * 150) return;
        player.emergencyUsed = true;
        this.startMeeting(room, player, "EMERGENCY", null);
        break;
      }
      case "SEND_CHAT": {
        if (room.phase !== "MEETING" && room.phase !== "LOBBY") return;
        if (room.phase === "MEETING" && !player.alive) return;
        const text = msg.text.trim().slice(0, 160);
        if (!text) return;
        const chatMsg = {
          id: makeId("msg"),
          senderId: player.id,
          senderName: player.name,
          colorId: player.colorId,
          text,
          timestamp: Date.now()
        };
        room.chat.push(chatMsg);
        this.broadcast(room, { type: "CHAT_MESSAGE", message: chatMsg });
        break;
      }
      case "CAST_VOTE": {
        if (room.phase !== "MEETING" || !player.alive || player.hasVoted) return;
        if (msg.targetId !== "SKIP") {
          const target = room.players.get(msg.targetId);
          if (!target || !target.alive) return;
        }
        player.hasVoted = true;
        room.votes[player.id] = msg.targetId;
        this.checkAllVoted(room);
        this.broadcastState(room);
        break;
      }
      case "ENTER_VENT": {
        if (room.phase !== "PLAYING" || !player.alive) return;
        if (player.role !== "IMPOSTOR" && player.role !== "ENGINEER") return;
        const map = getMap(room.settings.mapId);
        const vent = map.vents.find((v) => v.id === msg.ventId);
        if (!vent || distSq(player.x, player.y, vent.x, vent.y) > 120 * 120) return;
        player.inVentId = vent.id;
        player.x = vent.x;
        player.y = vent.y;
        this.broadcast(room, { type: "SOUND_EVENT", event: "VENT" });
        this.broadcastState(room);
        break;
      }
      case "HOP_VENT": {
        if (room.phase !== "PLAYING" || !player.alive || !player.inVentId) return;
        const map = getMap(room.settings.mapId);
        const current = map.vents.find((v) => v.id === player.inVentId);
        const next = map.vents.find((v) => v.id === msg.ventId);
        if (!current || !next || current.groupId !== next.groupId) return;
        player.inVentId = next.id;
        player.x = next.x;
        player.y = next.y;
        this.broadcast(room, { type: "SOUND_EVENT", event: "VENT" });
        this.broadcastState(room);
        break;
      }
      case "EXIT_VENT": {
        if (!player.inVentId) return;
        player.inVentId = null;
        this.broadcast(room, { type: "SOUND_EVENT", event: "VENT" });
        this.broadcastState(room);
        break;
      }
      case "USE_TELEPORTER": {
        if (room.phase !== "PLAYING" || !player.alive) return;
        const map = getMap(room.settings.mapId);
        const pad = map.teleporters.find((t) => t.id === msg.teleporterId);
        if (!pad || distSq(player.x, player.y, pad.x, pad.y) > 110 * 110) return;
        const dest = map.teleporters.find((t) => t.id === pad.targetId);
        if (!dest) return;
        player.x = dest.x;
        player.y = dest.y;
        this.broadcast(room, { type: "SOUND_EVENT", event: "TELEPORT" });
        this.broadcastState(room);
        break;
      }
      case "TRIGGER_SABOTAGE": {
        if (room.phase !== "PLAYING" || player.role !== "IMPOSTOR") return;
        if (room.sabotage.active !== null || room.sabotage.cooldownRemaining > 0) return;
        room.sabotage = {
          active: msg.sabotage,
          timerRemaining: msg.sabotage === "OXYGEN" ? 40 : 0,
          fixProgress: 0,
          fixedNodes: [],
          cooldownRemaining: 20
        };
        this.broadcast(room, { type: "SOUND_EVENT", event: "SABOTAGE" });
        this.broadcastState(room);
        break;
      }
      case "FIX_SABOTAGE": {
        if (room.phase !== "PLAYING" || !player.alive || !room.sabotage.active) return;
        const map = getMap(room.settings.mapId);
        const node = map.sabotageNodes.find((n) => n.id === msg.nodeId);
        if (!node || node.sabotage !== room.sabotage.active) return;
        if (distSq(player.x, player.y, node.x, node.y) > 130 * 130) return;
        if (!room.sabotage.fixedNodes.includes(node.id)) {
          room.sabotage.fixedNodes.push(node.id);
        }
        const needed = room.sabotage.active === "OXYGEN" ? 2 : 1;
        room.sabotage.fixProgress = room.sabotage.fixedNodes.length / needed;
        if (room.sabotage.fixedNodes.length >= needed) {
          room.sabotage.active = null;
          room.sabotage.timerRemaining = 0;
          room.sabotage.fixedNodes = [];
          room.sabotage.fixProgress = 0;
        }
        this.broadcast(room, { type: "SOUND_EVENT", event: "TASK" });
        this.broadcastState(room);
        break;
      }
      case "LOCK_DOOR": {
        if (room.phase !== "PLAYING" || player.role !== "IMPOSTOR") return;
        const now = Date.now();
        if ((room.doors[msg.doorId] ?? 0) > now) return;
        room.doors[msg.doorId] = now + 1e4;
        this.broadcast(room, { type: "SOUND_EVENT", event: "SABOTAGE" });
        this.broadcastState(room);
        break;
      }
      case "RETURN_TO_LOBBY": {
        if (!player.isHost) return;
        room.phase = "LOBBY";
        room.bodies = [];
        room.votes = {};
        room.ejection = null;
        room.winner = null;
        room.winReason = null;
        room.doors = {};
        room.sabotage = {
          active: null,
          timerRemaining: 0,
          fixProgress: 0,
          fixedNodes: [],
          cooldownRemaining: 0
        };
        const map = getMap(room.settings.mapId);
        let idx = 0;
        for (const p of room.players.values()) {
          const angle = idx / Math.max(1, room.players.size) * Math.PI * 2;
          p.alive = true;
          p.role = "CREWMATE";
          p.inVentId = null;
          p.killCooldownRemaining = 0;
          p.emergencyUsed = false;
          p.hasVoted = false;
          p.tasks = [];
          p.x = map.spawnCenter.x + Math.cos(angle) * 75;
          p.y = map.spawnCenter.y + Math.sin(angle) * 55;
          idx++;
        }
        this.broadcastState(room);
        break;
      }
    }
  }
  handleCreateRoom(ws, msg) {
    const code = generateRoomCode(new Set(this.rooms.keys()));
    const map = getMap(DEFAULT_SETTINGS.mapId);
    const room = {
      code,
      phase: "LOBBY",
      settings: { ...DEFAULT_SETTINGS },
      players: /* @__PURE__ */ new Map(),
      sockets: /* @__PURE__ */ new Map(),
      botAI: /* @__PURE__ */ new Map(),
      bodies: [],
      sabotage: {
        active: null,
        timerRemaining: 0,
        fixProgress: 0,
        fixedNodes: [],
        cooldownRemaining: 0
      },
      doors: {},
      meetingCallerId: null,
      meetingReason: null,
      meetingBodyColorId: null,
      meetingTimer: 0,
      votes: {},
      chat: [],
      ejection: null,
      winner: null,
      winReason: null,
      phaseTimer: 0,
      lastTick: Date.now()
    };
    const playerId = makeId("plr");
    const cleanName = msg.name.trim().slice(0, 14) || "Commander";
    const player = {
      id: playerId,
      name: cleanName,
      colorId: this.pickFreeColor(room, msg.colorId),
      hatId: msg.hatId || "none",
      skinId: msg.skinId || "standard",
      x: map.spawnCenter.x,
      y: map.spawnCenter.y,
      vx: 0,
      vy: 0,
      facing: 1,
      alive: true,
      role: "CREWMATE",
      isHost: true,
      isBot: false,
      connected: true,
      inVentId: null,
      killCooldownRemaining: 0,
      emergencyUsed: false,
      hasVoted: false,
      tasks: [],
      vitalsPulse: 74
    };
    room.players.set(playerId, player);
    room.sockets.set(playerId, ws);
    this.rooms.set(code, room);
    this.socketToPlayer.set(ws, { roomCode: code, playerId });
    if (msg.autostart) {
      for (let i = 0; i < 5; i++) {
        this.spawnBotInRoom(room);
      }
      this.send(ws, { type: "WELCOME", playerId, state: this.toPublicState(room) });
      this.startMatch(room);
      return;
    }
    this.send(ws, { type: "WELCOME", playerId, state: this.toPublicState(room) });
  }
  handleJoinRoom(ws, msg) {
    const code = msg.roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, { type: "ERROR", message: `Room "${code}" not found.` });
      return;
    }
    if (room.phase !== "LOBBY") {
      this.send(ws, { type: "ERROR", message: "Match already in progress." });
      return;
    }
    if (room.players.size >= 10) {
      this.send(ws, { type: "ERROR", message: "Room is full (10/10 players)." });
      return;
    }
    const map = getMap(room.settings.mapId);
    const playerId = makeId("plr");
    const idx = room.players.size;
    const angle = idx / 10 * Math.PI * 2;
    const cleanName = msg.name.trim().slice(0, 14) || `Crew ${idx + 1}`;
    const player = {
      id: playerId,
      name: cleanName,
      colorId: this.pickFreeColor(room, msg.colorId),
      hatId: msg.hatId || "none",
      skinId: msg.skinId || "standard",
      x: map.spawnCenter.x + Math.cos(angle) * 75,
      y: map.spawnCenter.y + Math.sin(angle) * 55,
      vx: 0,
      vy: 0,
      facing: 1,
      alive: true,
      role: "CREWMATE",
      isHost: false,
      isBot: false,
      connected: true,
      inVentId: null,
      killCooldownRemaining: 0,
      emergencyUsed: false,
      hasVoted: false,
      tasks: [],
      vitalsPulse: 72
    };
    room.players.set(playerId, player);
    room.sockets.set(playerId, ws);
    this.socketToPlayer.set(ws, { roomCode: code, playerId });
    this.send(ws, { type: "WELCOME", playerId, state: this.toPublicState(room) });
    this.broadcastState(room);
  }
  spawnBotInRoom(room) {
    const botId = makeId("bot");
    const existingNames = new Set(Array.from(room.players.values()).map((p) => p.name));
    const name = BOT_NAMES.find((n) => !existingNames.has(n)) || `Unit-${room.players.size + 1}`;
    const map = getMap(room.settings.mapId);
    const angle = room.players.size / 10 * Math.PI * 2;
    const bot = {
      id: botId,
      name,
      colorId: this.pickFreeColor(room, ""),
      hatId: BOT_HATS[room.players.size % BOT_HATS.length],
      skinId: BOT_SKINS[room.players.size % BOT_SKINS.length],
      x: map.spawnCenter.x + Math.cos(angle) * 80,
      y: map.spawnCenter.y + Math.sin(angle) * 60,
      vx: 0,
      vy: 0,
      facing: 1,
      alive: true,
      role: "CREWMATE",
      isHost: false,
      isBot: true,
      connected: true,
      inVentId: null,
      killCooldownRemaining: 0,
      emergencyUsed: false,
      hasVoted: false,
      tasks: [],
      vitalsPulse: 68 + Math.floor(Math.random() * 14)
    };
    room.players.set(botId, bot);
    room.botAI.set(botId, {
      targetX: map.spawnCenter.x,
      targetY: map.spawnCenter.y,
      waitUntil: Date.now() + 1e3,
      taskTimer: 0
    });
  }
  startMatch(room) {
    const map = getMap(room.settings.mapId);
    const playerIds = Array.from(room.players.keys());
    const roles = assignRoles(playerIds, room.settings);
    room.bodies = [];
    room.votes = {};
    room.chat = [];
    room.doors = {};
    room.ejection = null;
    room.winner = null;
    room.winReason = null;
    room.sabotage = {
      active: null,
      timerRemaining: 0,
      fixProgress: 0,
      fixedNodes: [],
      cooldownRemaining: 10
    };
    let idx = 0;
    for (const p of room.players.values()) {
      const angle = idx / Math.max(1, room.players.size) * Math.PI * 2;
      p.role = roles[p.id];
      p.alive = true;
      p.inVentId = null;
      p.emergencyUsed = false;
      p.hasVoted = false;
      p.killCooldownRemaining = p.role === "IMPOSTOR" || p.role === "SHERIFF" ? 12 : 0;
      p.x = map.spawnCenter.x + Math.cos(angle) * 85;
      p.y = map.spawnCenter.y + Math.sin(angle) * 65;
      p.vx = 0;
      p.vy = 0;
      p.vitalsPulse = 70 + Math.floor(Math.random() * 16);
      const pool = [...map.tasks].sort(() => Math.random() - 0.5);
      const count = Math.min(room.settings.taskCount, pool.length);
      p.tasks = pool.slice(0, count).map((station) => ({
        id: makeId("task"),
        stationId: station.id,
        kind: station.kind,
        title: station.title,
        roomName: station.roomName,
        x: station.x,
        y: station.y,
        completed: false
      }));
      idx++;
    }
    room.phase = "ROLE_REVEAL";
    room.phaseTimer = 3.2;
    this.broadcastState(room);
  }
  executeKill(room, killer, target) {
    const { killerDies, targetDies } = resolveKillAction(killer, target);
    killer.killCooldownRemaining = room.settings.killCooldown;
    if (targetDies) {
      target.alive = false;
      target.vitalsPulse = 0;
      target.inVentId = null;
      killer.x = target.x;
      killer.y = target.y;
      room.bodies.push({
        id: makeId("body"),
        playerId: target.id,
        playerName: target.name,
        colorId: target.colorId,
        x: target.x,
        y: target.y,
        reported: false
      });
    }
    if (killerDies) {
      killer.alive = false;
      killer.vitalsPulse = 0;
      room.bodies.push({
        id: makeId("body"),
        playerId: killer.id,
        playerName: killer.name,
        colorId: killer.colorId,
        x: killer.x,
        y: killer.y,
        reported: false
      });
    }
    this.broadcast(room, { type: "SOUND_EVENT", event: "KILL" });
    this.evaluateWin(room);
    this.broadcastState(room);
  }
  startMeeting(room, caller, reason, bodyColorId) {
    room.phase = "MEETING";
    room.meetingCallerId = caller.id;
    room.meetingReason = reason;
    room.meetingBodyColorId = bodyColorId;
    room.meetingTimer = room.settings.discussionTime;
    room.votes = {};
    room.doors = {};
    room.bodies = room.bodies.map((b) => ({ ...b, reported: true }));
    const map = getMap(room.settings.mapId);
    let idx = 0;
    for (const p of room.players.values()) {
      const angle = idx / Math.max(1, room.players.size) * Math.PI * 2;
      p.inVentId = null;
      p.hasVoted = false;
      p.x = map.spawnCenter.x + Math.cos(angle) * 85;
      p.y = map.spawnCenter.y + Math.sin(angle) * 65;
      p.vx = 0;
      p.vy = 0;
      idx++;
    }
    room.chat.push({
      id: makeId("sys"),
      senderId: "system",
      senderName: "Station AI",
      colorId: "cyan",
      text: reason === "BODY" ? `${caller.name} reported a fallen crewmate!` : `${caller.name} called an emergency meeting!`,
      timestamp: Date.now(),
      isSystem: true
    });
    this.broadcast(room, { type: "SOUND_EVENT", event: "ALARM" });
    this.broadcastState(room);
  }
  checkAllVoted(room) {
    const alivePlayers = Array.from(room.players.values()).filter((p) => p.alive);
    const allVoted = alivePlayers.every((p) => p.hasVoted);
    if (allVoted) {
      this.concludeMeeting(room);
    }
  }
  concludeMeeting(room) {
    const players = Array.from(room.players.values());
    const result = tallyVotes(room.votes, players);
    room.ejection = result;
    if (result.ejectedPlayerId) {
      const target = room.players.get(result.ejectedPlayerId);
      if (target) {
        target.alive = false;
        target.vitalsPulse = 0;
      }
    }
    room.phase = "EJECTION";
    room.phaseTimer = 4.2;
    this.broadcastState(room);
  }
  evaluateWin(room) {
    if (room.phase === "LOBBY" || room.phase === "GAME_OVER") return true;
    const players = Array.from(room.players.values());
    const o2Expired = room.sabotage.active === "OXYGEN" && room.sabotage.timerRemaining <= 0;
    const result = checkWinCondition(players, o2Expired);
    if (result) {
      room.phase = "GAME_OVER";
      room.winner = result.winner;
      room.winReason = result.reason;
      return true;
    }
    return false;
  }
  tickAllRooms() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const dt = Math.min(0.1, (now - room.lastTick) / 1e3);
      room.lastTick = now;
      if (room.phase === "ROLE_REVEAL") {
        room.phaseTimer -= dt;
        if (room.phaseTimer <= 0) {
          room.phase = "PLAYING";
          this.broadcastState(room);
        }
        continue;
      }
      if (room.phase === "EJECTION") {
        room.phaseTimer -= dt;
        if (room.phaseTimer <= 0) {
          room.ejection = null;
          if (!this.evaluateWin(room)) {
            room.phase = "PLAYING";
            for (const p of room.players.values()) {
              if (p.role === "IMPOSTOR" || p.role === "SHERIFF") {
                p.killCooldownRemaining = room.settings.killCooldown;
              }
            }
          }
          this.broadcastState(room);
        }
        continue;
      }
      if (room.phase === "MEETING") {
        room.meetingTimer -= dt;
        if (room.meetingTimer < room.settings.discussionTime - 4) {
          let botVoted = false;
          for (const p of room.players.values()) {
            if (p.isBot && p.alive && !p.hasVoted && Math.random() < 0.08) {
              const aliveOthers = Array.from(room.players.values()).filter(
                (o) => o.alive && o.id !== p.id
              );
              const pick = Math.random() < 0.45 || aliveOthers.length === 0 ? "SKIP" : aliveOthers[Math.floor(Math.random() * aliveOthers.length)].id;
              p.hasVoted = true;
              room.votes[p.id] = pick;
              botVoted = true;
            }
          }
          if (botVoted) {
            this.checkAllVoted(room);
            this.broadcastState(room);
          }
        }
        if (room.phase === "MEETING" && room.meetingTimer <= 0) {
          this.concludeMeeting(room);
        }
        continue;
      }
      if (room.phase === "PLAYING") {
        let needsSync = false;
        for (const p of room.players.values()) {
          if (p.killCooldownRemaining > 0) {
            p.killCooldownRemaining = Math.max(0, p.killCooldownRemaining - dt);
          }
        }
        if (room.sabotage.cooldownRemaining > 0) {
          room.sabotage.cooldownRemaining = Math.max(0, room.sabotage.cooldownRemaining - dt);
        }
        if (room.sabotage.active === "OXYGEN") {
          const prevSec = Math.ceil(room.sabotage.timerRemaining);
          room.sabotage.timerRemaining = Math.max(0, room.sabotage.timerRemaining - dt);
          if (Math.ceil(room.sabotage.timerRemaining) !== prevSec) {
            needsSync = true;
          }
          if (room.sabotage.timerRemaining <= 0) {
            this.evaluateWin(room);
            needsSync = true;
          }
        }
        if (room.phase === "PLAYING") {
          const botUpdated = this.updateBots(room, dt, now);
          if (botUpdated) needsSync = true;
        }
        if (needsSync) {
          this.broadcastState(room);
        }
      }
    }
  }
  updateBots(room, dt, now) {
    const map = getMap(room.settings.mapId);
    const rects = getAllSolidRects(map, room.doors, now);
    let stateChanged = false;
    for (const bot of room.players.values()) {
      if (!bot.isBot) continue;
      let ai = room.botAI.get(bot.id);
      if (!ai) {
        ai = { targetX: map.spawnCenter.x, targetY: map.spawnCenter.y, waitUntil: now, taskTimer: 0 };
        room.botAI.set(bot.id, ai);
      }
      if (bot.alive && Math.random() < 0.04) {
        const body = findNearestReportableBody(bot, room.bodies);
        if (body) {
          this.startMeeting(room, bot, "BODY", body.colorId);
          return true;
        }
      }
      if (bot.alive && bot.role === "IMPOSTOR" && bot.killCooldownRemaining <= 0) {
        const prey = Array.from(room.players.values()).find((p) => canPlayerKill(bot, p));
        if (prey && Math.random() < 0.12) {
          this.executeKill(room, bot, prey);
          return true;
        }
      }
      const d2 = distSq(bot.x, bot.y, ai.targetX, ai.targetY);
      if (d2 < 32 * 32) {
        bot.vx = 0;
        bot.vy = 0;
        if (now > ai.waitUntil) {
          const incompleteTask = bot.tasks.find((t) => !t.completed);
          if (bot.role !== "IMPOSTOR" && incompleteTask && distSq(bot.x, bot.y, incompleteTask.x, incompleteTask.y) < 90 * 90) {
            incompleteTask.completed = true;
            this.evaluateWin(room);
            stateChanged = true;
          }
          if (bot.role !== "IMPOSTOR" && incompleteTask && Math.random() < 0.75) {
            ai.targetX = incompleteTask.x;
            ai.targetY = incompleteTask.y;
          } else {
            const roomPick = map.rooms[Math.floor(Math.random() * map.rooms.length)];
            ai.targetX = roomPick.x + 60 + Math.random() * Math.max(40, roomPick.w - 120);
            ai.targetY = roomPick.y + 60 + Math.random() * Math.max(40, roomPick.h - 120);
          }
          ai.waitUntil = now + 1200 + Math.random() * 1800;
        }
      } else {
        const dx = ai.targetX - bot.x;
        const dy = ai.targetY - bot.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const speed = BASE_SPEED * room.settings.playerSpeed * 0.82;
        const vx = dx / dist * speed;
        const vy = dy / dist * speed;
        const nextX = bot.x + vx * dt;
        const nextY = bot.y + vy * dt;
        const resolved = bot.alive ? resolveCircleRectCollision(nextX, nextY, PLAYER_RADIUS, rects) : { x: nextX, y: nextY };
        if (distSq(bot.x, bot.y, resolved.x, resolved.y) < 1) {
          const roomPick = map.rooms[Math.floor(Math.random() * map.rooms.length)];
          ai.targetX = roomPick.x + roomPick.w * 0.5;
          ai.targetY = roomPick.y + roomPick.h * 0.5;
        }
        bot.x = resolved.x;
        bot.y = resolved.y;
        bot.vx = vx;
        bot.vy = vy;
        bot.facing = vx >= 0 ? 1 : -1;
        this.broadcast(room, {
          type: "PLAYER_MOVED",
          playerId: bot.id,
          x: bot.x,
          y: bot.y,
          vx: bot.vx,
          vy: bot.vy,
          facing: bot.facing
        });
      }
    }
    return stateChanged;
  }
};

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const PORT = 3e3;
  app.use(express.json());
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "suspect-zero" });
  });
  const wss = new WebSocketServer({ server, path: "/ws" });
  const roomManager = new GameRoomManager();
  wss.on("connection", (ws) => {
    ws.on("message", (data) => {
      roomManager.handleMessage(ws, data.toString());
    });
    ws.on("close", () => {
      roomManager.handleDisconnect(ws);
    });
  });
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Suspect Zero server listening on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
