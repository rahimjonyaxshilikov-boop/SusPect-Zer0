export type MapId = 'skeld' | 'cyber' | 'subzero';

export type PlayerRole = 'CREWMATE' | 'IMPOSTOR' | 'ENGINEER' | 'SHERIFF' | 'SCIENTIST';

export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'PLAYING'
  | 'MEETING'
  | 'EJECTION'
  | 'GAME_OVER';

export type SabotageType = 'LIGHTS' | 'COMMS' | 'OXYGEN';

export type TaskKind =
  | 'WIRING'
  | 'SWIPE_CARD'
  | 'DOWNLOAD'
  | 'ASTEROIDS'
  | 'REACTOR_SIMON'
  | 'FUEL'
  | 'BIO_SCAN'
  | 'EJECT_TRASH';

export interface PlayerColorOption {
  id: string;
  name: string;
  body: string;
  shade: string;
  visor: string;
}

export const PLAYER_COLORS: PlayerColorOption[] = [
  { id: 'crimson', name: 'Crimson', body: '#e63946', shade: '#9e1c27', visor: '#9ad8ff' },
  { id: 'cobalt', name: 'Cobalt', body: '#2563eb', shade: '#163f9e', visor: '#b6e6ff' },
  { id: 'emerald', name: 'Emerald', body: '#10b981', shade: '#097350', visor: '#c7f9e5' },
  { id: 'amber', name: 'Amber', body: '#f59e0b', shade: '#a86504', visor: '#fff0b3' },
  { id: 'violet', name: 'Violet', body: '#8b5cf6', shade: '#552ca8', visor: '#dfd4ff' },
  { id: 'cyan', name: 'Cyan', body: '#06b6d4', shade: '#057287', visor: '#cffafe' },
  { id: 'rose', name: 'Rose', body: '#ec4899', shade: '#9b1c5f', visor: '#ffd6ec' },
  { id: 'lime', name: 'Lime', body: '#84cc16', shade: '#4e7b08', visor: '#ecfccb' },
  { id: 'coral', name: 'Coral', body: '#f97316', shade: '#a84407', visor: '#ffedd5' },
  { id: 'slate', name: 'Titanium', body: '#64748b', shade: '#3c4758', visor: '#e2e8f0' },
  { id: 'snow', name: 'Frost', body: '#e2e8f0', shade: '#94a3b8', visor: '#7dd3fc' },
  { id: 'obsidian', name: 'Obsidian', body: '#334155', shade: '#1e293b', visor: '#38bdf8' },
];

export const HAT_OPTIONS = [
  { id: 'none', name: 'None' },
  { id: 'visor_cap', name: 'Command Cap' },
  { id: 'antenna', name: 'Comms Antenna' },
  { id: 'crown', name: 'Golden Crown' },
  { id: 'beanie', name: 'Arctic Beanie' },
  { id: 'halo', name: 'Holo Ring' },
  { id: 'goggles', name: 'Lab Goggles' },
  { id: 'horns', name: 'Cyber Horns' },
] as const;

export const SKIN_OPTIONS = [
  { id: 'standard', name: 'EVA Standard' },
  { id: 'tactical', name: 'Tactical Vest' },
  { id: 'lab_coat', name: 'Science Coat' },
  { id: 'cyber_suit', name: 'Cyber Rig' },
  { id: 'arctic', name: 'Thermal Parka' },
  { id: 'captain', name: 'Admiral Trim' },
] as const;

export type HatId = (typeof HAT_OPTIONS)[number]['id'];
export type SkinId = (typeof SKIN_OPTIONS)[number]['id'];

export interface GameSettings {
  mapId: MapId;
  impostorCount: number;
  playerSpeed: number; // multiplier e.g. 1.0
  visionRadius: number; // multiplier e.g. 1.0
  killCooldown: number; // seconds e.g. 22
  taskCount: number; // per crewmate e.g. 5
  meetingCooldown: number; // seconds
  discussionTime: number; // seconds
  enableEngineer: boolean;
  enableSheriff: boolean;
  enableScientist: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  mapId: 'skeld',
  impostorCount: 1,
  playerSpeed: 1.0,
  visionRadius: 1.0,
  killCooldown: 22,
  taskCount: 5,
  meetingCooldown: 15,
  discussionTime: 45,
  enableEngineer: true,
  enableSheriff: true,
  enableScientist: true,
};

