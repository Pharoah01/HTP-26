import { useEffect } from 'react';

const VARIANT = {
  danger:  { border: 'border-red-700',    title: 'text-red-400',    btn: 'btn-danger'   },
  warning: { border: 'border-yellow-700', title: 'text-yellow-400', btn: 'btn-danger'   },
  default: { border: 'border-border-accent', title: 'text-purple-2', btn: 'btn-primary' },
};

export default function ConfirmModal({
  open,
  onConfirm,
  onCancel,
  title = 'Confirm',
  message,
  confirmLabel = 'Confirm',
  cancelLabel  = 'Cancel',
  variant = 'default',
  loading = false,
}) {
  const v = VARIANT[variant] || VARIANT.default;

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (e.key === 'Escape' && !loading) onCancel(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === e.currentTarget && !loading) onCancel(); }}
      role="dialog"
      aria-modal="true"
    >
      <div className={`card w-full max-w-sm flex flex-col gap-4 relative ${v.border}`}
        style={{ boxShadow: '0 0 40px rgba(0,0,0,0.6)' }}>
        {/* Frame corners */}
        <span className="frame-corner frame-tl" aria-hidden="true" />
        <span className="frame-corner frame-tr" aria-hidden="true" />
        <span className="frame-corner frame-bl" aria-hidden="true" />
        <span className="frame-corner frame-br" aria-hidden="true" />

        {/* Title */}
        <p className={`font-pixel text-xs uppercase tracking-widest ${v.title}`}>{title}</p>

        {/* Message */}
        {message && (
          <p className="text-sm text-muted leading-relaxed">{message}</p>
        )}

        {/* Actions */}
        <div className="flex gap-3 pt-1">
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`${v.btn} text-xs px-4 py-3 flex-1`}
          >
            {loading ? '...' : confirmLabel}
          </button>
          <button
            onClick={onCancel}
            disabled={loading}
            className="btn-secondary text-xs px-4 py-3 flex-1"
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
