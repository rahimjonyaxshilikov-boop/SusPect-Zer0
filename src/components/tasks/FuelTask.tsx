import { useEffect, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

export function FuelTask({ onComplete }: { onComplete: () => void }) {
  const [holding, setHolding] = useState(false);
  const [fuel, setFuel] = useState(0);

  useEffect(() => {
    if (!holding) return;
    const timer = setInterval(() => {
      setFuel((prev) => {
        const next = Math.min(100, prev + 5);
        if (next >= 100) {
          clearInterval(timer);
          setHolding(false);
          setTimeout(onComplete, 200);
        }
        return next;
      });
    }, 65);
    return () => clearInterval(timer);
  }, [holding, onComplete]);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-center gap-6 rounded-xl border border-slate-700 bg-slate-950 p-5">
        <div className="relative h-36 w-24 overflow-hidden rounded-xl border-2 border-slate-600 bg-slate-900">
          <div
            className="absolute bottom-0 left-0 right-0 bg-amber-500 transition-all duration-75"
            style={{ height: `${fuel}%` }}
          />
          <span className="font-mono-num relative z-10 flex h-full items-center justify-center text-lg font-bold text-white drop-shadow">
            {fuel}%
          </span>
        </div>
        <button
          type="button"
          onPointerDown={() => {
            soundEngine.playClick();
            setHolding(true);
          }}
          onPointerUp={() => setHolding(false)}
          onPointerLeave={() => setHolding(false)}
          className={`h-16 rounded-xl px-6 font-display text-sm font-bold transition-colors ${
            holding ? 'bg-amber-400 text-slate-950' : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
          }`}
        >
          Hold to Pump Fuel
        </button>
      </div>
    </div>
  );
}
