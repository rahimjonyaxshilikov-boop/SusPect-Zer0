import { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { CrewmateAvatar } from './CrewmateAvatar';
import type { TransportMode } from '../hooks/useGameSocket';
import { PLAYER_COLORS } from '../shared/types';

interface TitleScreenProps {
  initialRoomCode: string;
  connected: boolean;
  transportMode: TransportMode;
  errorMsg: string | null;
  onClearError: () => void;
  onCreateRoom: (name: string, colorId: string) => void;
  onJoinRoom: (roomCode: string, name: string, colorId: string) => void;
  onQuickDemo: (name: string, colorId: string) => void;
}

export function TitleScreen({
  initialRoomCode,
  connected,
  transportMode,
  errorMsg,
  onClearError,
  onCreateRoom,
  onJoinRoom,
  onQuickDemo,
}: TitleScreenProps) {
  const [name, setName] = useState('Commander');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [colorId, setColorId] = useState('cyan');
  const [mode, setMode] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Live animated orbital starfield backdrop
  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stars = Array.from({ length: 110 }, () => ({
      x: Math.random() * 1600,
      y: Math.random() * 900,
      speed: 14 + Math.random() * 38,
      size: 0.8 + Math.random() * 1.9,
      alpha: 0.25 + Math.random() * 0.7,
    }));

    let raf = 0;
    let last = performance.now();

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.fillStyle = '#070b12';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle orbital horizon glow
      const grad = ctx.createRadialGradient(
        canvas.width * 0.28,
        canvas.height * 0.5,
        20,
        canvas.width * 0.28,
        canvas.height * 0.5,
        canvas.width * 0.55
      );
      grad.addColorStop(0, 'rgba(14, 165, 233, 0.14)');
      grad.addColorStop(1, 'rgba(7, 11, 18, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#e2e8f0';
      for (const s of stars) {
        s.x -= s.speed * dt;
        if (s.x < 0) s.x = canvas.width;
        ctx.globalAlpha = s.alpha;
        ctx.beginPath();
        ctx.arc(s.x % canvas.width, s.y % canvas.height, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Enter / Space shortcut for primary start CTA per game shell contract
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        soundEngine.playClick();
        if (mode === 'join' && roomCode.trim().length >= 4) {
          onJoinRoom(roomCode.trim().toUpperCase(), name, colorId);
        } else {
          onCreateRoom(name, colorId);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, roomCode, name, colorId, onCreateRoom, onJoinRoom]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playClick();
    if (mode === 'join') {
      if (roomCode.trim().length < 4) return;
      onJoinRoom(roomCode.trim().toUpperCase(), name, colorId);
    } else {
      onCreateRoom(name, colorId);
    }
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#070b12]">
      <canvas ref={bgCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      <div className="relative z-10 mx-auto grid w-full max-w-5xl grid-cols-12 items-center gap-6 px-6 py-2">
        {/* Left: Bespoke Title Lockup & Floating Crewmate */}
        <div className="col-span-6 flex flex-col items-start justify-center pr-2">
          <div className="mb-3 flex items-center gap-3.5">
            <div className="animate-float-slow flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-400/25 bg-[#0f172a] shadow-lg">
              <CrewmateAvatar colorId={colorId} hatId="visor_cap" skinId="tactical" size={52} />
            </div>
            <div>
              <svg
                width="240"
                height="52"
                viewBox="0 0 260 58"
                className="overflow-visible"
                role="img"
                aria-label="Suspect Zero"
              >
                <text
                  x="0"
                  y="36"
                  fill="#f8fafc"
                  fontFamily="Chakra Petch, sans-serif"
                  fontWeight="700"
                  fontSize="36"
                  letterSpacing="2"
                >
                  SUSPECT <tspan fill="#38bdf8">ZERO</tspan>
                </text>
                <rect x="0" y="46" width="84" height="3" rx="1.5" fill="#38bdf8" />
                <rect x="92" y="46" width="24" height="3" rx="1.5" fill="#f43f5e" />
              </svg>
            </div>
          </div>

          <p className="max-w-md text-xs leading-relaxed text-slate-300 sm:text-sm">
            Real-time social deduction across 3 orbital facilities. Complete station repairs, track vitals, or sabotage the crew in zero-lag landscape multiplayer.
          </p>

          <div className="mt-3.5 flex items-center gap-3 text-xs text-slate-400">
            <span>3 Maps</span>
            <span aria-hidden="true">·</span>
            <span>5 Roles</span>
            <span aria-hidden="true">·</span>
            <span>Dynamic Fog of War</span>
            <span aria-hidden="true">·</span>
            <span>{!connected ? 'Connecting...' : transportMode === 'p2p' ? 'P2P Live' : 'Socket Live'}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onQuickDemo(name, colorId);
            }}
            className="mt-4 rounded-lg border border-slate-700 bg-slate-900/90 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-400 hover:text-white whitespace-nowrap shrink-0"
          >
            Solo Bot Match (Instant Play)
          </button>
        </div>

        {/* Right: Single Focused Action Card */}
        <form
          onSubmit={handleSubmit}
          className="col-span-6 rounded-2xl border border-slate-800 bg-[#0d1422] p-4 shadow-2xl sm:p-5"
        >
          <div className="mb-3 flex items-center gap-2 rounded-lg bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('create');
                onClearError();
              }}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                mode === 'create'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Create Private Room
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('join');
                onClearError();
              }}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                mode === 'join'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Join With Code
            </button>
          </div>

          <div className="space-y-2.5">
            <div>
              <label htmlFor="player-name" className="mb-1 block text-xs font-medium text-slate-300">
                Callsign
              </label>
              <input
                id="player-name"
                type="text"
                maxLength={14}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-sky-400"
              />
            </div>

            {mode === 'join' && (
              <div>
                <label htmlFor="room-code" className="mb-1 block text-xs font-medium text-slate-300">
                  6-Character Room Code
                </label>
                <input
                  id="room-code"
                  type="text"
                  maxLength={6}
                  required
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="e.g. X7K9M2"
                  className="font-mono-num w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm uppercase tracking-widest text-white outline-none focus:border-sky-400"
                />
              </div>
            )}

            <div>
              <span className="mb-1 block text-xs font-medium text-slate-300">Suit Color</span>
              <div className="grid grid-cols-6 gap-1.5">
                {PLAYER_COLORS.slice(0, 12).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={`Select color ${c.name}`}
                    onClick={() => setColorId(c.id)}
                    className={`h-7 rounded-lg border-2 transition-transform ${
                      colorId === c.id
                        ? 'scale-105 border-white'
                        : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c.body }}
                  />
                ))}
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-1.5 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              data-start="true"
              className="w-full rounded-xl bg-sky-500 px-5 py-2.5 font-display text-sm font-bold tracking-wider text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0"
            >
              {mode === 'create' ? 'Launch Private Lobby' : 'Join Private Room'}
            </button>
          </div>
        </form>
      </div>

      {/* Bottom single flat control hint line (hidden on ultra-short mobile heights) */}
      <div className="pointer-events-none absolute bottom-2 left-0 right-0 hidden text-center text-xs text-slate-500 sm:block">
        WASD / Arrow Keys or Virtual Joystick to Move · E / Action Button to Interact · Press Enter to Start
      </div>
    </div>
  );
}
