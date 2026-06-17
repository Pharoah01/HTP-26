import { useToastStore } from '../../hooks/useToast.js';

const TYPE_CONFIG = {
  SUCCESS:        { icon: '✓', cls: 'toast-success' },
  INFO:           { icon: 'ℹ', cls: 'toast-info' },
  WARNING:        { icon: '', cls: 'toast-warning' },
  ERROR:          { icon: '✗', cls: 'toast-error' },
  CRITICAL:       { icon: '', cls: 'toast-critical' },
  OPS_ACTION:     { icon: '✓', cls: 'toast-ops' },
  SECURITY_ALERT: { icon: '', cls: 'toast-security' },
};

export default function ToastContainer() {
  const { toasts, remove } = useToastStore();
  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-4 right-3 left-3 sm:left-auto sm:right-4 z-[100] flex flex-col gap-2 sm:max-w-sm pointer-events-none">
      {toasts.map((t) => {
        const { icon, cls } = TYPE_CONFIG[t.type] || TYPE_CONFIG.INFO;
        return (
          <div key={t.id} className={`toast ${cls} pointer-events-auto`} role="alert" aria-live="assertive">
            <span className="toast-icon">{icon}</span>
            <span className="toast-msg font-pixel text-xs uppercase tracking-widest leading-relaxed flex-1">{t.message}</span>
            <button type="button" onClick={() => remove(t.id)} className="toast-close" aria-label="Dismiss">×</button>
          </div>
        );
      })}
    </div>
  );
}
