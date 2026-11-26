import { X } from 'lucide-react';
import type { GameMap } from '../shared/maps';
import type { PlayerState, RoomPublicState } from '../shared/types';

interface MinimapModalProps {
  map: GameMap;
  state: RoomPublicState;
  localPlayer: PlayerState;
  onClose: () => void;
}

export function MinimapModal({ map, state, localPlayer, onClose }: MinimapModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Facility Map"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-slate-700 bg-[#0b1220] p-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-white">{map.name}</h3>
            <p className="text-xs text-slate-400">
              Yellow = Tasks · Red = Sabotage · Cyan = You
            </p>
          </div>
          <button
            type="button"
            aria-label="Close map"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <svg
          viewBox={`0 0 ${map.width} ${map.height}`}
          className="h-auto w-full rounded-xl border border-slate-800 bg-[#060a12]"
        >
          {map.rooms.map((r) => (
            <g key={r.id}>
              <rect
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                fill="rgba(30, 41, 59, 0.72)"
                stroke={r.accent}
                strokeWidth="4"
                rx="12"
              />
              <text
                x={r.x + r.w / 2}
                y={r.y + r.h / 2}
                textAnchor="middle"
                fill="#cbd5e1"
                fontSize="28"
                fontFamily="Chakra Petch, sans-serif"
                fontWeight="700"
              >
                {r.name}
              </text>
            </g>
          ))}

          {/* Incomplete task markers */}
          {localPlayer.tasks
            .filter((t) => !t.completed)
            .map((t) => (
              <circle
                key={t.id}
                cx={t.x}
                cy={t.y}
                r="22"
                fill="#facc15"
                stroke="#0f172a"
                strokeWidth="5"
              />
            ))}

          {/* Active Sabotage markers */}
          {state.sabotage.active &&
            map.sabotageNodes
              .filter(
                (n) =>
                  n.sabotage === state.sabotage.active &&
                  !state.sabotage.fixedNodes.includes(n.id)
              )
              .map((n) => (
                <circle
                  key={n.id}
                  cx={n.x}
                  cy={n.y}
                  r="26"
                  fill="#ef4444"
                  stroke="#fff"
                  strokeWidth="5"
                />
              ))}

          {/* Local Player Marker */}
          <circle
            cx={localPlayer.x}
            cy={localPlayer.y}
            r="26"
            fill="#22d3ee"
            stroke="#ffffff"
            strokeWidth="6"
          />
        </svg>
      </div>
    </div>
  );
}
