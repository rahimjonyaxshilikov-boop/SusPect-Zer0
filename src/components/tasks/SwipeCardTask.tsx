import { useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

export function SwipeCardTask({ onComplete }: { onComplete: () => void }) {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('Slide card smoothly from left to right');
  const draggingRef = useRef(false);
  const progressRef = useRef(0);
  const startTimeRef = useRef(0);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const handlePointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    progressRef.current = 0;
    startTimeRef.current = performance.now();
    setProgress(0);
    setStatus('Swiping...');
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left - 36) / Math.max(1, rect.width - 72)));
    progressRef.current = pct;
    setProgress(pct);
  };

  const finishDrag = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const elapsed = performance.now() - startTimeRef.current;
    const pct = progressRef.current;

    if (pct < 0.82) {
      setStatus('Incomplete swipe — drag all the way right');
      progressRef.current = 0;
      setProgress(0);
    } else if (elapsed < 85) {
      setStatus('Too fast! Swipe steadily');
      progressRef.current = 0;
      setProgress(0);
    } else if (elapsed > 4200) {
      setStatus('Too slow! Try a crisp steady swipe');
      progressRef.current = 0;
      setProgress(0);
    } else {
      soundEngine.playTaskComplete();
      setStatus('Accepted!');
      progressRef.current = 1;
      setProgress(1);
      setTimeout(onComplete, 240);
    }
  };

  return (
    <div className="space-y-4 select-none">
      <div className="rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-center text-xs font-semibold text-sky-300">
        {status}
      </div>

      <div
        ref={trackRef}
        className="relative h-24 w-full touch-none rounded-xl border border-slate-700 bg-slate-900 p-2"
      >
        <div className="pointer-events-none absolute inset-x-4 top-1/2 h-1 -translate-y-1/2 rounded bg-slate-700" />
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          style={{ left: `${8 + progress * 74}%` }}
          className="absolute top-3 bottom-3 flex w-24 touch-none cursor-grab items-center justify-center rounded-lg border-2 border-sky-300 bg-sky-600 text-xs font-bold text-white shadow-lg active:cursor-grabbing"
        >
          ID CARD
        </button>
      </div>
    </div>
  );
}