export interface PlayerTask {
  id: string;
  stationId: string;
  kind: TaskKind;
  title: string;
  roomName: string;
  x: number;
  y: number;
  completed: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  colorId: string;
  hatId: HatId;
  skinId: SkinId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number; // 1 = right, -1 = left
  alive: boolean;
  role: PlayerRole;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  inVentId: string | null;
  killCooldownRemaining: number;
  emergencyUsed: boolean;
  hasVoted: boolean;
  tasks: PlayerTask[];
  vitalsPulse: number;
}

export interface DeadBody {
  id: string;
  playerId: string;
  playerName: string;
  colorId: string;
  x: number;
  y: number;
  reported: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  colorId: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface SabotageState {
  active: SabotageType | null;
  timerRemaining: number; // for OXYGEN countdown
  fixProgress: number; // 0..1 or nodes fixed
  fixedNodes: string[];
  cooldownRemaining: number;
}

export interface DoorState {
  id: string;
  lockedUntil: number; // epoch ms
}

export interface EjectionInfo {
  ejectedPlayerId: string | null;
  ejectedName: string | null;
  ejectedColorId: string | null;
  ejectedRole: PlayerRole | null;
  reason: 'EJECTED' | 'TIED' | 'SKIPPED';
  impostorsRemaining: number;
}

export interface RoomPublicState {
  roomCode: string;
  phase: GamePhase;
  settings: GameSettings;
  players: PlayerState[];
  bodies: DeadBody[];
  sabotage: SabotageState;
  doors: Record<string, number>; // doorId -> lockedUntil timestamp
  meetingCallerId: string | null;
  meetingReason: 'EMERGENCY' | 'BODY' | null;
  meetingBodyColorId: string | null;
  meetingTimer: number;
  votes: Record<string, string | 'SKIP'>; // voterId -> targetId | 'SKIP'
  chat: ChatMessage[];
  ejection: EjectionInfo | null;
  winner: 'CREWMATES' | 'IMPOSTORS' | null;
  winReason: string | null;
  taskProgress: { completed: number; total: number };
  serverTime: number;
}

// Client -> Server WebSocket Messages
export type ClientMessage =
  | { type: 'CREATE_ROOM'; name: string; colorId: string; hatId: HatId; skinId: SkinId; autostart?: boolean }
  | { type: 'JOIN_ROOM'; roomCode: string; name: string; colorId: string; hatId: HatId; skinId: SkinId }
  | { type: 'UPDATE_PROFILE'; colorId: string; hatId: HatId; skinId: SkinId; name: string }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<GameSettings> }
  | { type: 'ADD_BOT' }
  | { type: 'REMOVE_BOT'; botId: string }
  | { type: 'START_GAME' }
  | { type: 'MOVE'; x: number; y: number; vx: number; vy: number; facing: number }
  | { type: 'COMPLETE_TASK'; taskId: string }
  | { type: 'KILL'; targetId: string }
  | { type: 'SHERIFF_SHOOT'; targetId: string }
  | { type: 'REPORT_BODY'; bodyId: string }
  | { type: 'CALL_MEETING' }
  | { type: 'CAST_VOTE'; targetId: string | 'SKIP' }
  | { type: 'SEND_CHAT'; text: string }
  | { type: 'ENTER_VENT'; ventId: string }
  | { type: 'HOP_VENT'; ventId: string }
  | { type: 'EXIT_VENT' }
  | { type: 'USE_TELEPORTER'; teleporterId: string }
  | { type: 'TRIGGER_SABOTAGE'; sabotage: SabotageType }
  | { type: 'FIX_SABOTAGE'; nodeId: string }
  | { type: 'LOCK_DOOR'; doorId: string }
  | { type: 'RETURN_TO_LOBBY' };

// Server -> Client WebSocket Messages
export type ServerMessage =
  | { type: 'WELCOME'; playerId: string; state: RoomPublicState }
  | { type: 'STATE_SYNC'; state: RoomPublicState }
  | { type: 'PLAYER_MOVED'; playerId: string; x: number; y: number; vx: number; vy: number; facing: number }
  | { type: 'CHAT_MESSAGE'; message: ChatMessage }
  | { type: 'SOUND_EVENT'; event: 'KILL' | 'VENT' | 'ALARM' | 'SABOTAGE' | 'TASK' | 'TELEPORT' }
  | { type: 'ERROR'; message: string };
