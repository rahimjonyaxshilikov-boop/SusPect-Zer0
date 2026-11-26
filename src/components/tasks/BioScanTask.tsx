import { useEffect, useRef, useState } from 'react';
import { Fingerprint, ShieldCheck } from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';

interface BioScanTaskProps {
  onComplete: () => void;
}

export function BioScanTask({ onComplete }: BioScanTaskProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const completedRef = useRef(false);

  useEffect(() => {
    if (!holding || done) return;
    let last = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setProgress((prev) => {
        const next = Math.min(100, prev + dt * 46);
        if (next >= 100 && !completedRef.current) {
          completedRef.current = true;
          setDone(true);
          soundEngine.playTaskComplete();
          window.setTimeout(onComplete, 420);
        }
        return next;
      });
      if (!completedRef.current) {
        raf = requestAnimationFrame(step);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [holding, done, onComplete]);

  const pct = Math.round(progress);

  return (
    <div className="space-y-4 select-none">
      <p className="text-xs text-slate-300">
        Press and hold the biometric scanner pad until verification reaches 100%.
      </p>

      <div className="relative overflow-hidden rounded-xl border border-emerald-500/30 bg-slate-950 p-4">
        <div className="mb-3 flex items-center justify-between text-xs">
          <span className="font-semibold text-emerald-300">
            {done ? 'IDENTITY VERIFIED' : holding ? 'SCANNING DNA SEQUENCE...' : 'READY FOR SCAN'}
          </span>
          <span className="font-mono-num font-bold text-emerald-400">{pct}%</span>
        </div>

        <div className="relative h-24 overflow-hidden rounded-lg border border-slate-800 bg-[#061318]">
          {/* Biometric grid bars */}
          <div className="grid h-full grid-cols-12 items-end gap-1.5 px-3 py-3">
            {Array.from({ length: 12 }).map((_, i) => {
              const active = pct >= ((i + 1) / 12) * 100;
              const barHeight = 32 + ((i * 29) % 58);
              return (
                <div
                  key={i}
                  className={`rounded-sm transition-colors duration-150 ${
                    active ? 'bg-emerald-400' : 'bg-slate-800'
                  }`}
                  style={{ height: `${barHeight}%` }}
                />
              );
            })}
          </div>

          {/* Sweeping laser line when holding */}
          {holding && !done && (
            <div
              className="pointer-events-none absolute inset-x-0 h-0.5 bg-emerald-300 shadow-[0_0_10px_#34d399]"
              style={{ top: `${(pct * 3) % 96}%` }}
            />
          )}
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-emerald-400 transition-[width] duration-75"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        onPointerDown={() => {
          if (!done) {
            soundEngine.playClick();
            setHolding(true);
          }
        }}
        onPointerUp={() => setHolding(false)}
        onPointerLeave={() => setHolding(false)}
        onPointerCancel={() => setHolding(false)}
        className={`flex w-full items-center justify-center gap-2.5 rounded-xl border-2 py-3.5 font-display text-sm font-bold transition-colors ${
          done
            ? 'border-emerald-400 bg-emerald-500 text-slate-950'
            : holding
            ? 'border-emerald-400 bg-emerald-950/80 text-emerald-200'
            : 'border-slate-700 bg-slate-900 text-white hover:border-emerald-400'
        }`}
      >
        {done ? <ShieldCheck className="h-5 w-5" /> : <Fingerprint className="h-5 w-5 text-emerald-400" />}
        <span>{done ? 'Scan Complete' : holding ? 'Hold Steady...' : 'Hold to Scan'}</span>
      </button>
    </div>
  );
}
