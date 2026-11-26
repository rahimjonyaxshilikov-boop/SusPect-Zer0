import { useEffect, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

export function ReactorSimonTask({ onComplete }: { onComplete: () => void }) {
  const [sequence] = useState<number[]>(() =>
    Array.from({ length: 4 }, () => Math.floor(Math.random() * 9))
  );
  const [showingIdx, setShowingIdx] = useState<number | null>(null);
  const [isShowing, setIsShowing] = useState(true);
  const [userStep, setUserStep] = useState(0);
  const [round, setRound] = useState(1);

  useEffect(() => {
    let cancelled = false;
    setIsShowing(true);
    const playSeq = async () => {
      for (let i = 0; i < round; i++) {
        if (cancelled) return;
        await new Promise((r) => setTimeout(r, 240));
        setShowingIdx(sequence[i]);
        await new Promise((r) => setTimeout(r, 340));
        setShowingIdx(null);
      }
      if (!cancelled) {
        setIsShowing(false);
        setUserStep(0);
      }
    };
    playSeq();
    return () => {
      cancelled = true;
    };
  }, [round, sequence]);

  const handleTap = (idx: number) => {
    if (isShowing) return;
    soundEngine.playClick();
    if (sequence[userStep] === idx) {
      const nextStep = userStep + 1;
      if (nextStep >= round) {
        if (round >= sequence.length) {
          setTimeout(onComplete, 200);
        } else {
          setRound((r) => r + 1);
        }
      } else {
        setUserStep(nextStep);
      }
    } else {
      setRound(1);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span>{isShowing ? 'Watch reactor pulse...' : 'Repeat the sequence'}</span>
        <span className="font-mono-num font-bold text-sky-400">
          Stage {round}/{sequence.length}
        </span>
      </div>
      <div className="mx-auto grid w-56 grid-cols-3 gap-2 rounded-xl border border-slate-700 bg-slate-950 p-3">
        {Array.from({ length: 9 }, (_, i) => {
          const lit = showingIdx === i;
          return (
            <button
              key={i}
              type="button"
              disabled={isShowing}
              aria-label={`Reactor pad ${i + 1}`}
              onClick={() => handleTap(i)}
              className={`h-14 rounded-lg border transition-colors ${
                lit
                  ? 'border-sky-200 bg-sky-400'
                  : 'border-slate-700 bg-slate-800 hover:bg-slate-700 active:bg-sky-500'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
