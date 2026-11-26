import type { PlayerState } from '../shared/types';
import { CrewmateAvatar } from './CrewmateAvatar';

interface RoleRevealOverlayProps {
  localPlayer: PlayerState;
  allPlayers: PlayerState[];
}

const ROLE_META = {
  CREWMATE: {
    title: 'CREWMATE',
    color: '#38bdf8',
    desc: 'Complete all station tasks and expose the Impostors before parity.',
  },
  IMPOSTOR: {
    title: 'IMPOSTOR',
    color: '#f43f5e',
    desc: 'Sabotage systems, ambush crewmates, and blend in during meetings.',
  },
  ENGINEER: {
    title: 'ENGINEER',
    color: '#22d3ee',
    desc: 'Crewmate specialist: You can travel through station vents to scout.',
  },
  SHERIFF: {
    title: 'SHERIFF',
    color: '#facc15',
    desc: 'Crewmate enforcer: Eliminate Impostors, but misfiring on innocents is fatal.',
  },
  SCIENTIST: {
    title: 'SCIENTIST',
    color: '#10b981',
    desc: 'Crewmate medic: Monitor live crew vitals from anywhere on the map.',
  },
};

export function RoleRevealOverlay({ localPlayer, allPlayers }: RoleRevealOverlayProps) {
  const meta = ROLE_META[localPlayer.role];
  const teammates =
    localPlayer.role === 'IMPOSTOR'
      ? allPlayers.filter((p) => p.role === 'IMPOSTOR')
      : [localPlayer];

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#04070e] px-6 text-center">
      <div
        className="font-display text-5xl font-bold tracking-widest"
        style={{ color: meta.color }}
      >
        {meta.title}
      </div>
      <p className="mt-3 max-w-md text-sm text-slate-300">{meta.desc}</p>

      <div className="mt-8 flex items-center justify-center gap-6">
        {teammates.map((p) => (
          <div key={p.id} className="flex flex-col items-center">
            <CrewmateAvatar
              colorId={p.colorId}
              hatId={p.hatId}
              skinId={p.skinId}
              size={72}
            />
            <span className="mt-2 text-xs font-semibold text-white">{p.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
