import { RadioTower, Users, X } from 'lucide-react';
import type { GameMap } from '../shared/maps';
import { getRoomPlayerCounts } from '../shared/rules';
import type { RoomPublicState } from '../shared/types';

interface AdminRadarModalProps {
  map: GameMap;
  state: RoomPublicState;
  onClose: () => void;
}

export function AdminRadarModal({ map, state, onClose }: AdminRadarModalProps) {
  const commsJammed = state.sabotage.active === 'COMMS';
  const roomCounts = getRoomPlayerCounts(map, state.players);
  const totalTracked = roomCounts.reduce((sum, r) => sum + r.count, 0);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Sensor Table"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-emerald-500/40 bg-[#071119] p-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2.5">
            <RadioTower className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="font-display text-base font-bold text-white">ADMIN SENSOR TABLE</h3>
              <p className="text-xs text-slate-400">
                {commsJammed
                  ? 'Comms Sabotage detected · Bio-signatures jammed'
                  : `Live anonymous occupancy · ${totalTracked} active signature${totalTracked === 1 ? '' : 's'} in sectors`}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close admin table"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {commsJammed ? (
          <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-rose-500/40 bg-rose-950/20 text-center">
            <RadioTower className="mb-2 h-9 w-9 text-rose-400" />
            <div className="font-display text-lg font-bold text-rose-300">SIGNAL JAMMED</div>
            <p className="mt-1 max-w-sm text-xs text-slate-400">
              Restore station Communications to re-establish sector occupancy telemetry.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-12 gap-3">
            <div className="col-span-8">
              <svg
                viewBox={`0 0 ${map.width} ${map.height}`}
                className="h-auto w-full rounded-xl border border-emerald-500/25 bg-[#040a0f]"
              >
                {map.rooms.map((r) => {
                  const info = roomCounts.find((c) => c.roomId === r.id);
                  const count = info?.count ?? 0;
                  return (
                    <g key={r.id}>
                      <rect
                        x={r.x}
                        y={r.y}
                        width={r.w}
                        height={r.h}
                        fill={count > 0 ? 'rgba(16, 185, 129, 0.22)' : 'rgba(15, 23, 42, 0.7)'}
                        stroke={count > 0 ? '#34d399' : '#334155'}
                        strokeWidth={count > 0 ? '6' : '3'}
                        rx="12"
                      />
                      <text
                        x={r.x + r.w / 2}
                        y={r.y + 42}
                        textAnchor="middle"
                        fill="#cbd5e1"
                        fontSize="24"
                        fontFamily="Chakra Petch, sans-serif"
                        fontWeight="700"
                      >
                        {r.name}
                      </text>
                      {count > 0 && (
                        <g transform={`translate(${r.x + r.w / 2}, ${r.y + r.h / 2 + 22})`}>
                          <circle r="38" fill="#10b981" opacity="0.22" />
                          <circle r="26" fill="#059669" stroke="#6ee7b7" strokeWidth="4" />
                          <text
                            y="9"
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize="28"
                            fontFamily="JetBrains Mono, monospace"
                            fontWeight="800"
                          >
                            {count}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="col-span-4 flex max-h-64 flex-col gap-1.5 overflow-y-auto pr-1">
              {roomCounts.map((r) => (
                <div
                  key={r.roomId}
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                    r.count > 0
                      ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-100'
                      : 'border-slate-800 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  <span className="truncate font-semibold">{r.roomName}</span>
                  <span className="font-mono-num flex items-center gap-1 font-bold">
                    <Users className="h-3 w-3" />
                    {r.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
