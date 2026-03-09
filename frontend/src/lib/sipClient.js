import { UserAgent, Registerer, RegistererState, Inviter, SessionState } from 'sip.js';
import { useTelephonyStore } from '../store/telephonyStore';

let ua = null;
let registerer = null;
let currentSession = null;
let audioElement = null;

function getStore() {
  return useTelephonyStore.getState();
}

function deriveWssUrl() {
  // Connect to our local Kamailio proxy (nginx terminates TLS, proxies to Kamailio WS)
  return `wss://${window.location.host}/wss`;
}

function getAudioElement() {
  if (!audioElement) {
    audioElement = document.createElement('audio');
    audioElement.id = 'sip-remote-audio';
    audioElement.autoplay = true;
    document.body.appendChild(audioElement);
  }
  return audioElement;
}

function attachRemoteAudio(session) {
  const el = getAudioElement();
  const pc = session.sessionDescriptionHandler?.peerConnection;
  if (!pc) return;

  const remoteStream = new MediaStream();
  pc.getReceivers().forEach((receiver) => {
    if (receiver.track) remoteStream.addTrack(receiver.track);
  });
  el.srcObject = remoteStream;
  el.play().catch(() => {});
}

function setupSessionListeners(session) {
  currentSession = session;

  session.stateChange.addListener((state) => {
    const store = getStore();

    if (state === SessionState.Established) {
      store.callConnected();
      attachRemoteAudio(session);
    } else if (state === SessionState.Terminated) {
      currentSession = null;
      store.endCall();
    }
  });
}

// ─── Public API ──────────────────────────────────────────────────────────────

