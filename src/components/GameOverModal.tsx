import type { PlayerState, RoomPublicState } from '../shared/types';
import { CrewmateAvatar } from './CrewmateAvatar';
import { soundEngine } from '../audio/soundEngine';

interface GameOverModalProps {
  state: RoomPublicState;
  localPlayer: PlayerState;
  onPlayAgain: () => void;
}

export function GameOverModal({ state, localPlayer, onPlayAgain }: GameOverModalProps) {
  const crewWon = state.winner === 'CREWMATES';
  const iAmImp = localPlayer.role === 'IMPOSTOR';
  const personalVictory = (crewWon && !iAmImp) || (!crewWon && iAmImp);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Match Result"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-[#0b111e] p-6 text-center shadow-2xl">
        <h2
          className={`font-display text-4xl font-bold tracking-wider ${
            personalVictory ? 'text-sky-400' : 'text-rose-400'
          }`}
        >
          {personalVictory ? 'VICTORY' : 'DEFEAT'}
        </h2>
        <p className="mt-1.5 text-sm font-medium text-slate-300">
          {crewWon ? 'Crewmates Win' : 'Impostors Win'} · {state.winReason}
        </p>

        <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
          <div>
            <div className="text-slate-400">Tasks Completed</div>
            <div className="font-mono-num mt-0.5 text-base font-bold text-white">
              {state.taskProgress.completed}/{state.taskProgress.total}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Survivors</div>
            <div className="font-mono-num mt-0.5 text-base font-bold text-white">
              {state.players.filter((p) => p.alive).length}/{state.players.length}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Your Role</div>
            <div className="mt-0.5 text-base font-bold text-sky-400">{localPlayer.role}</div>
          </div>
        </div>

        <div className="mt-4 grid max-h-44 grid-cols-2 gap-2 overflow-y-auto text-left">
          {state.players.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2"
            >
              <div className="flex items-center gap-2.5">
                <CrewmateAvatar
                  colorId={p.colorId}
                  hatId={p.hatId}
                  skinId={p.skinId}
                  alive={p.alive}
                  size={34}
                />
                <span className="text-xs font-bold text-white">{p.name}</span>
              </div>
              <span
                className={`text-xs font-bold ${
                  p.role === 'IMPOSTOR' ? 'text-rose-400' : 'text-sky-400'
                }`}
              >
                {p.role}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-center">
          {localPlayer.isHost ? (
            <button
              type="button"
              data-start="true"
              onClick={() => {
                soundEngine.playClick();
                onPlayAgain();
              }}
              className="rounded-xl bg-sky-500 px-8 py-3 font-display text-sm font-bold tracking-wider text-slate-950 hover:bg-sky-400"
            >
              Play Again (Return to Lobby)
            </button>
          ) : (
            <span className="text-xs text-slate-400">
              Waiting for host to return squad to lobby...
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
