import { PLAYER_COLORS, type HatId, type SkinId } from '../shared/types';

interface CrewmateAvatarProps {
  colorId: string;
  hatId?: HatId;
  skinId?: SkinId;
  alive?: boolean;
  size?: number;
}

export function CrewmateAvatar({
  colorId,
  hatId = 'none',
  skinId = 'standard',
  alive = true,
  size = 44,
}: CrewmateAvatarProps) {
  const color = PLAYER_COLORS.find((c) => c.id === colorId) || PLAYER_COLORS[0];

  return (
    <svg
      width={size}
      height={size}
      viewBox="-26 -34 52 58"
      className={alive ? 'shrink-0' : 'shrink-0 opacity-45 grayscale'}
      aria-hidden="true"
    >
      {/* Backpack */}
      <rect x="-20" y="-8" width="9" height="20" rx="4" fill={color.shade} stroke="#090d16" strokeWidth="2.5" />
      {/* Legs */}
      <rect x="-11" y="9" width="9" height="10" rx="4" fill={color.shade} stroke="#090d16" strokeWidth="2.2" />
      <rect x="2" y="9" width="9" height="10" rx="4" fill={color.shade} stroke="#090d16" strokeWidth="2.2" />
      {/* Body */}
      <rect x="-13" y="-17" width="26" height="29" rx="12" fill={color.body} stroke="#090d16" strokeWidth="2.5" />

      {/* Skins */}
      {skinId === 'tactical' && <rect x="-10" y="-1" width="20" height="10" rx="2" fill="#1e293b" />}
      {skinId === 'lab_coat' && <rect x="-10" y="-1" width="20" height="12" rx="2" fill="#f8fafc" />}
      {skinId === 'cyber_suit' && (
        <rect x="-9" y="-1" width="18" height="10" rx="2" fill="none" stroke="#22d3ee" strokeWidth="2" />
      )}
      {skinId === 'captain' && <rect x="-10" y="-3" width="20" height="4" fill="#facc15" />}
      {skinId === 'arctic' && <rect x="-11" y="-2" width="22" height="6" rx="2" fill="#e0f2fe" />}

      {/* Visor */}
      <rect x="-2" y="-13" width="17" height="11" rx="5" fill={color.visor} stroke="#090d16" strokeWidth="2.2" />
      <rect x="3" y="-11" width="8" height="3" rx="1.5" fill="rgba(255,255,255,0.7)" />

      {/* Hats */}
      {hatId === 'crown' && (
        <polygon points="-9,-16 -9,-25 -3,-20 0,-27 4,-20 9,-25 9,-16" fill="#facc15" stroke="#090d16" strokeWidth="1.5" />
      )}
      {hatId === 'visor_cap' && (
        <g>
          <rect x="-11" y="-21" width="22" height="6" rx="2" fill="#1e3a8a" stroke="#090d16" strokeWidth="1.5" />
          <rect x="0" y="-18" width="16" height="4" rx="1" fill="#1e40af" />
        </g>
      )}
      {hatId === 'antenna' && (
        <g>
          <line x1="0" y1="-17" x2="0" y2="-28" stroke="#94a3b8" strokeWidth="2.5" />
          <circle cx="0" cy="-29" r="3.5" fill="#22d3ee" />
        </g>
      )}
      {hatId === 'beanie' && (
        <g>
          <path d="M -11,-16 A 11,11 0 0 1 11,-16 Z" fill="#ef4444" stroke="#090d16" strokeWidth="1.5" />
          <circle cx="0" cy="-27" r="4" fill="#f8fafc" />
        </g>
      )}
      {hatId === 'halo' && (
        <ellipse cx="0" cy="-24" rx="11" ry="3.5" fill="none" stroke="#fde047" strokeWidth="2.5" />
      )}
      {hatId === 'horns' && (
        <g fill="#f43f5e" stroke="#090d16" strokeWidth="1.2">
          <polygon points="-9,-16 -14,-26 -4,-18" />
          <polygon points="9,-16 14,-26 4,-18" />
        </g>
      )}
      {hatId === 'goggles' && (
        <g>
          <rect x="-10" y="-20" width="20" height="6" rx="2" fill="#475569" />
          <circle cx="-4" cy="-17" r="3.5" fill="#38bdf8" />
          <circle cx="5" cy="-17" r="3.5" fill="#38bdf8" />
        </g>
      )}
    </svg>
  );
}
