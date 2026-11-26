import { useEffect, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface Asteroid {
  id: number;
  x: number;
  y: number;
  size: number;
}

export function AsteroidsTask({ onComplete }: { onComplete: () => void }) {
  const [destroyed, setDestroyed] = useState(0);
  const [targets, setTargets] = useState<Asteroid[]>(() =>
    Array.from({ length: 3 }, (_, i) => ({
      id: i + 1,
      x: 15 + Math.random() * 70,
      y: 15 + Math.random() * 70,
      size: 36 + Math.random() * 14,
    }))
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setTargets((prev) =>
        prev.map((a) => ({
          ...a,
          x: 12 + ((a.x + 7 + Math.random() * 8) % 74),
          y: 15 + ((a.y + 4 + Math.random() * 10) % 68),
        }))
      );
    }, 650);
    return () => clearInterval(timer);
  }, []);

  const hitAsteroid = (id: number) => {
    soundEngine.playClick();
    const nextCount = destroyed + 1;
    setDestroyed(nextCount);
    if (nextCount >= 5) {
      setTimeout(onComplete, 180);
      return;
    }
    setTargets((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              id: Math.random(),
              x: 14 + Math.random() * 72,
              y: 14 + Math.random() * 72,
              size: 36 + Math.random() * 14,
            }
          : a
      )
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span>Tap 5 orbital targets to clear flight path</span>
        <span className="font-mono-num font-bold text-emerald-400">{destroyed}/5</span>
      </div>
      <div className="relative h-56 w-full overflow-hidden rounded-xl border border-emerald-500/30 bg-[#051411]">
        {/* Crosshair lines */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-emerald-500/20" />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-emerald-500/20" />

        {targets.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-label="Shoot asteroid"
            onClick={() => hitAsteroid(a.id)}
            style={{
              left: `${a.x}%`,
              top: `${a.y}%`,
              width: `${a.size}px`,
              height: `${a.size}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className="absolute flex items-center justify-center rounded-full border-2 border-amber-400 bg-amber-900/70 text-[10px] font-bold text-amber-200 transition-all duration-300 hover:scale-110 active:scale-90"
          >
            TARGET
          </button>
        ))}
      </div>
    </div>
  );
}
