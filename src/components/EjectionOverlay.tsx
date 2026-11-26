import { useEffect, useState } from 'react';
import type { EjectionInfo } from '../shared/types';
import { CrewmateAvatar } from './CrewmateAvatar';

export function EjectionOverlay({ ejection }: { ejection: EjectionInfo }) {
  const [drift, setDrift] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setDrift(true));
    return () => cancelAnimationFrame(id);
  }, []);

  let headline = 'No one was ejected (Skipped).';
  if (ejection.reason === 'TIED') {
    headline = 'No one was ejected (Tie vote).';
  } else if (ejection.reason === 'EJECTED' && ejection.ejectedName) {
    const roleLabel =
      ejection.ejectedRole === 'IMPOSTOR' ? 'WAS AN IMPOSTOR' : 'was NOT an Impostor';
    headline = `${ejection.ejectedName} ${roleLabel}.`;
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#03060c] text-center">
      {ejection.ejectedColorId && (
        <div
          className="mb-8 transition-all duration-[3500ms] ease-linear"
          style={{
            transform: drift
              ? 'translateX(42vw) rotate(540deg) scale(0.45)'
              : 'translateX(-42vw) rotate(0deg) scale(1.1)',
          }}
        >
          <CrewmateAvatar colorId={ejection.ejectedColorId} size={78} />
        </div>
      )}

      <h2 className="font-display text-2xl font-bold tracking-wide text-white">
        {headline}
      </h2>
      <p className="font-mono-num mt-2 text-sm text-slate-400">
        {ejection.impostorsRemaining} Impostor{ejection.impostorsRemaining === 1 ? '' : 's'} remain
      </p>
    </div>
  );
}
