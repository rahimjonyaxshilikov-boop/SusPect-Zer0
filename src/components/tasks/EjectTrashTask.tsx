import { useRef, useState } from 'react';
import { ArrowDown, Trash2 } from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';

interface EjectTrashTaskProps {
  onComplete: () => void;
}

const DEBRIS_ITEMS = [
  { id: 1, x: 24, y: 20, w: 28, h: 16, rot: -14, color: '#64748b' },
  { id: 2, x: 56, y: 28, w: 22, h: 22, rot: 22, color: '#94a3b8' },
  { id: 3, x: 38, y: 50, w: 32, h: 14, rot: 8, color: '#475569' },
  { id: 4, x: 64, y: 58, w: 20, h: 20, rot: -28, color: '#f59e0b' },
  { id: 5, x: 20, y: 66, w: 24, h: 18, rot: 16, color: '#38bdf8' },
];

export function EjectTrashTask({ onComplete }: EjectTrashTaskProps) {
  const [pullPct, setPullPct] = useState(0);
  const [flushed, setFlushed] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const doneRef = useRef(false);

  const finishFlush = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    draggingRef.current = false;
    setPullPct(100);
    setFlushed(true);
    soundEngine.playTaskComplete();
    window.setTimeout(onComplete, 480);
  };

  const updateFromPointer = (clientY: number) => {
    if (!trackRef.current || doneRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const rel = Math.max(0, Math.min(1, (clientY - rect.top - 18) / Math.max(1, rect.height - 36)));
    const nextPct = Math.round(rel * 100);
    setPullPct(nextPct);
    if (nextPct >= 90) {
      finishFlush();
    }
  };

  return (
    <div className="space-y-4 select-none">
      <p className="text-xs text-slate-300">
        Pull the chute lever all the way down to eject station debris into space.
      </p>

      <div className="grid grid-cols-12 gap-3 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
        {/* Debris Chute Window */}
        <div className="relative col-span-8 h-44 overflow-hidden rounded-lg border border-slate-700 bg-[#050812]">
          <div className="absolute inset-x-0 bottom-0 h-3 bg-gradient-to-t from-amber-500/20 to-transparent" />
          {DEBRIS_ITEMS.map((item) => (
            <div
              key={item.id}
              className="absolute rounded border border-white/15 transition-all duration-300"
              style={{
                left: `${item.x}%`,
                top: flushed ? '120%' : `${item.y + pullPct * 0.25}%`,
                width: `${item.w}px`,
                height: `${item.h}px`,
                backgroundColor: item.color,
                transform: `rotate(${item.rot + (flushed ? 90 : pullPct)}deg)`,
                opacity: flushed ? 0 : 1,
              }}
            />
          ))}

          <div className="absolute inset-x-0 top-2 flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-400">
            <Trash2 className="h-3.5 w-3.5 text-amber-400" />
            <span>{flushed ? 'CHUTE CLEARED' : 'AIRLOCK HOPPER'}</span>
          </div>
        </div>

        {/* Interactive Lever Track */}
        <div className="col-span-4 flex flex-col items-center justify-between">
          <div
            ref={trackRef}
            onPointerDown={(e) => {
              if (doneRef.current) return;
              draggingRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              soundEngine.playClick();
              updateFromPointer(e.clientY);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current || doneRef.current) return;
              updateFromPointer(e.clientY);
            }}
            onPointerUp={() => {
              if (!doneRef.current) {
                draggingRef.current = false;
                setPullPct(0);
              }
            }}
            onPointerCancel={() => {
              if (!doneRef.current) {
                draggingRef.current = false;
                setPullPct(0);
              }
            }}
            className="relative h-36 w-14 touch-none cursor-grab rounded-xl border border-slate-700 bg-slate-900 p-2 active:cursor-grabbing"
          >
            <div className="mx-auto h-full w-2 rounded-full bg-slate-800" />
            <div
              className={`absolute left-1.5 right-1.5 flex h-9 items-center justify-center rounded-lg border-2 font-display text-[11px] font-bold shadow-lg transition-[top] duration-75 ${
                flushed
                  ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                  : 'border-amber-400 bg-amber-500 text-slate-950'
              }`}
              style={{ top: `${6 + (pullPct / 100) * 92}px` }}
            >
              <ArrowDown className="h-4 w-4" />
            </div>
          </div>

          <button
            type="button"
            onClick={finishFlush}
            disabled={flushed}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-800 py-1 text-[11px] font-bold text-slate-200 hover:border-amber-400 disabled:opacity-50"
          >
            {flushed ? 'Flushed' : 'Flush Lever'}
          </button>
        </div>
      </div>
    </div>
  );
}
