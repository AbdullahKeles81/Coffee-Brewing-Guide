import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon.tsx';

interface Props {
  title: string;
  closeLabel: string;
  icon: string;
  onClose: () => void;
  children: ReactNode;
}

export function RecipeShareDialog({ title, closeLabel, icon, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.open = true;
    return () => dialog.close?.();
  }, []);

  return (
    <dialog ref={ref} aria-label={title} onCancel={onClose}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-[70] m-0 h-dvh w-full max-h-none max-w-none bg-transparent text-on-surface backdrop:bg-primary/45 open:flex items-end justify-center sm:items-center sm:p-4">
      <div className="w-full max-w-md max-h-[94dvh] overflow-y-auto overscroll-contain bg-surface rounded-t-2xl sm:rounded-2xl shadow-xl p-5 sm:p-6 space-y-4 [overflow-wrap:anywhere]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-secondary font-semibold">
            <Icon name={icon} size={17} />{title}
          </h2>
          <button type="button" aria-label={closeLabel} onClick={onClose}
            className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
