import { useEffect, useState } from 'react';

export function PortraitLockOverlay() {
  const [isPortrait, setIsPortrait] = useState(false);

  useEffect(() => {
    const check = () => {
      // Trigger strictly whenever viewport height exceeds width (portrait orientation)
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!isPortrait) return null;

  return (
    <div
      data-testid="portrait-lock-overlay"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060a12] px-8 text-center"
      role="alert"
      aria-live="assertive"
    >
      <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-2xl border border-sky-500/30 bg-slate-900/90 shadow-2xl">
        <svg
          width="48"
          height="48"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="1.8"
          className="animate-rotate-device"
          aria-hidden="true"
        >
          <rect x="6" y="2" width="12" height="20" rx="2.5" />
          <line x1="10" y1="18.5" x2="14" y2="18.5" strokeLinecap="round" />
        </svg>
      </div>
      <h2 className="font-display text-2xl font-bold tracking-wide text-slate-100">
        Rotate Device to Landscape
      </h2>
      <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-400">
        Suspect Zero uses dual-thumb landscape tactical controls. Turn your screen horizontally to continue.
      </p>
    </div>
  );
}
