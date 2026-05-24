import { useEffect } from 'react';

const SIZE = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export default function Modal({ open, onClose, title, children, size = 'sm' }) {
  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/60 p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog" aria-modal="true"
    >
      <div className={`card w-full ${SIZE[size] || SIZE.sm} flex flex-col gap-4 p-4 sm:p-6 border-border-accent my-auto`}>
        <div className="flex items-center justify-between">
          <p className="font-pixel text-xs text-purple-2 uppercase tracking-widest">{title}</p>
          <button type="button" onClick={onClose} className="text-muted hover:text-text text-lg leading-none" aria-label="Close">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}
