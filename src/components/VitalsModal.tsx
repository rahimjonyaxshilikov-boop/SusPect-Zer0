import { X, Activity } from 'lucide-react';
import type { PlayerState } from '../shared/types';
import { CrewmateAvatar } from './CrewmateAvatar';

interface VitalsModalProps {
  players: PlayerState[];
  onClose: () => void;
}

export function VitalsModal({ players, onClose }: VitalsModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Crew Vitals Monitor"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-emerald-500/40 bg-[#081312] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-emerald-900/60 pb-2.5">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-emerald-400" />
            <h3 className="font-display text-base font-bold text-emerald-300">
              CREW VITALS TELEMETRY
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close vitals"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-5 gap-2.5">
          {players.map((p) => (
            <div
              key={p.id}
              className={`flex flex-col items-center rounded-xl border p-2.5 ${
                p.alive
                  ? 'border-emerald-500/30 bg-emerald-950/30'
                  : 'border-rose-500/40 bg-rose-950/30'
              }`}
            >
              <CrewmateAvatar colorId={p.colorId} alive={p.alive} size={38} />
              <span className="mt-1.5 w-full truncate text-center text-xs font-bold text-white">
                {p.name}
              </span>
              <span
                className={`font-mono-num mt-1 text-[11px] font-bold ${
                  p.alive ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {p.alive ? `${p.vitalsPulse} BPM` : 'FLATLINE'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
