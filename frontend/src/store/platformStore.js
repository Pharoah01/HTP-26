import { create } from 'zustand';

export const usePlatformStore = create((set) => ({
  maintenance: { enabled: false },
  registrationFreeze: { enabled: false },
  emergencyLockdown: { enabled: false },
  error: null,

  setStatus: (status) => set({
    maintenance: status.maintenance || { enabled: false },
    registrationFreeze: status.registrationFreeze || { enabled: false },
    emergencyLockdown: status.emergencyLockdown || { enabled: false },
    error: null,
  }),

  setError: (error) => set({ error }),
}));
