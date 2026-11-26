import { useEffect, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

export function DownloadTask({ onComplete }: { onComplete: () => void }) {
  const [started, setStarted] = useState(false);
  const [pct, setPct] = useState(0);

  useEffect(() => {
    if (!started) return;
    const interval = setInterval(() => {
      setPct((prev) => {
        const next = Math.min(100, prev + 8);
        if (next >= 100) {
          clearInterval(interval);
          setTimeout(onComplete, 220);
        }
        return next;
      });
    }, 120);
    return () => clearInterval(interval);
  }, [started, onComplete]);

  return (
    <div className="space-y-4 text-center">
      <div className="rounded-xl border border-slate-700 bg-slate-950 p-5">
        <div className="font-mono-num text-3xl font-bold text-sky-400">{pct}%</div>
        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-sky-500 transition-all duration-100"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2 text-xs text-slate-400">
          {started ? 'Transmitting encrypted station telemetry...' : 'Ready to sync node'}
        </div>
      </div>

      {!started && (
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setStarted(true);
          }}
          className="w-full rounded-xl bg-sky-500 py-3 font-display text-sm font-bold text-slate-950 hover:bg-sky-400"
        >
          Start Data Transfer
        </button>
      )}
    </div>
  );
}
