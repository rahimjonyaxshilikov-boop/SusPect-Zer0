import type { WebSocket } from 'ws';
import { getMap } from '../shared/maps';
import {
  assignRoles,
  BASE_SPEED,
  calculateTaskProgress,
  canPlayerKill,
  checkWinCondition,
  distSq,
  findNearestReportableBody,
  getAllSolidRects,
  PLAYER_RADIUS,
  resolveCircleRectCollision,
  resolveKillAction,
  tallyVotes,
} from '../shared/rules';
import {
  DEFAULT_SETTINGS,
  PLAYER_COLORS,
  type ChatMessage,
  type ClientMessage,
  type DeadBody,
  type GamePhase,
  type GameSettings,
  type HatId,
  type PlayerState,
  type PlayerTask,
  type RoomPublicState,
  type SabotageState,
  type ServerMessage,
  type SkinId,
} from '../shared/types';

interface BotAIState {
  targetX: number;
  targetY: number;
  waitUntil: number;
  taskTimer: number;
}

interface InternalRoom {
  code: string;
  phase: GamePhase;
  settings: GameSettings;
  players: Map<string, PlayerState>;
  sockets: Map<string, WebSocket>;
  botAI: Map<string, BotAIState>;
  bodies: DeadBody[];
  sabotage: SabotageState;
  doors: Record<string, number>;
  meetingCallerId: string | null;
  meetingReason: 'EMERGENCY' | 'BODY' | null;
  meetingBodyColorId: string | null;
  meetingTimer: number;
  votes: Record<string, string | 'SKIP'>;
  chat: ChatMessage[];
  ejection: RoomPublicState['ejection'];
  winner: 'CREWMATES' | 'IMPOSTORS' | null;
  winReason: string | null;
  phaseTimer: number;
  lastTick: number;
}

