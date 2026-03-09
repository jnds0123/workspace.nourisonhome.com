import { create } from 'zustand';

export const useCallStore = create((set) => ({
  activeCall: null,
  recentCalls: [],

  setActiveCall: (call) => set({ activeCall: call }),

  clearCall: () => set({ activeCall: null }),

  addRecentCall: (call) =>
    set((state) => ({
      recentCalls: [call, ...state.recentCalls].slice(0, 50),
    })),
}));
