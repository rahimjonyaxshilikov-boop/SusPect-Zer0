import { useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

export function SwipeCardTask({ onComplete }: { onComplete: () => void }) {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('Slide card smoothly from left to right');
  const draggingRef = useRef(false);
  const startTimeRef = useRef(0);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const handlePointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    startTimeRef.current = performance.now();
    setProgress(0);
    setStatus('Swiping...');
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left - 36) / Math.max(1, rect.width - 72)));
    setProgress(pct);
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const elapsed = performance.now() - startTimeRef.current;

    if (progress < 0.85) {
      setStatus('Incomplete swipe — drag all the way right');
      setProgress(0);
    } else if (elapsed < 180) {
      setStatus('Too fast! Swipe steadily');
      setProgress(0);
    } else if (elapsed > 2600) {
      setStatus('Too slow! Try a crisp steady swipe');
      setProgress(0);
    } else {
      soundEngine.playClick();
      setStatus('Accepted!');
      setProgress(1);
      setTimeout(onComplete, 250);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-center text-xs font-semibold text-sky-300">
        {status}
      </div>

      <div
        ref={trackRef}
        className="relative h-24 w-full rounded-xl border border-slate-700 bg-slate-900 p-2"
      >
        <div className="pointer-events-none absolute inset-x-4 top-1/2 h-1 -translate-y-1/2 rounded bg-slate-700" />
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{ left: `${8 + progress * 74}%` }}
          className="absolute top-3 bottom-3 flex w-24 cursor-grab items-center justify-center rounded-lg border-2 border-sky-300 bg-sky-600 text-xs font-bold text-white shadow-lg active:cursor-grabbing"
        >
          ID CARD
        </button>
      </div>
    </div>
  );
}
