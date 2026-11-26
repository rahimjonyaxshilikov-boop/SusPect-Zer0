import { useState } from 'react';
import { Copy, Check, Bot, Play, UserMinus, MessageSquare } from 'lucide-react';
import { MAPS } from '../shared/maps';
import {
  HAT_OPTIONS,
  PLAYER_COLORS,
  SKIN_OPTIONS,
  type ClientMessage,
  type HatId,
  type MapId,
  type PlayerState,
  type RoomPublicState,
  type SkinId,
} from '../shared/types';
import { CrewmateAvatar } from './CrewmateAvatar';
import { soundEngine } from '../audio/soundEngine';

interface LobbyScreenProps {
  state: RoomPublicState;
  localPlayer: PlayerState;
  errorMsg: string | null;
  onSend: (msg: ClientMessage) => void;
}

export function LobbyScreen({ state, localPlayer, errorMsg, onSend }: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<'customize' | 'settings' | 'chat'>('customize');
  const [chatText, setChatText] = useState('');

  const takenColors = new Set(
    state.players.filter((p) => p.id !== localPlayer.id).map((p) => p.colorId)
  );

  const handleCopyInvite = async () => {
    soundEngine.playClick();
    const url = `${window.location.origin}?room=${state.roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSend({ type: 'SEND_CHAT', text: chatText });
    setChatText('');
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#080d16] px-5 py-3">
      {/* Compact Header Strip */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-4">
          <h1 className="font-display text-xl font-bold tracking-wide text-white">
            LOBBY · <span className="font-mono-num text-sky-400">{state.roomCode}</span>
          </h1>
          <button
            type="button"
            onClick={handleCopyInvite}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-400 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-sky-400" />}
            {copied ? 'Invite Link Copied' : 'Copy Invite Link'}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono-num text-xs text-slate-400">
            {state.players.length}/10 Players
          </span>
          {localPlayer.isHost && (
            <>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onSend({ type: 'ADD_BOT' });
                }}
                disabled={state.players.length >= 10}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-400 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Bot className="h-3.5 w-3.5 text-sky-400" />
                Add Bot
              </button>
              <button
                type="button"
                data-start="true"
                onClick={() => {
                  soundEngine.playClick();
                  onSend({ type: 'START_GAME' });
                }}
                disabled={state.players.length < 3}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 font-display text-xs font-bold tracking-wider text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Start Match
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="mt-2 rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-1.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Main Two-Column Lobby Workspace */}
      <div className="mt-3 grid min-h-0 flex-1 grid-cols-12 gap-4">
        {/* Left: Player Roster */}
        <div className="col-span-5 flex min-h-0 flex-col rounded-xl border border-slate-800 bg-[#0d1524] p-3">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>Crew Manifest</span>
            <span>Map: {MAPS[state.settings.mapId].name}</span>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pr-1">
            {state.players.map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-2 ${
                  p.id === localPlayer.id
                    ? 'border-sky-500/50 bg-sky-950/30'
                    : 'border-slate-800 bg-slate-900/70'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <CrewmateAvatar
                    colorId={p.colorId}
                    hatId={p.hatId}
                    skinId={p.skinId}
                    size={34}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{p.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {p.isHost ? 'Host' : p.isBot ? 'AI Unit' : 'Player'}
                    </div>
                  </div>
                </div>
                {localPlayer.isHost && p.isBot && (
                  <button
                    type="button"
                    aria-label={`Remove ${p.name}`}
                    onClick={() => onSend({ type: 'REMOVE_BOT', botId: p.id })}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right: Customize / Host Settings / Lobby Chat */}
        <div className="col-span-7 flex min-h-0 flex-col rounded-xl border border-slate-800 bg-[#0d1524] p-3">
          <div className="mb-3 flex items-center gap-1 rounded-lg bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setTab('customize')}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === 'customize' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Suit & Gear
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === 'settings' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Match Rules {localPlayer.isHost ? '' : '(View)'}
            </button>
            <button
              type="button"
              onClick={() => setTab('chat')}
              className={`flex items-center justify-center gap-1.5 flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === 'chat' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Chat ({state.chat.length})
            </button>
          </div>

          {tab === 'customize' && (
            <div className="grid min-h-0 flex-1 grid-cols-12 gap-4 overflow-y-auto">
              <div className="col-span-4 flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                <CrewmateAvatar
                  colorId={localPlayer.colorId}
                  hatId={localPlayer.hatId}
                  skinId={localPlayer.skinId}
                  size={96}
                />
                <span className="mt-2 text-sm font-bold text-white">{localPlayer.name}</span>
              </div>

              <div className="col-span-8 space-y-3">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-slate-400">Suit Color</span>
                  <div className="grid grid-cols-6 gap-1.5">
                    {PLAYER_COLORS.map((c) => {
                      const isTaken = takenColors.has(c.id);
                      const isMine = localPlayer.colorId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={isTaken}
                          aria-label={`Color ${c.name}`}
                          onClick={() =>
                            onSend({
                              type: 'UPDATE_PROFILE',
                              name: localPlayer.name,
                              colorId: c.id,
                              hatId: localPlayer.hatId,
                              skinId: localPlayer.skinId,
                            })
                          }
                          className={`h-7 rounded-md border-2 transition-transform ${
                            isMine
                              ? 'scale-105 border-white'
                              : isTaken
                              ? 'cursor-not-allowed border-transparent opacity-20'
                              : 'border-transparent hover:scale-105'
                          }`}
                          style={{ backgroundColor: c.body }}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="hat-select" className="mb-1 block text-xs font-medium text-slate-400">
                      Headgear
                    </label>
                    <select
                      id="hat-select"
                      value={localPlayer.hatId}
                      onChange={(e) =>
                        onSend({
                          type: 'UPDATE_PROFILE',
                          name: localPlayer.name,
                          colorId: localPlayer.colorId,
                          hatId: e.target.value as HatId,
                          skinId: localPlayer.skinId,
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white outline-none focus:border-sky-400"
                    >
                      {HAT_OPTIONS.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="skin-select" className="mb-1 block text-xs font-medium text-slate-400">
                      Uniform
                    </label>
                    <select
                      id="skin-select"
                      value={localPlayer.skinId}
                      onChange={(e) =>
                        onSend({
                          type: 'UPDATE_PROFILE',
                          name: localPlayer.name,
                          colorId: localPlayer.colorId,
                          hatId: localPlayer.hatId,
                          skinId: e.target.value as SkinId,
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white outline-none focus:border-sky-400"
                    >
                      {SKIN_OPTIONS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 overflow-y-auto pr-1 text-xs">
              <div className="col-span-2">
                <span className="mb-1.5 block font-medium text-slate-400">Facility Map</span>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(MAPS) as MapId[]).map((mId) => {
                    const m = MAPS[mId];
                    const active = state.settings.mapId === mId;
                    return (
                      <button
                        key={mId}
                        type="button"
                        disabled={!localPlayer.isHost}
                        onClick={() => onSend({ type: 'UPDATE_SETTINGS', settings: { mapId: mId } })}
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-sky-400 bg-sky-950/40 text-white'
                            : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <div className="font-display font-bold">{m.name}</div>
                        <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">{m.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                <span className="text-slate-300">Impostors</span>
                <select
                  disabled={!localPlayer.isHost}
                  value={state.settings.impostorCount}
                  onChange={(e) =>
                    onSend({ type: 'UPDATE_SETTINGS', settings: { impostorCount: Number(e.target.value) } })
                  }
                  className="font-mono-num rounded bg-slate-800 px-2 py-1 text-white"
                >
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                  <option value={3}>3</option>
                </select>
              </label>

              <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                <span className="text-slate-300">Player Speed</span>
                <select
                  disabled={!localPlayer.isHost}
                  value={state.settings.playerSpeed}
                  onChange={(e) =>
                    onSend({ type: 'UPDATE_SETTINGS', settings: { playerSpeed: Number(e.target.value) } })
                  }
                  className="font-mono-num rounded bg-slate-800 px-2 py-1 text-white"
                >
                  <option value={0.85}>0.85x</option>
                  <option value={1.0}>1.0x</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                </select>
              </label>

              <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                <span className="text-slate-300">Kill Cooldown</span>
                <select
                  disabled={!localPlayer.isHost}
                  value={state.settings.killCooldown}
                  onChange={(e) =>
                    onSend({ type: 'UPDATE_SETTINGS', settings: { killCooldown: Number(e.target.value) } })
                  }
                  className="font-mono-num rounded bg-slate-800 px-2 py-1 text-white"
                >
                  <option value={15}>15s</option>
                  <option value={22}>22s</option>
                  <option value={30}>30s</option>
                </select>
              </label>

              <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                <span className="text-slate-300">Tasks / Crewmate</span>
                <select
                  disabled={!localPlayer.isHost}
                  value={state.settings.taskCount}
                  onChange={(e) =>
                    onSend({ type: 'UPDATE_SETTINGS', settings: { taskCount: Number(e.target.value) } })
                  }
                  className="font-mono-num rounded bg-slate-800 px-2 py-1 text-white"
                >
                  <option value={3}>3</option>
                  <option value={5}>5</option>
                  <option value={7}>7</option>
                </select>
              </label>

              <div className="col-span-2 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!localPlayer.isHost}
                  onClick={() =>
                    onSend({
                      type: 'UPDATE_SETTINGS',
                      settings: { enableEngineer: !state.settings.enableEngineer },
                    })
                  }
                  className={`rounded-lg border px-2.5 py-2 font-semibold transition-colors ${
                    state.settings.enableEngineer
                      ? 'border-sky-400 bg-sky-950/40 text-sky-200'
                      : 'border-slate-800 bg-slate-900 text-slate-500'
                  }`}
                >
                  Engineer (Vents): {state.settings.enableEngineer ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  disabled={!localPlayer.isHost}
                  onClick={() =>
                    onSend({
                      type: 'UPDATE_SETTINGS',
                      settings: { enableSheriff: !state.settings.enableSheriff },
                    })
                  }
                  className={`rounded-lg border px-2.5 py-2 font-semibold transition-colors ${
                    state.settings.enableSheriff
                      ? 'border-amber-400 bg-amber-950/40 text-amber-200'
                      : 'border-slate-800 bg-slate-900 text-slate-500'
                  }`}
                >
                  Sheriff (Shoot): {state.settings.enableSheriff ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  disabled={!localPlayer.isHost}
                  onClick={() =>
                    onSend({
                      type: 'UPDATE_SETTINGS',
                      settings: { enableScientist: !state.settings.enableScientist },
                    })
                  }
                  className={`rounded-lg border px-2.5 py-2 font-semibold transition-colors ${
                    state.settings.enableScientist
                      ? 'border-emerald-400 bg-emerald-950/40 text-emerald-200'
                      : 'border-slate-800 bg-slate-900 text-slate-500'
                  }`}
                >
                  Scientist (Vitals): {state.settings.enableScientist ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          )}

          {tab === 'chat' && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto rounded-lg bg-slate-900/60 p-2.5">
                {state.chat.length === 0 ? (
                  <p className="text-xs text-slate-500">No messages yet. Say hello to the squad!</p>
                ) : (
                  state.chat.map((m) => (
                    <div key={m.id} className="text-xs">
                      <span className="font-semibold text-sky-400">{m.senderName}: </span>
                      <span className="text-slate-200">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleSendChat} className="flex gap-2">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Message squad..."
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                >
                  Send
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
