// server.ts
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer } from "ws";

// src/shared/maps.ts
var WALL_T = 26;
function encloseRoom(room, openings, wallsOut, doorsOut) {
  const { x, y, w, h } = room;
  const buildHorizontalEdge = (edgeY, side) => {
    const gaps = openings.filter((o) => o.side === side).sort((a, b) => a.offset - b.offset);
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
          orientation: "H"
        });
      }
      cursor = gapEnd;
    }
    if (cursor < w) {
      wallsOut.push({ x: x + cursor, y: edgeY, w: w - cursor, h: WALL_T });
    }
  };
  const buildVerticalEdge = (edgeX, side) => {
    const gaps = openings.filter((o) => o.side === side).sort((a, b) => a.offset - b.offset);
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
          orientation: "V"
        });
      }
      cursor = gapEnd;
    }
    if (cursor < limit) {
      wallsOut.push({ x: edgeX, y: y + cursor, w: WALL_T, h: limit - cursor });
    }
  };
  buildHorizontalEdge(y, "N");
  buildHorizontalEdge(y + h - WALL_T, "S");
  buildVerticalEdge(x, "W");
  buildVerticalEdge(x + w - WALL_T, "E");
}
function buildMap1Skeld() {
  const rooms = [
    { id: "cafeteria", name: "Cafeteria", x: 960, y: 180, w: 480, h: 420, floorStyle: "tile", accent: "#38bdf8" },
    { id: "upper_engine", name: "Upper Engine", x: 180, y: 180, w: 380, h: 320, floorStyle: "metal", accent: "#f59e0b" },
    { id: "reactor", name: "Reactor", x: 140, y: 600, w: 280, h: 400, floorStyle: "reactor", accent: "#ef4444" },
    { id: "security", name: "Security", x: 520, y: 660, w: 240, h: 260, floorStyle: "grid", accent: "#a855f7" },
    { id: "lower_engine", name: "Lower Engine", x: 180, y: 1100, w: 380, h: 320, floorStyle: "metal", accent: "#f59e0b" },
    { id: "medbay", name: "MedBay", x: 700, y: 360, w: 210, h: 250, floorStyle: "tile", accent: "#10b981" },
    { id: "electrical", name: "Electrical", x: 760, y: 980, w: 240, h: 280, floorStyle: "grid", accent: "#eab308" },
    { id: "storage", name: "Storage", x: 1050, y: 980, w: 320, h: 420, floorStyle: "metal", accent: "#94a3b8" },
    { id: "admin", name: "Admin", x: 1460, y: 740, w: 280, h: 260, floorStyle: "grid", accent: "#22c55e" },
    { id: "weapons", name: "Weapons", x: 1620, y: 180, w: 360, h: 320, floorStyle: "metal", accent: "#f97316" },
    { id: "o2", name: "O2 Chamber", x: 1520, y: 540, w: 220, h: 160, floorStyle: "tile", accent: "#06b6d4" },
    { id: "navigation", name: "Navigation", x: 1960, y: 620, w: 300, h: 360, floorStyle: "grid", accent: "#3b82f6" },
    { id: "shields", name: "Shields", x: 1700, y: 1100, w: 340, h: 300, floorStyle: "metal", accent: "#06b6d4" },
    { id: "comms", name: "Communications", x: 1420, y: 1140, w: 230, h: 260, floorStyle: "grid", accent: "#ec4899" }
  ];
  const walls = [
    // Outer station hull
    { x: 80, y: 120, w: 2240, h: 32 },
    { x: 80, y: 1448, w: 2240, h: 32 },
    { x: 80, y: 152, w: 32, h: 1296 },
    { x: 2288, y: 152, w: 32, h: 1296 }
  ];
  const doors = [];
  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));
  encloseRoom(byId.cafeteria, [
    { side: "W", offset: 140, size: 140, doorId: "sk_caf_w", doorLabel: "Cafeteria West" },
    { side: "E", offset: 140, size: 140, doorId: "sk_caf_e", doorLabel: "Cafeteria East" },
    { side: "S", offset: 160, size: 160, doorId: "sk_caf_s", doorLabel: "Cafeteria South" }
  ], walls, doors);
  encloseRoom(byId.upper_engine, [
    { side: "E", offset: 90, size: 140, doorId: "sk_ueng_e", doorLabel: "Upper Engine" },
    { side: "S", offset: 120, size: 140, doorId: "sk_ueng_s", doorLabel: "Reactor North" }
  ], walls, doors);
  encloseRoom(byId.reactor, [
    { side: "E", offset: 130, size: 140, doorId: "sk_reac_e", doorLabel: "Reactor Core" }
  ], walls, doors);
  encloseRoom(byId.security, [
    { side: "W", offset: 60, size: 140, doorId: "sk_sec_w", doorLabel: "Security West" },
    { side: "E", offset: 60, size: 140, doorId: "sk_sec_e", doorLabel: "Security East" }
  ], walls, doors);
  encloseRoom(byId.lower_engine, [
    { side: "N", offset: 120, size: 140 },
    { side: "E", offset: 90, size: 140, doorId: "sk_leng_e", doorLabel: "Lower Engine" }
  ], walls, doors);
  encloseRoom(byId.medbay, [
    { side: "N", offset: 40, size: 130, doorId: "sk_med_n", doorLabel: "MedBay Door" }
  ], walls, doors);
  encloseRoom(byId.electrical, [
    { side: "S", offset: 50, size: 140, doorId: "sk_elec_s", doorLabel: "Electrical" }
  ], walls, doors);
  encloseRoom(byId.storage, [
    { side: "N", offset: 90, size: 140, doorId: "sk_stor_n", doorLabel: "Storage North" },
    { side: "W", offset: 140, size: 140 },
    { side: "E", offset: 140, size: 140 }
  ], walls, doors);
  encloseRoom(byId.admin, [
    { side: "W", offset: 60, size: 140, doorId: "sk_adm_w", doorLabel: "Admin West" }
  ], walls, doors);
  encloseRoom(byId.weapons, [
    { side: "W", offset: 90, size: 140, doorId: "sk_wep_w", doorLabel: "Weapons" },
    { side: "S", offset: 110, size: 140 }
  ], walls, doors);
  encloseRoom(byId.o2, [
    { side: "E", offset: 28, size: 108, doorId: "sk_o2_e", doorLabel: "O2 Chamber" }
  ], walls, doors);
  encloseRoom(byId.navigation, [
    { side: "W", offset: 110, size: 140, doorId: "sk_nav_w", doorLabel: "Navigation" }
  ], walls, doors);
  encloseRoom(byId.shields, [
    { side: "N", offset: 100, size: 140, doorId: "sk_shd_n", doorLabel: "Shields" },
    { side: "W", offset: 80, size: 140 }
  ], walls, doors);
  encloseRoom(byId.comms, [
    { side: "N", offset: 45, size: 140, doorId: "sk_com_n", doorLabel: "Comms" }
  ], walls, doors);
  return {
    id: "skeld",
    name: "The Skeld Reborn",
    subtitle: "Enclosed orbital cruiser with 14 walled sectors, sliding airlocks & admin radar",
    themeColor: "#38bdf8",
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
      { id: "t_sk_wiring1", kind: "WIRING", title: "Fix Wiring", roomName: "Electrical", x: 870, y: 1080 },
      { id: "t_sk_wiring2", kind: "WIRING", title: "Fix Wiring", roomName: "Storage", x: 1210, y: 1280 },
      { id: "t_sk_card", kind: "SWIPE_CARD", title: "Swipe Admin Card", roomName: "Admin", x: 1580, y: 795 },
      { id: "t_sk_download", kind: "DOWNLOAD", title: "Download Data", roomName: "Communications", x: 1535, y: 1270 },
      { id: "t_sk_asteroids", kind: "ASTEROIDS", title: "Clear Asteroids", roomName: "Weapons", x: 1800, y: 340 },
      { id: "t_sk_reactor", kind: "REACTOR_SIMON", title: "Start Reactor", roomName: "Reactor", x: 325, y: 800 },
      { id: "t_sk_fuel1", kind: "FUEL", title: "Fuel Upper Engine", roomName: "Upper Engine", x: 350, y: 330 },
      { id: "t_sk_fuel2", kind: "FUEL", title: "Fuel Lower Engine", roomName: "Lower Engine", x: 350, y: 1270 },
      { id: "t_sk_medscan", kind: "BIO_SCAN", title: "Submit Bio-Scan", roomName: "MedBay", x: 805, y: 490 },
      { id: "t_sk_trash", kind: "EJECT_TRASH", title: "Empty O2 Chute", roomName: "O2 Chamber", x: 1610, y: 620 },
      { id: "t_sk_nav", kind: "ASTEROIDS", title: "Chart Course", roomName: "Navigation", x: 2120, y: 800 }
    ],
    vents: [
      { id: "v_sk_med", groupId: "west", x: 755, y: 550, label: "MedBay" },
      { id: "v_sk_elec", groupId: "west", x: 935, y: 1050, label: "Electrical" },
      { id: "v_sk_sec", groupId: "west", x: 580, y: 720, label: "Security" },
      { id: "v_sk_caf", groupId: "east", x: 1360, y: 250, label: "Cafeteria" },
      { id: "v_sk_admin", groupId: "east", x: 1660, y: 940, label: "Admin" },
      { id: "v_sk_nav", groupId: "east", x: 2180, y: 690, label: "Navigation" }
    ],
    teleporters: [],
    cameras: [
      { id: "cam_sk_1", label: "Cafeteria West Hall", x: 930, y: 630, lookAngle: 2.6 },
      { id: "cam_sk_2", label: "Reactor Junction", x: 460, y: 780, lookAngle: 3.14 },
      { id: "cam_sk_3", label: "Admin Crossway", x: 1410, y: 740, lookAngle: 2.3 },
      { id: "cam_sk_4", label: "Navigation Hall", x: 1900, y: 780, lookAngle: 0 }
    ],
    sabotageNodes: [
      { id: "sab_sk_lights", sabotage: "LIGHTS", label: "Breaker Panel", x: 820, y: 1040 },
      { id: "sab_sk_comms", sabotage: "COMMS", label: "Comms Array", x: 1580, y: 1320 },
      { id: "sab_sk_o2_a", sabotage: "OXYGEN", label: "O2 Filter", x: 1580, y: 600 },
      { id: "sab_sk_o2_b", sabotage: "OXYGEN", label: "Admin Filter", x: 1530, y: 920 }
    ],
    props: [
      { kind: "table", x: 1140, y: 330, w: 120, h: 120, solid: true },
      { kind: "reactor_core", x: 185, y: 745, w: 90, h: 110, solid: true },
      { kind: "med_scanner", x: 770, y: 455, w: 72, h: 72, solid: false },
      { kind: "crate", x: 1120, y: 1090, w: 68, h: 68, solid: true },
      { kind: "crate", x: 1230, y: 1180, w: 64, h: 64, solid: true },
      { kind: "console", x: 600, y: 770, w: 80, h: 42, solid: true },
      { kind: "admin_table", x: 1565, y: 840, w: 90, h: 46, solid: true },
      { kind: "console", x: 1750, y: 245, w: 90, h: 46, solid: true }
    ]
  };
}
function buildMap2Cyber() {
  const rooms = [
    { id: "neon_hub", name: "Neon Hub", x: 940, y: 560, w: 520, h: 440, floorStyle: "cyber", accent: "#a855f7" },
    { id: "data_vault", name: "Data Vault", x: 220, y: 200, w: 480, h: 380, floorStyle: "grid", accent: "#38bdf8" },
    { id: "cryo_bay", name: "Cryo Bay", x: 220, y: 980, w: 480, h: 380, floorStyle: "cyber", accent: "#06b6d4" },
    { id: "quantum_lab", name: "Quantum Lab", x: 1700, y: 200, w: 480, h: 380, floorStyle: "cyber", accent: "#ec4899" },
    { id: "laser_array", name: "Laser Array", x: 1700, y: 980, w: 480, h: 380, floorStyle: "reactor", accent: "#f43f5e" },
    { id: "obs_deck", name: "Observation Deck", x: 950, y: 180, w: 500, h: 240, floorStyle: "tile", accent: "#818cf8" },
    { id: "dock_alpha", name: "Dock Alpha", x: 950, y: 1120, w: 500, h: 280, floorStyle: "metal", accent: "#22d3ee" }
  ];
  const walls = [
    { x: 80, y: 120, w: 2240, h: 32 },
    { x: 80, y: 1448, w: 2240, h: 32 },
    { x: 80, y: 152, w: 32, h: 1296 },
    { x: 2288, y: 152, w: 32, h: 1296 },
    // Mid-corridor structural blast dividers
    { x: 240, y: 760, w: 280, h: 32 },
    { x: 1880, y: 760, w: 280, h: 32 }
  ];
  const doors = [];
  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));
  encloseRoom(byId.neon_hub, [
    { side: "N", offset: 185, size: 150, doorId: "cy_hub_n", doorLabel: "Hub North Gate" },
    { side: "S", offset: 185, size: 150, doorId: "cy_hub_s", doorLabel: "Hub South Gate" },
    { side: "W", offset: 145, size: 150, doorId: "cy_hub_w", doorLabel: "Hub West Laser" },
    { side: "E", offset: 145, size: 150, doorId: "cy_hub_e", doorLabel: "Hub East Laser" }
  ], walls, doors);
  encloseRoom(byId.data_vault, [
    { side: "E", offset: 120, size: 140, doorId: "cy_vault_e", doorLabel: "Data Vault East" },
    { side: "S", offset: 170, size: 140, doorId: "cy_vault_s", doorLabel: "Data Vault South" }
  ], walls, doors);
  encloseRoom(byId.cryo_bay, [
    { side: "N", offset: 170, size: 140, doorId: "cy_cryo_n", doorLabel: "Cryo North" },
    { side: "E", offset: 120, size: 140, doorId: "cy_cryo_e", doorLabel: "Cryo East" }
  ], walls, doors);
  encloseRoom(byId.quantum_lab, [
    { side: "W", offset: 120, size: 140, doorId: "cy_quan_w", doorLabel: "Quantum West" },
    { side: "S", offset: 170, size: 140, doorId: "cy_quan_s", doorLabel: "Quantum South" }
  ], walls, doors);
  encloseRoom(byId.laser_array, [
    { side: "N", offset: 170, size: 140, doorId: "cy_las_n", doorLabel: "Laser North" },
    { side: "W", offset: 120, size: 140, doorId: "cy_las_w", doorLabel: "Laser West" }
  ], walls, doors);
  encloseRoom(byId.obs_deck, [
    { side: "S", offset: 175, size: 150, doorId: "cy_obs_s", doorLabel: "Observation Gate" }
  ], walls, doors);
  encloseRoom(byId.dock_alpha, [
    { side: "N", offset: 175, size: 150, doorId: "cy_dock_n", doorLabel: "Dock Alpha Gate" }
  ], walls, doors);
  return {
    id: "cyber",
    name: "Cyber Station",
    subtitle: "Neon-lit walled outpost with laser gates, warp pads & biometric cyber bay",
    themeColor: "#a855f7",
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
      { id: "t_cy_wire1", kind: "WIRING", title: "Reroute Fiber Grid", roomName: "Data Vault", x: 560, y: 310 },
      { id: "t_cy_dl1", kind: "DOWNLOAD", title: "Sync Neural Core", roomName: "Data Vault", x: 540, y: 470 },
      { id: "t_cy_fuel", kind: "FUEL", title: "Refill Cryo Coolant", roomName: "Cryo Bay", x: 500, y: 1180 },
      { id: "t_cy_simon", kind: "REACTOR_SIMON", title: "Calibrate Quantum Matrix", roomName: "Quantum Lab", x: 1940, y: 380 },
      { id: "t_cy_bioscan", kind: "BIO_SCAN", title: "Quantum Bio-Scan", roomName: "Quantum Lab", x: 1800, y: 460 },
      { id: "t_cy_ast", kind: "ASTEROIDS", title: "Target Orbital Debris", roomName: "Observation Deck", x: 1200, y: 280 },
      { id: "t_cy_card", kind: "SWIPE_CARD", title: "Authorize Dock Gate", roomName: "Dock Alpha", x: 1060, y: 1290 },
      { id: "t_cy_trash", kind: "EJECT_TRASH", title: "Purge Dock Chute", roomName: "Dock Alpha", x: 1350, y: 1290 },
      { id: "t_cy_wire2", kind: "WIRING", title: "Tune Laser Conduit", roomName: "Laser Array", x: 2040, y: 1100 },
      { id: "t_cy_dl2", kind: "DOWNLOAD", title: "Decrypt Telemetry", roomName: "Neon Hub", x: 1350, y: 660 }
    ],
    vents: [
      { id: "v_cy_vault", groupId: "alpha", x: 290, y: 510, label: "Data Vault" },
      { id: "v_cy_cryo", groupId: "alpha", x: 290, y: 1060, label: "Cryo Bay" },
      { id: "v_cy_obs", groupId: "beta", x: 1020, y: 260, label: "Observation" },
      { id: "v_cy_quantum", groupId: "beta", x: 2100, y: 270, label: "Quantum Lab" },
      { id: "v_cy_laser", groupId: "beta", x: 2100, y: 1290, label: "Laser Array" }
    ],
    teleporters: [
      { id: "tp_nw", targetId: "tp_se", x: 615, y: 280, label: "Warp NW -> SE", color: "#22d3ee" },
      { id: "tp_se", targetId: "tp_nw", x: 1785, y: 1280, label: "Warp SE -> NW", color: "#22d3ee" },
      { id: "tp_ne", targetId: "tp_sw", x: 1785, y: 280, label: "Warp NE -> SW", color: "#ec4899" },
      { id: "tp_sw", targetId: "tp_ne", x: 615, y: 1280, label: "Warp SW -> NE", color: "#ec4899" }
    ],
    cameras: [
      { id: "cam_cy_1", label: "North Plaza", x: 1200, y: 490, lookAngle: 1.57 },
      { id: "cam_cy_2", label: "West Conduit", x: 760, y: 460, lookAngle: 3.14 },
      { id: "cam_cy_3", label: "East Conduit", x: 1620, y: 460, lookAngle: 0 },
      { id: "cam_cy_4", label: "South Plaza", x: 1200, y: 1060, lookAngle: -1.57 }
    ],
    sabotageNodes: [
      { id: "sab_cy_lights", sabotage: "LIGHTS", label: "Neon Power Relay", x: 350, y: 1280 },
      { id: "sab_cy_comms", sabotage: "COMMS", label: "Firewall Node", x: 1320, y: 1180 },
      { id: "sab_cy_o2_a", sabotage: "OXYGEN", label: "Life Support West", x: 420, y: 500 },
      { id: "sab_cy_o2_b", sabotage: "OXYGEN", label: "Life Support East", x: 1790, y: 1060 }
    ],
    props: [
      { kind: "table", x: 1140, y: 660, w: 120, h: 120, solid: true },
      { kind: "admin_table", x: 1005, y: 800, w: 90, h: 46, solid: true },
      { kind: "server_rack", x: 300, y: 265, w: 74, h: 100, solid: true },
      { kind: "server_rack", x: 400, y: 265, w: 74, h: 100, solid: true },
      { kind: "cryo_pod", x: 320, y: 1100, w: 72, h: 90, solid: true },
      { kind: "med_scanner", x: 1765, y: 425, w: 70, h: 70, solid: false },
      { kind: "reactor_core", x: 1900, y: 1150, w: 96, h: 96, solid: true },
      { kind: "console", x: 1140, y: 1180, w: 80, h: 46, solid: true }
    ]
  };
}
function buildMap3Subzero() {
  const rooms = [
    { id: "atrium", name: "Main Atrium", x: 960, y: 540, w: 480, h: 420, floorStyle: "tile", accent: "#67e8f9" },
    { id: "decon", name: "Decontamination", x: 960, y: 200, w: 480, h: 250, floorStyle: "grid", accent: "#10b981" },
    { id: "courtyard", name: "Snowstorm Courtyard", x: 180, y: 200, w: 660, h: 640, floorStyle: "snow", accent: "#e0f2fe" },
    { id: "drill_bay", name: "Drill Bay", x: 180, y: 940, w: 600, h: 440, floorStyle: "metal", accent: "#f59e0b" },
    { id: "ice_tunnel", name: "Ice Cavern Tunnel", x: 880, y: 1100, w: 640, h: 300, floorStyle: "ice", accent: "#38bdf8" },
    { id: "specimen_lab", name: "Specimen Lab", x: 1580, y: 200, w: 580, h: 460, floorStyle: "tile", accent: "#22c55e" },
    { id: "geothermal", name: "Geothermal Core", x: 1620, y: 820, w: 540, h: 540, floorStyle: "reactor", accent: "#f97316" }
  ];
  const walls = [
    { x: 80, y: 120, w: 2240, h: 32 },
    { x: 80, y: 1448, w: 2240, h: 32 },
    { x: 80, y: 152, w: 32, h: 1296 },
    { x: 2288, y: 152, w: 32, h: 1296 }
  ];
  const doors = [];
  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));
  encloseRoom(byId.atrium, [
    { side: "N", offset: 170, size: 140, doorId: "sz_atr_n", doorLabel: "Decon Airlock" },
    { side: "S", offset: 170, size: 140, doorId: "sz_atr_s", doorLabel: "Tunnel Hatch" },
    { side: "W", offset: 140, size: 140, doorId: "sz_atr_w", doorLabel: "Storm Airlock" },
    { side: "E", offset: 140, size: 140, doorId: "sz_atr_e", doorLabel: "Lab Airlock" }
  ], walls, doors);
  encloseRoom(byId.decon, [
    { side: "S", offset: 170, size: 140, doorId: "sz_dec_s", doorLabel: "Decon Inner" },
    { side: "W", offset: 55, size: 140, doorId: "sz_dec_w", doorLabel: "Courtyard Gate" },
    { side: "E", offset: 55, size: 140, doorId: "sz_dec_e", doorLabel: "Specimen Gate" }
  ], walls, doors);
  encloseRoom(byId.courtyard, [
    { side: "E", offset: 250, size: 150, doorId: "sz_crt_e", doorLabel: "Storm Bulkhead" },
    { side: "S", offset: 250, size: 150, doorId: "sz_crt_s", doorLabel: "Drill Bay Gate" }
  ], walls, doors);
  encloseRoom(byId.drill_bay, [
    { side: "N", offset: 230, size: 150 },
    { side: "E", offset: 150, size: 150, doorId: "sz_drl_e", doorLabel: "Ice Tunnel West" }
  ], walls, doors);
  encloseRoom(byId.ice_tunnel, [
    { side: "N", offset: 250, size: 140 },
    { side: "W", offset: 80, size: 140 },
    { side: "E", offset: 80, size: 140, doorId: "sz_tun_e", doorLabel: "Geothermal Tunnel" }
  ], walls, doors);
  encloseRoom(byId.specimen_lab, [
    { side: "W", offset: 160, size: 140, doorId: "sz_spc_w", doorLabel: "Specimen West" },
    { side: "S", offset: 220, size: 140, doorId: "sz_spc_s", doorLabel: "Geothermal North" }
  ], walls, doors);
  encloseRoom(byId.geothermal, [
    { side: "N", offset: 200, size: 140 },
    { side: "W", offset: 200, size: 140, doorId: "sz_geo_w", doorLabel: "Core West Door" }
  ], walls, doors);
  return {
    id: "subzero",
    name: "Subzero Research Lab",
    subtitle: "Walled arctic outpost with raging snowstorms, airlocks & ice cavern tunnels",
    themeColor: "#67e8f9",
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
      { id: "t_sz_fuel", kind: "FUEL", title: "Refuel Ice Drill", roomName: "Drill Bay", x: 460, y: 1140 },
      { id: "t_sz_trash", kind: "EJECT_TRASH", title: "Clear Drill Hopper", roomName: "Drill Bay", x: 640, y: 1260 },
      { id: "t_sz_simon", kind: "REACTOR_SIMON", title: "Stabilize Geothermal Core", roomName: "Geothermal Core", x: 2040, y: 1100 },
      { id: "t_sz_wire1", kind: "WIRING", title: "Thaw Sensor Conduit", roomName: "Snowstorm Courtyard", x: 480, y: 380 },
      { id: "t_sz_dl1", kind: "DOWNLOAD", title: "Log Weather Telemetry", roomName: "Decontamination", x: 1330, y: 320 },
      { id: "t_sz_card", kind: "SWIPE_CARD", title: "Unlock Bio Containment", roomName: "Specimen Lab", x: 1900, y: 490 },
      { id: "t_sz_bioscan", kind: "BIO_SCAN", title: "Scan Cryo Specimen", roomName: "Specimen Lab", x: 1780, y: 360 },
      { id: "t_sz_ast", kind: "ASTEROIDS", title: "Clear Radar Blips", roomName: "Main Atrium", x: 1350, y: 630 },
      { id: "t_sz_wire2", kind: "WIRING", title: "Repair Tunnel Heaters", roomName: "Ice Cavern Tunnel", x: 1220, y: 1290 }
    ],
    vents: [
      { id: "v_sz_tunnel_w", groupId: "ice", x: 960, y: 1320, label: "Tunnel West" },
      { id: "v_sz_tunnel_e", groupId: "ice", x: 1440, y: 1320, label: "Tunnel East" },
      { id: "v_sz_drill", groupId: "ice", x: 260, y: 1290, label: "Drill Bay" },
      { id: "v_sz_decon", groupId: "lab", x: 1030, y: 280, label: "Decontamination" },
      { id: "v_sz_spec", groupId: "lab", x: 2070, y: 290, label: "Specimen Lab" },
      { id: "v_sz_geo", groupId: "lab", x: 2070, y: 900, label: "Geothermal" }
    ],
    teleporters: [],
    cameras: [
      { id: "cam_sz_1", label: "Storm Airlock", x: 890, y: 560, lookAngle: 3.14 },
      { id: "cam_sz_2", label: "Ice Tunnel", x: 1200, y: 1060, lookAngle: 1.57 },
      { id: "cam_sz_3", label: "Specimen Hall", x: 1520, y: 500, lookAngle: 0 },
      { id: "cam_sz_4", label: "Geothermal Gate", x: 1580, y: 920, lookAngle: 0.8 }
    ],
    sabotageNodes: [
      { id: "sab_sz_lights", sabotage: "LIGHTS", label: "Substation Heater", x: 310, y: 1050 },
      { id: "sab_sz_comms", sabotage: "COMMS", label: "Satellite Dish", x: 350, y: 290 },
      { id: "sab_sz_o2_a", sabotage: "OXYGEN", label: "Thermal Vent A", x: 1720, y: 940 },
      { id: "sab_sz_o2_b", sabotage: "OXYGEN", label: "Thermal Vent B", x: 1050, y: 380 }
    ],
    props: [
      { kind: "table", x: 1140, y: 640, w: 120, h: 120, solid: true },
      { kind: "admin_table", x: 1005, y: 810, w: 90, h: 46, solid: true },
      { kind: "ice_crystal", x: 300, y: 450, w: 64, h: 64, solid: true },
      { kind: "ice_crystal", x: 630, y: 630, w: 72, h: 72, solid: true },
      { kind: "ice_crystal", x: 1020, y: 1180, w: 64, h: 64, solid: true },
      { kind: "reactor_core", x: 1840, y: 1040, w: 100, h: 100, solid: true },
      { kind: "med_scanner", x: 1745, y: 325, w: 72, h: 72, solid: false },
      { kind: "console", x: 1140, y: 315, w: 80, h: 46, solid: true }
    ]
  };
}
var MAPS = {
  skeld: buildMap1Skeld(),
  cyber: buildMap2Cyber(),
  subzero: buildMap3Subzero()
};
function getMap(mapId) {
  return MAPS[mapId] || MAPS.skeld;
}

