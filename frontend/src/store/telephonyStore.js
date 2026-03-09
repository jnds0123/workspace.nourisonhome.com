import { create } from 'zustand';

export const useTelephonyStore = create((set) => ({
  // Registration
  registrationState: 'unregistered', // 'unregistered' | 'registering' | 'registered' | 'error'
  registrationError: null,

  // Active call
  callState: 'idle', // 'idle' | 'ringing_in' | 'ringing_out' | 'active' | 'on_hold'
  callDirection: null,
  remoteNumber: null,
  remoteDisplayName: null,
  callStartedAt: null,

  // Media
  isMuted: false,
  isOnHold: false,

  // UI
  widgetExpanded: false,
  activeTab: 'dialer', // 'dialer' | 'active' | 'recent'
  dialerInput: '',
  showDtmfPad: false,

  // Recent calls (local softphone history)
  recentCalls: [], // [{ number, name, direction, duration, timestamp }]

  // Actions
  setRegistrationState: (state, error) => set({ registrationState: state, registrationError: error || null }),

  setCallState: (callState) => set({ callState }),

  startIncomingCall: (number, name) => set({
    callState: 'ringing_in',
    callDirection: 'inbound',
    remoteNumber: number,
    remoteDisplayName: name || null,
    widgetExpanded: true,
    activeTab: 'active',
  }),

  startOutgoingCall: (number) => set({
    callState: 'ringing_out',
    callDirection: 'outbound',
    remoteNumber: number,
    remoteDisplayName: null,
    callStartedAt: null,
    widgetExpanded: true,
    activeTab: 'active',
  }),

  callConnected: () => set({ callState: 'active', callStartedAt: Date.now() }),

  endCall: () => set((s) => {
    const duration = s.callStartedAt ? Math.round((Date.now() - s.callStartedAt) / 1000) : 0;
    const recent = s.remoteNumber ? [{
      number: s.remoteNumber,
      name: s.remoteDisplayName,
      direction: s.callDirection,
      duration,
      timestamp: new Date().toISOString(),
    }, ...s.recentCalls].slice(0, 50) : s.recentCalls;

    return {
      callState: 'idle',
      callDirection: null,
      remoteNumber: null,
      remoteDisplayName: null,
      callStartedAt: null,
      isMuted: false,
      isOnHold: false,
      showDtmfPad: false,
      activeTab: 'dialer',
      recentCalls: recent,
    };
  }),

  setMuted: (muted) => set({ isMuted: muted }),
  setOnHold: (hold) => set({ isOnHold: hold, callState: hold ? 'on_hold' : 'active' }),

  setWidgetExpanded: (expanded) => set({ widgetExpanded: expanded }),
  setActiveTab: (tab) => set({ activeTab: tab }),
  setDialerInput: (input) => set({ dialerInput: input }),
  appendDialerDigit: (digit) => set((s) => ({ dialerInput: s.dialerInput + digit })),
  setShowDtmfPad: (show) => set({ showDtmfPad: show }),
}));
