import { useState } from 'react';
import { Send } from 'lucide-react';
import type { ClientMessage, PlayerState, RoomPublicState } from '../shared/types';
import { CrewmateAvatar } from './CrewmateAvatar';
import { soundEngine } from '../audio/soundEngine';

interface MeetingModalProps {
  state: RoomPublicState;
  localPlayer: PlayerState;
  onSend: (msg: ClientMessage) => void;
}

export function MeetingModal({ state, localPlayer, onSend }: MeetingModalProps) {
  const [chatText, setChatText] = useState('');
  const [selectedTarget, setSelectedTarget] = useState<string | 'SKIP' | null>(null);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || !localPlayer.alive) return;
    onSend({ type: 'SEND_CHAT', text: chatText });
    setChatText('');
  };

  const confirmVote = (target: string | 'SKIP') => {
    if (!localPlayer.alive || localPlayer.hasVoted) return;
    soundEngine.playClick();
    onSend({ type: 'CAST_VOTE', targetId: target });
    setSelectedTarget(null);
  };

  const caller = state.players.find((p) => p.id === state.meetingCallerId);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Emergency Meeting"
    >
      <div className="grid h-full max-h-[540px] w-full max-w-5xl grid-cols-12 gap-4 rounded-2xl border border-slate-700 bg-[#0b111e] p-4 shadow-2xl">
        {/* Left: Voting Roster */}
        <div className="col-span-7 flex min-h-0 flex-col">
          <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {state.meetingReason === 'BODY' ? 'BODY REPORTED' : 'EMERGENCY MEETING'}
              </h2>
              <p className="text-xs text-slate-400">
                Called by {caller?.name || 'Crewmate'} · Vote carefully
              </p>
            </div>
            <div className="font-mono-num rounded-lg border border-amber-500/40 bg-amber-950/50 px-3 py-1.5 text-sm font-bold text-amber-300">
              {state.meetingTimer}s
            </div>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pr-1">
            {state.players.map((p) => {
              const isSelected = selectedTarget === p.id;
              const isVotedByMe = state.votes[localPlayer.id] === p.id;
              const canPick = localPlayer.alive && !localPlayer.hasVoted && p.alive;
              const voteCount = Object.values(state.votes).filter((v) => v === p.id).length;

              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                    !p.alive
                      ? 'border-slate-800/60 bg-slate-900/40 opacity-50'
                      : isSelected || isVotedByMe
                      ? 'border-sky-400 bg-sky-950/40'
                      : 'border-slate-800 bg-slate-900/80'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CrewmateAvatar
                      colorId={p.colorId}
                      hatId={p.hatId}
                      skinId={p.skinId}
                      alive={p.alive}
                      size={36}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">
                        {p.name} {p.id === localPlayer.id ? '(You)' : ''}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {!p.alive ? 'Deceased' : p.hasVoted ? 'Voted' : 'Thinking'}
                        {voteCount > 0 ? ` · ${voteCount} vote${voteCount > 1 ? 's' : ''}` : ''}
                      </div>
                    </div>
                  </div>

                  {canPick && (
                    <div className="flex items-center gap-1">
                      {isSelected ? (
                        <button
                          type="button"
                          onClick={() => confirmVote(p.id)}
                          className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setSelectedTarget(p.id);
                          }}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400"
                        >
                          Vote
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5">
            <span className="text-xs text-slate-400">
              {!localPlayer.alive
                ? 'Ghosts cannot vote or speak during meetings.'
                : localPlayer.hasVoted
                ? 'Vote locked. Waiting for others...'
                : 'Select a suspect or skip.'}
            </span>
            {localPlayer.alive && !localPlayer.hasVoted && (
              <button
                type="button"
                onClick={() => confirmVote('SKIP')}
                className="rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:border-sky-400 whitespace-nowrap shrink-0"
              >
                Skip Vote
              </button>
            )}
          </div>
        </div>

        {/* Right: Live Meeting Chat */}
        <div className="col-span-5 flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <div className="mb-2 border-b border-slate-800 pb-2 text-xs font-bold text-slate-300">
            Squad Comms
          </div>
          <div className="mb-2 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {state.chat.map((m) => (
              <div
                key={m.id}
                className={`rounded-lg px-2.5 py-1.5 text-xs ${
                  m.isSystem ? 'bg-rose-950/50 text-rose-200' : 'bg-slate-900 text-slate-200'
                }`}
              >
                <span className="font-bold text-sky-400">{m.senderName}: </span>
                <span>{m.text}</span>
              </div>
            ))}
          </div>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {['Where?', "I'm safe", 'Self-report?', 'Saw vent!', 'Skip vote'].map((phrase) => (
              <button
                key={phrase}
                type="button"
                disabled={!localPlayer.alive}
                onClick={() => {
                  soundEngine.playClick();
                  onSend({ type: 'SEND_CHAT', text: phrase });
                }}
                className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-sky-400 hover:text-white disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                {phrase}
              </button>
            ))}
          </div>
          <form onSubmit={handleSendChat} className="flex gap-2">
            <input
              type="text"
              disabled={!localPlayer.alive}
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={localPlayer.alive ? 'Share alibi or suspicion...' : 'Dead cannot chat'}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-sky-400 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!localPlayer.alive}
              aria-label="Send message"
              className="rounded-lg bg-sky-500 px-3 py-2 text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
