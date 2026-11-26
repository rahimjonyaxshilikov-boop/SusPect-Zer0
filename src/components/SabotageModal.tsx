import { X, Zap, Radio, Wind, Lock } from 'lucide-react';
import { getMap } from '../shared/maps';
import type { ClientMessage, RoomPublicState, SabotageType } from '../shared/types';
import { soundEngine } from '../audio/soundEngine';

interface SabotageModalProps {
  state: RoomPublicState;
  onSend: (msg: ClientMessage) => void;
  onClose: () => void;
}

export function SabotageModal({ state, onSend, onClose }: SabotageModalProps) {
  const map = getMap(state.settings.mapId);
  const now = Date.now();
  const canSabotage = state.sabotage.active === null && state.sabotage.cooldownRemaining <= 0;

  const trigger = (sabotage: SabotageType) => {
    soundEngine.playClick();
    onSend({ type: 'TRIGGER_SABOTAGE', sabotage });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sabotage Controls"
    >
      <div className="w-full max-w-xl rounded-2xl border border-rose-500/40 bg-[#0d121f] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div>
            <h3 className="font-display text-base font-bold text-rose-400">
              SABOTAGE & LOCKDOWN
            </h3>
            <p className="text-xs text-slate-400">
              {state.sabotage.active
                ? `Active: ${state.sabotage.active}`
                : state.sabotage.cooldownRemaining > 0
                ? `System Cooldown: ${Math.ceil(state.sabotage.cooldownRemaining)}s`
                : 'Select a critical system or lock station doors'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close sabotage panel"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <button
            type="button"
            disabled={!canSabotage}
            onClick={() => trigger('LIGHTS')}
            className="flex flex-col items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-center hover:bg-amber-900/40 disabled:opacity-40"
          >
            <Zap className="h-6 w-6 text-amber-400" />
            <span className="text-xs font-bold text-white">Cut Lights</span>
            <span className="text-[11px] text-slate-400">Blinds crew vision</span>
          </button>

          <button
            type="button"
            disabled={!canSabotage}
            onClick={() => trigger('OXYGEN')}
            className="flex flex-col items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-center hover:bg-rose-900/40 disabled:opacity-40"
          >
            <Wind className="h-6 w-6 text-rose-400" />
            <span className="text-xs font-bold text-white">Drain Oxygen</span>
            <span className="text-[11px] text-slate-400">40s fatal countdown</span>
          </button>

          <button
            type="button"
            disabled={!canSabotage}
            onClick={() => trigger('COMMS')}
            className="flex flex-col items-center gap-2 rounded-xl border border-purple-500/40 bg-purple-950/30 p-3 text-center hover:bg-purple-900/40 disabled:opacity-40"
          >
            <Radio className="h-6 w-6 text-purple-400" />
            <span className="text-xs font-bold text-white">Jam Comms</span>
            <span className="text-[11px] text-slate-400">Disables cams & tasks</span>
          </button>
        </div>

        <div className="mt-4 border-t border-slate-800 pt-3">
          <div className="mb-2 text-xs font-semibold text-slate-300">
            Lock Bulkhead Doors (10s)
          </div>
          <div className="grid max-h-36 grid-cols-3 gap-2 overflow-y-auto pr-1">
            {map.doors.map((d) => {
              const locked = (state.doors[d.id] ?? 0) > now;
              return (
                <button
                  key={d.id}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    soundEngine.playClick();
                    onSend({ type: 'LOCK_DOOR', doorId: d.id });
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:border-rose-400 disabled:opacity-40"
                >
                  <Lock className="h-3.5 w-3.5 text-rose-400" />
                  <span className="truncate">{locked ? 'Locked' : d.roomName}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
