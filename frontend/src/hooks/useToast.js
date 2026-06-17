import { create } from 'zustand';

let _id = 0;

export const useToastStore = create((set) => ({
  toasts: [],
  add: (toast) => {
    const id = ++_id;
    const duration = toast.type === 'CRITICAL' || toast.type === 'SECURITY_ALERT' ? 0 : (toast.duration ?? 4000);
    set((s) => ({ toasts: [...s.toasts, { id, duration, ...toast }] }));
    if (duration > 0) setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), duration);
    return id;
  },
  remove: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  clear: () => set({ toasts: [] }),
}));

export function useToast() {
  const { add, remove, clear } = useToastStore();
  return {
    toast: (msg, type = 'INFO', opts = {}) => add({ message: msg, type, ...opts }),
    success: (msg, opts) => add({ message: msg, type: 'SUCCESS', ...opts }),
    error: (msg, opts) => add({ message: msg, type: 'ERROR', ...opts }),
    warn: (msg, opts) => add({ message: msg, type: 'WARNING', ...opts }),
    info: (msg, opts) => add({ message: msg, type: 'INFO', ...opts }),
    critical: (msg, opts) => add({ message: msg, type: 'CRITICAL', ...opts }),
    ops: (msg, opts) => add({ message: msg, type: 'OPS_ACTION', ...opts }),
    security: (msg, opts) => add({ message: msg, type: 'SECURITY_ALERT', ...opts }),
    remove,
    clear,
  };
}
