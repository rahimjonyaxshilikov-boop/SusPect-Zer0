import { X } from 'lucide-react';
import type { PlayerTask } from '../../shared/types';
import { AsteroidsTask } from './AsteroidsTask';
import { BioScanTask } from './BioScanTask';
import { DownloadTask } from './DownloadTask';
import { EjectTrashTask } from './EjectTrashTask';
import { FuelTask } from './FuelTask';
import { ReactorSimonTask } from './ReactorSimonTask';
import { SwipeCardTask } from './SwipeCardTask';
import { WiringTask } from './WiringTask';

interface TaskModalProps {
  task: PlayerTask;
  onComplete: (taskId: string) => void;
  onClose: () => void;
}

export function TaskModal({ task, onComplete, onClose }: TaskModalProps) {
  const handleDone = () => {
    onComplete(task.id);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={task.title}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0d1422] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div>
            <h3 className="font-display text-base font-bold text-white">{task.title}</h3>
            <p className="text-xs text-slate-400">{task.roomName}</p>
          </div>
          <button
            type="button"
            aria-label="Close task"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {task.kind === 'WIRING' && <WiringTask onComplete={handleDone} />}
        {task.kind === 'SWIPE_CARD' && <SwipeCardTask onComplete={handleDone} />}
        {task.kind === 'DOWNLOAD' && <DownloadTask onComplete={handleDone} />}
        {task.kind === 'ASTEROIDS' && <AsteroidsTask onComplete={handleDone} />}
        {task.kind === 'REACTOR_SIMON' && <ReactorSimonTask onComplete={handleDone} />}
        {task.kind === 'FUEL' && <FuelTask onComplete={handleDone} />}
        {task.kind === 'BIO_SCAN' && <BioScanTask onComplete={handleDone} />}
        {task.kind === 'EJECT_TRASH' && <EjectTrashTask onComplete={handleDone} />}
      </div>
    </div>
  );
}
