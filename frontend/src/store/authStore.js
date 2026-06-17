import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      isLoading: true,

      setUser: (user) => set({ user }),
      setAccessToken: (accessToken) => set({ accessToken }),
      setLoading: (isLoading) => set({ isLoading }),

      login: (user, accessToken) => set({ user, accessToken, isLoading: false }),

      logout: () => {
        set({ user: null, accessToken: null, isLoading: false });
        localStorage.removeItem('auth-store');
      },
    }),
    {
      name: 'auth-store',
      partialize: (s) => ({ accessToken: s.accessToken }),
    }
  )
);