const BOT_NAMES = ['Nova', 'Vex', 'Kael', 'Lyra', 'Orion', 'Zed', 'Echo', 'Flux', 'Aria', 'Jax'];
const BOT_HATS: HatId[] = ['none', 'visor_cap', 'antenna', 'beanie', 'goggles', 'horns'];
const BOT_SKINS: SkinId[] = ['standard', 'tactical', 'lab_coat', 'cyber_suit', 'arctic'];

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function generateRoomCode(existing: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

export class GameRoomManager {
  private rooms = new Map<string, InternalRoom>();
  private socketToPlayer = new Map<WebSocket, { roomCode: string; playerId: string }>();
  private tickInterval: NodeJS.Timeout;

  constructor() {
    this.tickInterval = setInterval(() => this.tickAllRooms(), 50); // 20 Hz
  }

  public destroy(): void {
    clearInterval(this.tickInterval);
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private broadcast(room: InternalRoom, msg: ServerMessage, excludePlayerId?: string): void {
    const payload = JSON.stringify(msg);
    for (const [pid, ws] of room.sockets.entries()) {
      if (pid === excludePlayerId) continue;
      if (ws.readyState === ws.OPEN) {
        ws.send(payload);
      }
    }
  }

  private toPublicState(room: InternalRoom): RoomPublicState {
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
      serverTime: Date.now(),
    };
  }

  private broadcastState(room: InternalRoom): void {
    this.broadcast(room, { type: 'STATE_SYNC', state: this.toPublicState(room) });
  }

  private pickFreeColor(room: InternalRoom, preferred: string): string {
    const used = new Set(Array.from(room.players.values()).map((p) => p.colorId));
    if (!used.has(preferred) && PLAYER_COLORS.some((c) => c.id === preferred)) {
      return preferred;
    }
    const free = PLAYER_COLORS.find((c) => !used.has(c.id));
    return free ? free.id : PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)].id;
  }

  public handleDisconnect(ws: WebSocket): void {
    const meta = this.socketToPlayer.get(ws);
    if (!meta) return;
    this.socketToPlayer.delete(ws);

    const room = this.rooms.get(meta.roomCode);
    if (!room) return;

    room.sockets.delete(meta.playerId);
    const player = room.players.get(meta.playerId);
    if (!player) return;

    if (room.phase === 'LOBBY') {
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

  public handleMessage(ws: WebSocket, raw: string): void {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      return;
    }

    if (msg.type === 'CREATE_ROOM') {
      this.handleCreateRoom(ws, msg);
      return;
    }

    if (msg.type === 'JOIN_ROOM') {
      this.handleJoinRoom(ws, msg);
      return;
    }

    const meta = this.socketToPlayer.get(ws);
    if (!meta) {
      this.send(ws, { type: 'ERROR', message: 'Not connected to a room.' });
      return;
    }

    const room = this.rooms.get(meta.roomCode);
    if (!room) {
      this.send(ws, { type: 'ERROR', message: 'Room no longer exists.' });
      return;
    }

    const player = room.players.get(meta.playerId);
    if (!player) return;

    switch (msg.type) {
      case 'UPDATE_PROFILE': {
        if (room.phase !== 'LOBBY') return;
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

      case 'UPDATE_SETTINGS': {
        if (!player.isHost || room.phase !== 'LOBBY') return;
        room.settings = { ...room.settings, ...msg.settings };
        this.broadcastState(room);
        break;
      }

      case 'ADD_BOT': {
        if (!player.isHost || room.phase !== 'LOBBY') return;
        if (room.players.size >= 10) return;
        this.spawnBotInRoom(room);
        this.broadcastState(room);
        break;
      }

      case 'REMOVE_BOT': {
        if (!player.isHost || room.phase !== 'LOBBY') return;
        const target = room.players.get(msg.botId);
        if (target && target.isBot) {
          room.players.delete(msg.botId);
          room.botAI.delete(msg.botId);
          this.broadcastState(room);
        }
        break;
      }

      case 'START_GAME': {
        if (!player.isHost || room.phase !== 'LOBBY') return;
        if (room.players.size < 3) {
          this.send(ws, { type: 'ERROR', message: 'Need at least 3 players (add bots or invite friends).' });
          return;
        }
        this.startMatch(room);
        break;
      }

      case 'MOVE': {
        if (room.phase !== 'PLAYING' || player.inVentId !== null) return;
        const map = getMap(room.settings.mapId);
        const rects = player.alive ? getAllSolidRects(map, room.doors, Date.now()) : [];
        const resolved = player.alive
          ? resolveCircleRectCollision(msg.x, msg.y, PLAYER_RADIUS, rects)
          : {
              x: Math.max(80, Math.min(map.width - 80, msg.x)),
              y: Math.max(120, Math.min(map.height - 120, msg.y)),
            };
        player.x = resolved.x;
        player.y = resolved.y;
        player.vx = msg.vx;
        player.vy = msg.vy;
        player.facing = msg.facing >= 0 ? 1 : -1;

        this.broadcast(
          room,
          {
            type: 'PLAYER_MOVED',
            playerId: player.id,
            x: player.x,
            y: player.y,
            vx: player.vx,
            vy: player.vy,
            facing: player.facing,
          },
          player.id
        );
        break;
      }

      case 'COMPLETE_TASK': {
        if (room.phase !== 'PLAYING' || player.role === 'IMPOSTOR') return;
        const task = player.tasks.find((t) => t.id === msg.taskId);
        if (!task || task.completed) return;
        task.completed = true;
        this.broadcast(room, { type: 'SOUND_EVENT', event: 'TASK' });
        this.evaluateWin(room);
        this.broadcastState(room);
        break;
      }

      case 'KILL': {
        if (room.phase !== 'PLAYING' || player.role !== 'IMPOSTOR') return;
        const target = room.players.get(msg.targetId);
        if (!target || !canPlayerKill(player, target)) return;
        this.executeKill(room, player, target);
        break;
      }

      case 'SHERIFF_SHOOT': {
        if (room.phase !== 'PLAYING' || player.role !== 'SHERIFF') return;
        const target = room.players.get(msg.targetId);
        if (!target || !canPlayerKill(player, target)) return;
        this.executeKill(room, player, target);
        break;
      }

      case 'REPORT_BODY': {
        if (room.phase !== 'PLAYING' || !player.alive) return;
        const body = room.bodies.find((b) => b.id === msg.bodyId && !b.reported);
        if (!body) return;
        if (distSq(player.x, player.y, body.x, body.y) > 170 * 170) return;
        this.startMeeting(room, player, 'BODY', body.colorId);
        break;
      }

      case 'CALL_MEETING': {
        if (room.phase !== 'PLAYING' || !player.alive || player.emergencyUsed) return;
        if (room.sabotage.active !== null) return;
        const map = getMap(room.settings.mapId);
        if (distSq(player.x, player.y, map.meetingButton.x, map.meetingButton.y) > 150 * 150) return;
        player.emergencyUsed = true;
        this.startMeeting(room, player, 'EMERGENCY', null);
        break;
      }

      case 'SEND_CHAT': {
        if (room.phase !== 'MEETING' && room.phase !== 'LOBBY') return;
        if (room.phase === 'MEETING' && !player.alive) return;
        const text = msg.text.trim().slice(0, 160);
        if (!text) return;
        const chatMsg: ChatMessage = {
          id: makeId('msg'),
          senderId: player.id,
          senderName: player.name,
          colorId: player.colorId,
          text,
          timestamp: Date.now(),
        };
        room.chat.push(chatMsg);
        this.broadcast(room, { type: 'CHAT_MESSAGE', message: chatMsg });
        break;
      }

      case 'CAST_VOTE': {
        if (room.phase !== 'MEETING' || !player.alive || player.hasVoted) return;
        if (msg.targetId !== 'SKIP') {
          const target = room.players.get(msg.targetId);
          if (!target || !target.alive) return;
        }
        player.hasVoted = true;
        room.votes[player.id] = msg.targetId;
        this.checkAllVoted(room);
        this.broadcastState(room);
        break;
      }

      case 'ENTER_VENT': {
        if (room.phase !== 'PLAYING' || !player.alive) return;
        if (player.role !== 'IMPOSTOR' && player.role !== 'ENGINEER') return;
        const map = getMap(room.settings.mapId);
        const vent = map.vents.find((v) => v.id === msg.ventId);
        if (!vent || distSq(player.x, player.y, vent.x, vent.y) > 120 * 120) return;
        player.inVentId = vent.id;
        player.x = vent.x;
        player.y = vent.y;
        this.broadcast(room, { type: 'SOUND_EVENT', event: 'VENT' });
        this.broadcastState(room);
        break;
      }

      case 'HOP_VENT': {
        if (room.phase !== 'PLAYING' || !player.alive || !player.inVentId) return;
        const map = getMap(room.settings.mapId);
        const current = map.vents.find((v) => v.id === player.inVentId);
        const next = map.vents.find((v) => v.id === msg.ventId);
        if (!current || !next || current.groupId !== next.groupId) return;
        player.inVentId = next.id;
        player.x = next.x;
        player.y = next.y;
        this.broadcast(room, { type: 'SOUND_EVENT', event: 'VENT' });
        this.broadcastState(room);
        break;
      }

      case 'EXIT_VENT': {
        if (!player.inVentId) return;
        player.inVentId = null;
        this.broadcast(room, { type: 'SOUND_EVENT', event: 'VENT' });
        this.broadcastState(room);
        break;
      }

      case 'USE_TELEPORTER': {
        if (room.phase !== 'PLAYING' || !player.alive) return;
        const map = getMap(room.settings.mapId);
        const pad = map.teleporters.find((t) => t.id === msg.teleporterId);
        if (!pad || distSq(player.x, player.y, pad.x, pad.y) > 110 * 110) return;
        const dest = map.teleporters.find((t) => t.id === pad.targetId);
        if (!dest) return;
        player.x = dest.x;
        player.y = dest.y;
        this.broadcast(room, { type: 'SOUND_EVENT', event: 'TELEPORT' });
        this.broadcastState(room);
        break;
      }

      case 'TRIGGER_SABOTAGE': {
        if (room.phase !== 'PLAYING' || player.role !== 'IMPOSTOR') return;
        if (room.sabotage.active !== null || room.sabotage.cooldownRemaining > 0) return;
        room.sabotage = {
          active: msg.sabotage,
          timerRemaining: msg.sabotage === 'OXYGEN' ? 40 : 0,
          fixProgress: 0,
          fixedNodes: [],
          cooldownRemaining: 20,
        };
        this.broadcast(room, { type: 'SOUND_EVENT', event: 'SABOTAGE' });
        this.broadcastState(room);
        break;
      }

      case 'FIX_SABOTAGE': {
        if (room.phase !== 'PLAYING' || !player.alive || !room.sabotage.active) return;
        const map = getMap(room.settings.mapId);
        const node = map.sabotageNodes.find((n) => n.id === msg.nodeId);
        if (!node || node.sabotage !== room.sabotage.active) return;
        if (distSq(player.x, player.y, node.x, node.y) > 130 * 130) return;
        if (!room.sabotage.fixedNodes.includes(node.id)) {
          room.sabotage.fixedNodes.push(node.id);
        }
        const needed = room.sabotage.active === 'OXYGEN' ? 2 : 1;
        room.sabotage.fixProgress = room.sabotage.fixedNodes.length / needed;
        if (room.sabotage.fixedNodes.length >= needed) {
          room.sabotage.active = null;
          room.sabotage.timerRemaining = 0;
          room.sabotage.fixedNodes = [];
          room.sabotage.fixProgress = 0;
        }
        this.broadcast(room, { type: 'SOUND_EVENT', event: 'TASK' });
        this.broadcastState(room);
        break;
      }

      case 'LOCK_DOOR': {
        if (room.phase !== 'PLAYING' || player.role !== 'IMPOSTOR') return;
        const now = Date.now();
        if ((room.doors[msg.doorId] ?? 0) > now) return;
        room.doors[msg.doorId] = now + 10_000;
        this.broadcast(room, { type: 'SOUND_EVENT', event: 'SABOTAGE' });
        this.broadcastState(room);
        break;
      }

      case 'RETURN_TO_LOBBY': {
        if (!player.isHost) return;
        room.phase = 'LOBBY';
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
          cooldownRemaining: 0,
        };
        const map = getMap(room.settings.mapId);
        let idx = 0;
        for (const p of room.players.values()) {
          const angle = (idx / Math.max(1, room.players.size)) * Math.PI * 2;
          p.alive = true;
          p.role = 'CREWMATE';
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

  private handleCreateRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'CREATE_ROOM' }>
  ): void {
    const code = generateRoomCode(new Set(this.rooms.keys()));
    const map = getMap(DEFAULT_SETTINGS.mapId);
    const room: InternalRoom = {
      code,
      phase: 'LOBBY',
      settings: { ...DEFAULT_SETTINGS },
      players: new Map(),
      sockets: new Map(),
      botAI: new Map(),
      bodies: [],
      sabotage: {
        active: null,
        timerRemaining: 0,
        fixProgress: 0,
        fixedNodes: [],
        cooldownRemaining: 0,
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
      lastTick: Date.now(),
    };

    const playerId = makeId('plr');
    const cleanName = msg.name.trim().slice(0, 14) || 'Commander';
    const player: PlayerState = {
      id: playerId,
      name: cleanName,
      colorId: this.pickFreeColor(room, msg.colorId),
      hatId: msg.hatId || 'none',
      skinId: msg.skinId || 'standard',
      x: map.spawnCenter.x,
      y: map.spawnCenter.y,
      vx: 0,
      vy: 0,
      facing: 1,
      alive: true,
      role: 'CREWMATE',
      isHost: true,
      isBot: false,
      connected: true,
      inVentId: null,
      killCooldownRemaining: 0,
      emergencyUsed: false,
      hasVoted: false,
      tasks: [],
      vitalsPulse: 74,
    };

    room.players.set(playerId, player);
    room.sockets.set(playerId, ws);
    this.rooms.set(code, room);
    this.socketToPlayer.set(ws, { roomCode: code, playerId });

    if (msg.autostart) {
      for (let i = 0; i < 5; i++) {
        this.spawnBotInRoom(room);
      }
      this.send(ws, { type: 'WELCOME', playerId, state: this.toPublicState(room) });
      this.startMatch(room);
      return;
    }

    this.send(ws, { type: 'WELCOME', playerId, state: this.toPublicState(room) });
  }

  private handleJoinRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'JOIN_ROOM' }>
  ): void {
    const code = msg.roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, { type: 'ERROR', message: `Room "${code}" not found.` });
      return;
    }
    if (room.phase !== 'LOBBY') {
      this.send(ws, { type: 'ERROR', message: 'Match already in progress.' });
      return;
    }
    if (room.players.size >= 10) {
      this.send(ws, { type: 'ERROR', message: 'Room is full (10/10 players).' });
      return;
    }

    const map = getMap(room.settings.mapId);
    const playerId = makeId('plr');
    const idx = room.players.size;
    const angle = (idx / 10) * Math.PI * 2;
    const cleanName = msg.name.trim().slice(0, 14) || `Crew ${idx + 1}`;
    const player: PlayerState = {
      id: playerId,
      name: cleanName,
      colorId: this.pickFreeColor(room, msg.colorId),
      hatId: msg.hatId || 'none',
      skinId: msg.skinId || 'standard',
      x: map.spawnCenter.x + Math.cos(angle) * 75,
      y: map.spawnCenter.y + Math.sin(angle) * 55,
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
    };

    room.players.set(playerId, player);
    room.sockets.set(playerId, ws);
    this.socketToPlayer.set(ws, { roomCode: code, playerId });

    this.send(ws, { type: 'WELCOME', playerId, state: this.toPublicState(room) });
    this.broadcastState(room);
  }

  private spawnBotInRoom(room: InternalRoom): void {
    const botId = makeId('bot');
    const existingNames = new Set(Array.from(room.players.values()).map((p) => p.name));
    const name = BOT_NAMES.find((n) => !existingNames.has(n)) || `Unit-${room.players.size + 1}`;
    const map = getMap(room.settings.mapId);
    const angle = (room.players.size / 10) * Math.PI * 2;
    const bot: PlayerState = {
      id: botId,
      name,
      colorId: this.pickFreeColor(room, ''),
      hatId: BOT_HATS[room.players.size % BOT_HATS.length],
      skinId: BOT_SKINS[room.players.size % BOT_SKINS.length],
      x: map.spawnCenter.x + Math.cos(angle) * 80,
      y: map.spawnCenter.y + Math.sin(angle) * 60,
      vx: 0,
      vy: 0,
      facing: 1,
      alive: true,
      role: 'CREWMATE',
      isHost: false,
      isBot: true,
      connected: true,
      inVentId: null,
      killCooldownRemaining: 0,
      emergencyUsed: false,
      hasVoted: false,
      tasks: [],
      vitalsPulse: 68 + Math.floor(Math.random() * 14),
    };
    room.players.set(botId, bot);
    room.botAI.set(botId, {
      targetX: map.spawnCenter.x,
      targetY: map.spawnCenter.y,
      waitUntil: Date.now() + 1000,
      taskTimer: 0,
    });
  }

  private startMatch(room: InternalRoom): void {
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
      cooldownRemaining: 10,
    };

    const spawnSolids = getAllSolidRects(map, {}, 0);
    let idx = 0;
    for (const p of room.players.values()) {
      const angle = (idx / Math.max(1, room.players.size)) * Math.PI * 2;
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
      p.killCooldownRemaining = p.role === 'IMPOSTOR' || p.role === 'SHERIFF' ? 12 : 0;
      p.x = safePos.x;
      p.y = safePos.y;
      p.vx = 0;
      p.vy = 0;
      p.vitalsPulse = 70 + Math.floor(Math.random() * 16);

      // Assign randomized tasks from the map
      const pool = [...map.tasks].sort(() => Math.random() - 0.5);
      const count = Math.min(room.settings.taskCount, pool.length);
      p.tasks = pool.slice(0, count).map((station): PlayerTask => ({
        id: makeId('task'),
        stationId: station.id,
        kind: station.kind,
        title: station.title,
        roomName: station.roomName,
        x: station.x,
        y: station.y,
        completed: false,
      }));
      idx++;
    }

    room.phase = 'ROLE_REVEAL';
    room.phaseTimer = 3.2;
    this.broadcastState(room);
  }

  private executeKill(room: InternalRoom, killer: PlayerState, target: PlayerState): void {
    const { killerDies, targetDies } = resolveKillAction(killer, target);
    killer.killCooldownRemaining = room.settings.killCooldown;

    if (targetDies) {
      target.alive = false;
      target.vitalsPulse = 0;
      target.inVentId = null;
      killer.x = target.x;
      killer.y = target.y;
      room.bodies.push({
        id: makeId('body'),
        playerId: target.id,
        playerName: target.name,
        colorId: target.colorId,
        x: target.x,
        y: target.y,
        reported: false,
      });
    }

    if (killerDies) {
      killer.alive = false;
      killer.vitalsPulse = 0;
      room.bodies.push({
        id: makeId('body'),
        playerId: killer.id,
        playerName: killer.name,
        colorId: killer.colorId,
        x: killer.x,
        y: killer.y,
        reported: false,
      });
    }

    this.broadcast(room, { type: 'SOUND_EVENT', event: 'KILL' });
    this.evaluateWin(room);
    this.broadcastState(room);
  }

  private startMeeting(
    room: InternalRoom,
    caller: PlayerState,
    reason: 'EMERGENCY' | 'BODY',
    bodyColorId: string | null
  ): void {
    room.phase = 'MEETING';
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
      const angle = (idx / Math.max(1, room.players.size)) * Math.PI * 2;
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
      id: makeId('sys'),
      senderId: 'system',
      senderName: 'Station AI',
      colorId: 'cyan',
      text:
        reason === 'BODY'
          ? `${caller.name} reported a fallen crewmate!`
          : `${caller.name} called an emergency meeting!`,
      timestamp: Date.now(),
      isSystem: true,
    });

    this.broadcast(room, { type: 'SOUND_EVENT', event: 'ALARM' });
    this.broadcastState(room);
  }

  private checkAllVoted(room: InternalRoom): void {
    const alivePlayers = Array.from(room.players.values()).filter((p) => p.alive);
    const allVoted = alivePlayers.every((p) => p.hasVoted);
    if (allVoted) {
      this.concludeMeeting(room);
    }
  }

  private concludeMeeting(room: InternalRoom): void {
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

    room.phase = 'EJECTION';
    room.phaseTimer = 4.2;
    this.broadcastState(room);
  }

  private evaluateWin(room: InternalRoom): boolean {
    if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') return true;
    const players = Array.from(room.players.values());
    const o2Expired = room.sabotage.active === 'OXYGEN' && room.sabotage.timerRemaining <= 0;
    const result = checkWinCondition(players, o2Expired);
    if (result) {
      room.phase = 'GAME_OVER';
      room.winner = result.winner;
      room.winReason = result.reason;
      return true;
    }
    return false;
  }

  private tickAllRooms(): void {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const dt = Math.min(0.1, (now - room.lastTick) / 1000);
      room.lastTick = now;

      if (room.phase === 'ROLE_REVEAL') {
        room.phaseTimer -= dt;
        if (room.phaseTimer <= 0) {
          room.phase = 'PLAYING';
          this.broadcastState(room);
        }
        continue;
      }

      if (room.phase === 'EJECTION') {
        room.phaseTimer -= dt;
        if (room.phaseTimer <= 0) {
          room.ejection = null;
          if (!this.evaluateWin(room)) {
            room.phase = 'PLAYING';
            for (const p of room.players.values()) {
              if (p.role === 'IMPOSTOR' || p.role === 'SHERIFF') {
                p.killCooldownRemaining = room.settings.killCooldown;
              }
            }
          }
          this.broadcastState(room);
        }
        continue;
      }

      if (room.phase === 'MEETING') {
        room.meetingTimer -= dt;
        // Bots cast votes after a few seconds
        if (room.meetingTimer < room.settings.discussionTime - 4) {
          let botVoted = false;
          for (const p of room.players.values()) {
            if (p.isBot && p.alive && !p.hasVoted && Math.random() < 0.08) {
              const aliveOthers = Array.from(room.players.values()).filter(
                (o) => o.alive && o.id !== p.id
              );
              const pick =
                Math.random() < 0.45 || aliveOthers.length === 0
                  ? 'SKIP'
                  : aliveOthers[Math.floor(Math.random() * aliveOthers.length)].id;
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
        if (room.phase === 'MEETING' && room.meetingTimer <= 0) {
          this.concludeMeeting(room);
        }
        continue;
      }

      if (room.phase === 'PLAYING') {
        let needsSync = false;

        // Cooldowns & Sabotage O2 timer
        for (const p of room.players.values()) {
          if (p.killCooldownRemaining > 0) {
            p.killCooldownRemaining = Math.max(0, p.killCooldownRemaining - dt);
          }
        }

        if (room.sabotage.cooldownRemaining > 0) {
          room.sabotage.cooldownRemaining = Math.max(0, room.sabotage.cooldownRemaining - dt);
        }

        if (room.sabotage.active === 'OXYGEN') {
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

        // Update AI Bots
        if (room.phase === 'PLAYING') {
          const botUpdated = this.updateBots(room, dt, now);
          if (botUpdated) needsSync = true;
        }

        if (needsSync) {
          this.broadcastState(room);
        }
      }
    }
  }

  private updateBots(room: InternalRoom, dt: number, now: number): boolean {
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

      // Report nearby body occasionally
      if (bot.alive && Math.random() < 0.04) {
        const body = findNearestReportableBody(bot, room.bodies);
        if (body) {
          this.startMeeting(room, bot, 'BODY', body.colorId);
          return true;
        }
      }

      // Impostor bot kill opportunity
      if (bot.alive && bot.role === 'IMPOSTOR' && bot.killCooldownRemaining <= 0) {
        const prey = Array.from(room.players.values()).find((p) => canPlayerKill(bot, p));
        if (prey && Math.random() < 0.12) {
          this.executeKill(room, bot, prey);
          return true;
        }
      }

      // Pick destination if waiting or arrived
      const d2 = distSq(bot.x, bot.y, ai.targetX, ai.targetY);
      if (d2 < 32 * 32) {
        bot.vx = 0;
        bot.vy = 0;
        if (now > ai.waitUntil) {
          const incompleteTask = bot.tasks.find((t) => !t.completed);
          if (bot.role !== 'IMPOSTOR' && incompleteTask && distSq(bot.x, bot.y, incompleteTask.x, incompleteTask.y) < 90 * 90) {
            incompleteTask.completed = true;
            this.evaluateWin(room);
            stateChanged = true;
          }

          if (bot.role !== 'IMPOSTOR' && incompleteTask && Math.random() < 0.75) {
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
        const vx = (dx / dist) * speed;
        const vy = (dy / dist) * speed;
        const nextX = bot.x + vx * dt;
        const nextY = bot.y + vy * dt;
        const resolved = bot.alive
          ? resolveCircleRectCollision(nextX, nextY, PLAYER_RADIUS, rects)
          : { x: nextX, y: nextY };

        // If stuck against enclosed wall, route through a doorway or pick a room center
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
          type: 'PLAYER_MOVED',
          playerId: bot.id,
          x: bot.x,
          y: bot.y,
          vx: bot.vx,
          vy: bot.vy,
          facing: bot.facing,
        });
      }
    }

    return stateChanged;
  }
}
