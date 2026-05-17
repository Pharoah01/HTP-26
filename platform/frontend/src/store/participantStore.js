import { create } from 'zustand';
import { registrationsApi, teamsApi } from '../api/index.js';

export const useParticipantStore = create((set, get) => ({
  regs: [],
  team: null,
  teams: [],
  loading: false,
  loaded: false,

  async load() {
    if (get().loading) return;
    set({ loading: true });
    try {
      const [r, t] = await Promise.all([
        registrationsApi.mine(),
        teamsApi.mine(),
      ]);
      set({
        regs: r.data.data.registrations,
        team: t.data.data.team,
        teams: t.data.data.teams || [],
        loaded: true,
      });
    } finally {
      set({ loading: false });
    }
  },

  async refresh() {
    set({ loaded: false });
    await get().load();
  },

  setTeam(team) { set({ team }); },
  clearTeam() { set({ team: null }); },
}));