export const sipClient = {
  /** Initialize and register the SIP user agent */
  async register({ extension, authId, password, serverUrl }) {
    const store = getStore();
    const wssUrl = deriveWssUrl();

    // Clean up any existing UA
    await this.unregister();

    store.setRegistrationState('registering');

    try {
      // SIP domain is the 3CX server (Kamailio proxies REGISTER to it)
      const domain = new URL(serverUrl).hostname;
      const uri = UserAgent.makeURI(`sip:${extension}@${domain}`);
      if (!uri) {
        store.setRegistrationState('error', 'Invalid SIP URI');
        return;
      }

      ua = new UserAgent({
        uri,
        transportOptions: {
          server: wssUrl,
          keepAliveInterval: 30,
          traceSip: true,
        },
        authorizationUsername: authId || extension,
        authorizationPassword: password,
        displayName: extension,
        logLevel: 'warn',
        sessionDescriptionHandlerFactoryOptions: {
          constraints: { audio: true, video: false },
          peerConnectionConfiguration: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' },
            ],
          },
        },
      });

      // Handle incoming calls
      ua.delegate = {
        onInvite: (invitation) => {
          const caller = invitation.remoteIdentity?.uri?.user || 'Unknown';
          const callerName = invitation.remoteIdentity?.displayName || '';
          store.startIncomingCall(caller, callerName);
          setupSessionListeners(invitation);
        },
      };

      // Listen for transport disconnects
      ua.transport.onDisconnect = (error) => {
        console.error('[SIP] Transport disconnected:', error);
        if (error) {
          store.setRegistrationState('error', `WebSocket disconnected (code: ${error.code || 'unknown'})`);
        }
      };

      ua.transport.onConnect = () => {
        console.log('[SIP] Transport connected to', wssUrl);
      };

      await ua.start();

      registerer = new Registerer(ua, {
        expires: 300,
      });

      registerer.stateChange.addListener((state) => {
        if (state === RegistererState.Registered) {
          store.setRegistrationState('registered');
        } else if (state === RegistererState.Unregistered) {
          store.setRegistrationState('unregistered');
        } else if (state === RegistererState.Terminated) {
          store.setRegistrationState('unregistered');
        }
      });

      await registerer.register();
    } catch (err) {
      console.error('[SIP] Registration error:', err);
      store.setRegistrationState('error', err.message || 'Registration failed');
    }
  },

  /** Unregister and clean up */
  async unregister() {
    try {
      if (currentSession) {
        try { currentSession.bye?.(); } catch {}
        try { currentSession.reject?.(); } catch {}
        currentSession = null;
      }
      if (registerer) {
        try { await registerer.unregister(); } catch {}
        registerer = null;
      }
      if (ua) {
        try { await ua.stop(); } catch {}
        ua = null;
      }
    } catch {}
    getStore().setRegistrationState('unregistered');
  },

  /** Make an outbound call */
  makeCall(number) {
    if (!ua || getStore().registrationState !== 'registered') return;
    if (currentSession) return; // already in a call

    const store = getStore();
    try {
      const domain = ua.configuration.uri.host;
      const target = UserAgent.makeURI(`sip:${number}@${domain}`);
      if (!target) return;

      const inviter = new Inviter(ua, target);
      store.startOutgoingCall(number);
      setupSessionListeners(inviter);

      inviter.invite().catch((err) => {
        console.error('[SIP] Call error:', err);
        store.endCall();
      });
    } catch (err) {
      console.error('[SIP] makeCall error:', err);
      store.endCall();
    }
  },

  /** Answer an incoming call */
  answer() {
    if (!currentSession) return;
    try {
      currentSession.accept({
        sessionDescriptionHandlerOptions: {
          constraints: { audio: true, video: false },
        },
      });
    } catch (err) {
      console.error('[SIP] Answer error:', err);
    }
  },

  /** Reject an incoming call */
  reject() {
    if (!currentSession) return;
    try {
      currentSession.reject();
    } catch {
      try { currentSession.bye(); } catch {}
    }
    currentSession = null;
    getStore().endCall();
  },

  /** Hang up the current call */
  hangup() {
    if (!currentSession) return;
    const state = currentSession.state;
    try {
      if (state === SessionState.Established) {
        currentSession.bye();
      } else if (state === SessionState.Establishing || state === SessionState.Initial) {
        // Outbound ringing — cancel
        if (currentSession instanceof Inviter) {
          currentSession.cancel();
        } else {
          currentSession.reject();
        }
      }
    } catch (err) {
      console.error('[SIP] Hangup error:', err);
    }
    currentSession = null;
    getStore().endCall();
  },

  /** Toggle mute */
  toggleMute() {
    if (!currentSession) return;
    const store = getStore();
    const pc = currentSession.sessionDescriptionHandler?.peerConnection;
    if (!pc) return;

    const newMuted = !store.isMuted;
    pc.getSenders().forEach((sender) => {
      if (sender.track && sender.track.kind === 'audio') {
        sender.track.enabled = !newMuted;
      }
    });
    store.setMuted(newMuted);
  },

  /** Toggle hold */
  async toggleHold() {
    if (!currentSession) return;
    const store = getStore();
    const newHold = !store.isOnHold;

    try {
      const pc = currentSession.sessionDescriptionHandler?.peerConnection;
      if (!pc) return;

      if (newHold) {
        // Set all audio senders to inactive
        pc.getSenders().forEach((sender) => {
          if (sender.track && sender.track.kind === 'audio') {
            sender.track.enabled = false;
          }
        });
      } else {
        // Resume audio
        pc.getSenders().forEach((sender) => {
          if (sender.track && sender.track.kind === 'audio') {
            sender.track.enabled = !store.isMuted;
          }
        });
      }
      store.setOnHold(newHold);
    } catch (err) {
      console.error('[SIP] Hold error:', err);
    }
  },

  /** Send DTMF tone */
  sendDtmf(digit) {
    if (!currentSession || getStore().callState !== 'active') return;
    try {
      currentSession.info({
        requestOptions: {
          body: {
            contentDisposition: 'render',
            contentType: 'application/dtmf-relay',
            content: `Signal=${digit}\r\nDuration=250`,
          },
        },
      });
    } catch (err) {
      console.error('[SIP] DTMF error:', err);
    }
  },

  /** Check if currently registered */
  get isRegistered() {
    return getStore().registrationState === 'registered';
  },

  /** Check if in a call */
  get isInCall() {
    return getStore().callState !== 'idle';
  },
};
