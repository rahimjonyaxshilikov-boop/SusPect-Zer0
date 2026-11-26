import { useMemo, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

const WIRE_COLORS = [
  { id: 'red', hex: '#ef4444', label: 'Red' },
  { id: 'blue', hex: '#3b82f6', label: 'Blue' },
  { id: 'yellow', hex: '#facc15', label: 'Yellow' },
  { id: 'pink', hex: '#ec4899', label: 'Magenta' },
];

export function WiringTask({ onComplete }: { onComplete: () => void }) {
  const rightOrder = useMemo(() => {
    const arr = [...WIRE_COLORS];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, []);

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);

  const handleRightTap = (id: string) => {
    if (!selectedLeft || matched.includes(id)) return;
    if (selectedLeft === id) {
      soundEngine.playClick();
      const next = [...matched, id];
      setMatched(next);
      setSelectedLeft(null);
      if (next.length === WIRE_COLORS.length) {
        setTimeout(onComplete, 220);
      }
    } else {
      setSelectedLeft(null);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-300">
        Tap a left terminal, then tap its matching color on the right ({matched.length}/4).
      </p>
      <div className="relative grid grid-cols-2 gap-14 rounded-xl border border-slate-700 bg-slate-950 p-4">
        <div className="space-y-3">
          {WIRE_COLORS.map((w) => {
            const done = matched.includes(w.id);
            const active = selectedLeft === w.id;
            return (
              <button
                key={w.id}
                type="button"
                disabled={done}
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedLeft(w.id);
                }}
                className={`flex h-10 w-full items-center justify-between rounded-lg border-2 px-3 text-xs font-bold transition-transform ${
                  done
                    ? 'border-emerald-400 opacity-50'
                    : active
                    ? 'scale-105 border-white'
                    : 'border-slate-700 hover:border-slate-400'
                }`}
                style={{ backgroundColor: `${w.hex}33`, color: '#fff' }}
              >
                <span>{w.label}</span>
                <span className="h-3 w-5 rounded-sm" style={{ backgroundColor: w.hex }} />
              </button>
            );
          })}
        </div>

        <div className="space-y-3">
          {rightOrder.map((w) => {
            const done = matched.includes(w.id);
            return (
              <button
                key={w.id}
                type="button"
                disabled={done}
                onClick={() => handleRightTap(w.id)}
                className={`flex h-10 w-full items-center justify-between rounded-lg border-2 px-3 text-xs font-bold transition-all ${
                  done
                    ? 'border-emerald-400 opacity-90'
                    : 'border-slate-700 hover:border-white'
                }`}
                style={{ backgroundColor: `${w.hex}33`, color: '#fff' }}
              >
                <span className="h-3 w-5 rounded-sm" style={{ backgroundColor: w.hex }} />
                <span>{done ? 'LINKED' : w.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