// src/shared/rules.ts
var PLAYER_RADIUS = 18;
var BASE_SPEED = 245;
var KILL_RANGE = 120;
var REPORT_RANGE = 145;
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

// src/shared/gameRoomManager.ts
var SOCKET_OPEN = 1;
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
    this.rooms.clear();
    this.socketToPlayer.clear();
  }
  send(ws, msg) {
    if (ws.readyState === SOCKET_OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }
  broadcast(room, msg, excludePlayerId) {
    const payload = JSON.stringify(msg);
    for (const [pid, ws] of room.sockets.entries()) {
      if (pid === excludePlayerId) continue;
      if (ws.readyState === SOCKET_OPEN) {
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
        if (distSq(player.x, player.y, map.meetingButton.x, map.meetingButton.y) > 175 * 175) return;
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
        if (!vent || distSq(player.x, player.y, vent.x, vent.y) > 145 * 145) return;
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
        if (!pad || distSq(player.x, player.y, pad.x, pad.y) > 135 * 135) return;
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
        if (distSq(player.x, player.y, node.x, node.y) > 160 * 160) return;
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
    const spawnSolids = getAllSolidRects(map, {}, 0);
    let idx = 0;
    for (const p of room.players.values()) {
      const angle = idx / Math.max(1, room.players.size) * Math.PI * 2;
      const safePos = resolveCircleRectCollision(
        map.spawnCenter.x + Math.cos(angle) * 85,
        map.spawnCenter.y + Math.sin(angle) * 65,
        PLAYER_RADIUS,
        spawnSolids
      );
      p.role = roles[p.id];
      p.alive = true;
      p.inVentId = null;
      p.emergencyUsed = false;
      p.hasVoted = false;
      p.killCooldownRemaining = p.role === "IMPOSTOR" || p.role === "SHERIFF" ? 12 : 0;
      p.x = safePos.x;
      p.y = safePos.y;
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
    const spawnSolids = getAllSolidRects(map, {}, 0);
    let idx = 0;
    for (const p of room.players.values()) {
      const angle = idx / Math.max(1, room.players.size) * Math.PI * 2;
      const safePos = resolveCircleRectCollision(
        map.spawnCenter.x + Math.cos(angle) * 85,
        map.spawnCenter.y + Math.sin(angle) * 65,
        PLAYER_RADIUS,
        spawnSolids
      );
      p.inVentId = null;
      p.hasVoted = false;
      p.x = safePos.x;
      p.y = safePos.y;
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
        if (distSq(bot.x, bot.y, resolved.x, resolved.y) < (speed * dt * 0.35) ** 2) {
          if (map.doors.length > 0 && Math.random() < 0.6) {
            const doorPick = map.doors[Math.floor(Math.random() * map.doors.length)];
            ai.targetX = doorPick.rect.x + doorPick.rect.w * 0.5;
            ai.targetY = doorPick.rect.y + doorPick.rect.h * 0.5;
          } else {
            const roomPick = map.rooms[Math.floor(Math.random() * map.rooms.length)];
            ai.targetX = roomPick.x + roomPick.w * 0.5;
            ai.targetY = roomPick.y + roomPick.h * 0.5;
          }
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
