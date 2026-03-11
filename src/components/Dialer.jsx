import { useState, useEffect, useRef, useCallback } from 'react'
import { UserAgent, Registerer, Inviter, SessionState } from 'sip.js'
import { useAuth } from '../auth/AuthContext'
import './Dialer.css'

const SYNC_URL   = '/pbx/app/workspace/user_api.php'
const SYNC_TOKEN = 'ws-fusion-2026-token'

const KEYS = [
  ['1','2','3'],
  ['4','5','6'],
  ['7','8','9'],
  ['*','0','#'],
]

const HISTORY_KEY  = 'ws_call_history'
const CONTACTS_KEY = 'ws_dialer_contacts'
const MAX_HISTORY  = 100

// ── Reconnect config ──
const RECONNECT_BASE_MS = 2000
const RECONNECT_MAX_MS  = 30000


function formatDuration(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0')
  const s = String(sec % 60).padStart(2, '0')
  return `${m}:${s}`
}

function formatDate(ts) {
  const d = new Date(ts)
  const today = new Date()
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString()
  return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]') } catch { return [] }
}
function saveHistory(h) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, MAX_HISTORY)))
}
function loadContacts() {
  try { return JSON.parse(localStorage.getItem(CONTACTS_KEY) || '[]') } catch { return [] }
}
function saveContacts(c) {
  localStorage.setItem(CONTACTS_KEY, JSON.stringify(c))
}

export default function Dialer() {
  const { user } = useAuth()

  // SIP config fetched from Postgres via sip_init — never stored in .env or localStorage
  const sipCfgRef = useRef(null)  // { wss_url, sip_domain, extension, sip_password }

  const [open,      setOpen]      = useState(false)
  const [digits,    setDigits]    = useState('')
  const [status,    setStatus]    = useState('idle')       // idle | registering | registered | calling | ringing | in-call | error
  const [regState,  setRegState]  = useState('unregistered') // unregistered | registering | registered | error
  const [duration,  setDuration]  = useState(0)
  const [muted,     setMuted]     = useState(false)
  const [held,      setHeld]      = useState(false)
  const [log,       setLog]       = useState([])
  const [activeTab, setActiveTab] = useState('keypad')     // keypad | log | history | contacts | transfer
  const [incomingSession, setIncomingSession] = useState(null)
  const [volume,    setVolume]    = useState(80)
  const [history,   setHistory]   = useState(loadHistory)
  const [contacts,  setContacts]  = useState(loadContacts)
  const [contactForm, setContactForm] = useState(null)     // { name, number, id? }
  const [transferTarget, setTransferTarget] = useState('')
  const [callerID, setCallerID]   = useState('')
  const [ringtoneOn, setRingtoneOn] = useState(true)
  const [closeConfirm, setCloseConfirm] = useState(false)
  const [sipActive, setSipActive]   = useState(false)  // controls SIP connection lifecycle
  const [consulting, setConsulting] = useState(false)  // attended transfer consultation in progress
  const consultRef = useRef(null)    // consultation session for attended transfer
  const autoMinRef = useRef(null)    // auto-minimize timer
  const AUTO_MIN_MS = 120000         // 2 minutes

  const uaRef          = useRef(null)
  const registererRef  = useRef(null)
  const sessionRef     = useRef(null)
  const timerRef       = useRef(null)
  const audioRef       = useRef(null)
  const ringtoneRef    = useRef(null)
  const reconnectRef   = useRef(null)  // { timer, attempt }
  const intentionalRef = useRef(false) // true when user clicked Close
  const ringtoneOnRef  = useRef(true)
  const ringbackRef    = useRef(null) // { ctx, gainNode, interval }

  // US ringback tone: 440Hz + 480Hz, 2s on / 4s off
  function startRingback() {
    stopRingback()
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)()
      const gain = ctx.createGain()
      gain.gain.value = 0.15
      gain.connect(ctx.destination)

      const osc1 = ctx.createOscillator()
      osc1.frequency.value = 440
      osc1.type = 'sine'
      osc1.connect(gain)
      osc1.start()

      const osc2 = ctx.createOscillator()
      osc2.frequency.value = 480
      osc2.type = 'sine'
      osc2.connect(gain)
      osc2.start()

      // 2s on, 4s off cycle
      let on = true
      gain.gain.value = 0.15
      const interval = setInterval(() => {
        on = !on
        gain.gain.value = on ? 0.15 : 0
      }, on ? 2000 : 4000)

      // Better timing: use exact cadence
      clearInterval(interval)
      let playing = true
      const cycle = () => {
        if (!ringbackRef.current) return
        gain.gain.value = playing ? 0.15 : 0
        playing = !playing
        ringbackRef.current._timer = setTimeout(cycle, playing ? 4000 : 2000)
      }
      ringbackRef.current = { ctx, osc1, osc2, gain, _timer: setTimeout(cycle, 2000) }
    } catch { /* Web Audio not available */ }
  }

  function stopRingback() {
    if (ringbackRef.current) {
      clearTimeout(ringbackRef.current._timer)
      try { ringbackRef.current.osc1?.stop() } catch {}
      try { ringbackRef.current.osc2?.stop() } catch {}
      try { ringbackRef.current.ctx?.close() } catch {}
      ringbackRef.current = null
    }
  }

  const addLog = useCallback((type, text) => {
    setLog(prev => [{ type, text, time: new Date().toLocaleTimeString() }, ...prev].slice(0, 50))
  }, [])

  // ── Auto-register on login ──
  useEffect(() => {
    if (user?.email && !sipActive) setSipActive(true)
  }, [user])

  // ── Persist history & contacts ──
  useEffect(() => { saveHistory(history) }, [history])
  useEffect(() => { saveContacts(contacts) }, [contacts])
  useEffect(() => { ringtoneOnRef.current = ringtoneOn }, [ringtoneOn])

  // ── Auto-minimize after 2 min idle (no calls made/received) ──
  function resetAutoMinimize() {
    clearTimeout(autoMinRef.current)
    if (!open) return
    autoMinRef.current = setTimeout(() => {
      // Only auto-minimize if idle (not in a call or ringing)
      if (status === 'idle' || status === 'registered') {
        setOpen(false)
      }
    }, AUTO_MIN_MS)
  }
  useEffect(() => {
    if (open && sipActive) resetAutoMinimize()
    return () => clearTimeout(autoMinRef.current)
  }, [open, sipActive])

  // Reset auto-minimize timer on any call activity
  useEffect(() => {
    if (status === 'calling' || status === 'ringing' || status === 'in-call') {
      clearTimeout(autoMinRef.current)
    } else if (open && sipActive && (status === 'idle')) {
      resetAutoMinimize()
    }
  }, [status])

  // ── Volume control ──
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume / 100
  }, [volume])

  // ── Fetch SIP config from Postgres, then connect ──
  // Depends on sipActive (toggle) and user?.email (login/logout triggers reconnect)
  const userEmail = user?.email
  useEffect(() => {
    if (!userEmail) {
      // User logged out — always disconnect regardless of sipActive
      if (uaRef.current) disconnect()
      return
    }
    if (!sipActive) return
    if (uaRef.current) return  // already connected
    let cancelled = false
    intentionalRef.current = false
    setStatus('registering'); setRegState('registering')
    addLog('info', 'Loading SIP config...')
    fetch(SYNC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: SYNC_TOKEN, action: 'sip_init', email: userEmail }),
    })
      .then(r => r.json())
      .then(data => {
        if (cancelled) return
        if (!data.ok || !data.extension) {
          setStatus('error'); setRegState('error')
          addLog('error', 'No SIP extension found for your account. Assign one in FusionPBX.')
          return
        }
        sipCfgRef.current = data
        connect(data)
      })
      .catch(e => {
        if (cancelled) return
        setStatus('error'); setRegState('error')
        addLog('error', 'Failed to load SIP config: ' + e.message)
        scheduleReconnect()
      })
    return () => { cancelled = true; disconnect() }
  }, [sipActive, userEmail])

  // ── Unregister SIP on browser tab close/refresh ──
  useEffect(() => {
    function onBeforeUnload() {
      if (registererRef.current) {
        try { registererRef.current.unregister() } catch { /* ignore */ }
      }
      if (uaRef.current) {
        try { uaRef.current.stop() } catch { /* ignore */ }
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  // ── Listen for click-to-dial events from other pages ──
  useEffect(() => {
    function onDial(e) {
      const { number } = e.detail || {}
      if (!number) return
      setDigits(number)
      setOpen(true)
      setSipActive(true)

      setActiveTab('keypad')
      // If already registered, place the call after a brief tick
      if (regState === 'registered' && uaRef.current && sipCfgRef.current) {
        setTimeout(() => placeCall(number), 150)
      }
    }
    window.addEventListener('ws:dial', onDial)
    return () => window.removeEventListener('ws:dial', onDial)
  }, [regState, addLog])

  // ── Keyboard input for dialer ──
  useEffect(() => {
    if (!open) return
    function onKeyDown(e) {
      // Skip if user is typing in an input/textarea
      const tag = e.target.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return

      const key = e.key
      if (/^[0-9*#]$/.test(key)) {
        e.preventDefault()
        handleKey(key)
      } else if (key === 'Backspace') {
        e.preventDefault()
        setDigits(d => d.slice(0, -1))
      } else if (key === 'Enter') {
        e.preventDefault()
        if (digits && regState === 'registered' && status === 'idle') {
          placeCall(digits)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, digits, regState, status])

  // ── WebSocket reconnect logic ──
  function scheduleReconnect() {
    if (intentionalRef.current) return
    // Prevent duplicate scheduling
    if (reconnectRef.current?.pending) return
    const ref = reconnectRef.current || { attempt: 0 }
    ref.attempt++
    ref.pending = true
    const delay = Math.min(RECONNECT_BASE_MS * Math.pow(2, ref.attempt - 1), RECONNECT_MAX_MS)
    addLog('warn', `Reconnecting in ${Math.round(delay / 1000)}s (attempt ${ref.attempt})...`)
    setRegState('registering')
    ref.timer = setTimeout(() => {
      ref.pending = false
      if (intentionalRef.current) return
      addLog('info', 'Reconnecting...')
      // Clean up old UA
      if (uaRef.current) {
        try { uaRef.current.stop() } catch { /* ignore */ }
        uaRef.current = null
      }
      registererRef.current = null
      if (sipCfgRef.current) {
        connect(sipCfgRef.current)
      } else {
        // SIP config never loaded — re-fetch from API
        fetch(SYNC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: SYNC_TOKEN, action: 'sip_init', email: user?.email }),
        })
          .then(r => r.json())
          .then(data => {
            if (!data.ok || !data.extension) {
              addLog('error', 'No SIP extension found — will retry...')
              scheduleReconnect()
              return
            }
            sipCfgRef.current = data
            connect(data)
          })
          .catch(e => {
            addLog('error', 'Config fetch failed: ' + e.message)
            scheduleReconnect()
          })
      }
    }, delay)
    reconnectRef.current = ref
  }

  function clearReconnect() {
    if (reconnectRef.current?.timer) {
      clearTimeout(reconnectRef.current.timer)
    }
    reconnectRef.current = null
  }

  function connect(cfg) {
    // Guard: prevent duplicate UA creation (React strict mode / race conditions)
    if (uaRef.current) {
      addLog('warn', 'Connect called but UA already exists — skipping')
      return
    }
    if (intentionalRef.current) {
      addLog('warn', 'Connect blocked — intentional disconnect active')
      return
    }

    addLog('info', `Connecting to ${cfg.wss_url}`)

    const uri = UserAgent.makeURI(`sip:${cfg.extension}@${cfg.sip_domain}`)
    if (!uri) { setStatus('error'); return }

    const ua = new UserAgent({
      uri,
      transportOptions: { server: cfg.wss_url },
      authorizationUsername: cfg.extension,
      authorizationPassword: cfg.sip_password,
      logLevel: 'error',
      delegate: {
        onInvite(invitation) {
          const caller = invitation.remoteIdentity?.uri?.user || 'Unknown'
          addLog('incoming', `Incoming call from ${caller}`)
          setCallerID(caller)
          setIncomingSession(invitation)
          setStatus('ringing')
          setOpen(true)
    
          // Play ringtone (if enabled)
          if (ringtoneRef.current && ringtoneOnRef.current) {
            ringtoneRef.current.currentTime = 0
            ringtoneRef.current.play().catch(() => {})
          }
          invitation.stateChange.addListener(state => handleSessionState(state, invitation, caller))
        }
      }
    })

    addLog('info', 'Starting UserAgent...')
    ua.start().then(() => {
      // Bail out if cleanup ran while UA was starting
      if (intentionalRef.current) { ua.stop().catch(() => {}); return }

      addLog('info', 'UA started, transport connected')
      uaRef.current = ua
      clearReconnect()
      reconnectRef.current = { attempt: 0, pending: false }

      // Monitor transport disconnect via stateChange (proper sip.js API)
      // Capture ua ref so stale listeners from old UAs don't trigger reconnect
      if (ua.transport && ua.transport.stateChange) {
        ua.transport.stateChange.addListener(tState => {
          addLog('info', `Transport state: ${tState}`)
          if (tState === 'Disconnected' && !intentionalRef.current && uaRef.current === ua) {
            addLog('error', 'WebSocket disconnected')
            setRegState('error')
            scheduleReconnect()
          }
        })
      }

      // Brief delay to ensure WebSocket is fully stable for SIP transactions
      setTimeout(() => {
        if (intentionalRef.current || !uaRef.current) return

      const registerer = new Registerer(ua, { expires: 120 })
      registererRef.current = registerer
      addLog('info', 'Registerer created, sending REGISTER...')
      registerer.stateChange.addListener(state => {
        addLog('info', `Registerer state: ${state}`)
        if (state === 'Registered') {
          setRegState('registered')
          setStatus(prev => prev === 'registering' ? 'idle' : prev)
          addLog('success', `Registered as ${cfg.extension}@${cfg.sip_domain}`)
        } else if (state === 'Unregistered') {
          if (!intentionalRef.current) {
            setRegState('unregistered')
            addLog('warn', 'Unregistered — will reconnect...')
            // Full reconnect instead of just re-registering (handles 403 recovery)
            scheduleReconnect()
          }
        } else if (state === 'Terminated') {
          if (!intentionalRef.current && uaRef.current === ua) {
            setRegState('error')
            addLog('error', 'Registration terminated')
            scheduleReconnect()
          }
        }
      })
      registerer.register().catch(e => {
        setRegState('error')
        setStatus('error')
        addLog('error', `Registration failed: ${e.message}`)
        scheduleReconnect()
      })
      }, 500)  // end setTimeout — brief delay for transport stability
    }).catch(e => {
      setStatus('error')
      setRegState('error')
      addLog('error', `Connection failed: ${e.message}`)
      scheduleReconnect()
    })
  }

  function disconnect() {
    intentionalRef.current = true
    clearReconnect()
    clearInterval(timerRef.current)
    stopRingtone()
    stopRingback()
    if (sessionRef.current) {
      try { sessionRef.current.bye() } catch { /* ignore */ }
    }
    const oldRegisterer = registererRef.current
    const oldUa = uaRef.current
    const oldSession = sessionRef.current
    // Clear refs immediately so new connect isn't blocked
    uaRef.current = null
    registererRef.current = null
    sessionRef.current = null
    setStatus('idle')
    setRegState('unregistered')
    if (oldRegisterer) {
      try { oldRegisterer.unregister() } catch { /* ignore */ }
    }
    // Delay UA stop so the unregister (Expires: 0) message can reach FreeSWITCH
    const teardown = () => {
      if (oldUa) {
        try {
          if (oldUa.transport?._ws) {
            oldUa.transport._ws.close()
          }
        } catch { /* ignore */ }
        oldUa.stop().catch(() => {})
      }
    }
    if (oldRegisterer) {
      setTimeout(teardown, 500)
    } else if (oldUa) {
      teardown()
    }
  }

  function stopRingtone() {
    if (ringtoneRef.current) {
      ringtoneRef.current.pause()
      ringtoneRef.current.currentTime = 0
    }
  }

  function addHistoryEntry(type, number, durationSec) {
    const entry = { id: Date.now(), type, number, duration: durationSec || 0, timestamp: Date.now() }
    setHistory(prev => [entry, ...prev].slice(0, MAX_HISTORY))
  }

  function handleSessionState(state, session, number) {
    if (state === SessionState.Establishing) {
      setStatus('calling')
      // Start local ringback for outbound calls
      if (session === sessionRef.current) startRingback()
    } else if (state === SessionState.Established) {
      setStatus('in-call')
      setDuration(0)
      stopRingtone()
      stopRingback()
      timerRef.current = setInterval(() => setDuration(d => d + 1), 1000)
      // Attach remote audio
      const remoteStream = new MediaStream()
      session.sessionDescriptionHandler?.peerConnection
        ?.getReceivers()
        ?.forEach(r => { if (r.track) remoteStream.addTrack(r.track) })
      if (audioRef.current) {
        audioRef.current.srcObject = remoteStream
        audioRef.current.volume = volume / 100
        audioRef.current.play().catch(() => {})
      }
      addLog('success', 'Call connected')
    } else if (state === SessionState.Terminated) {
      clearInterval(timerRef.current)
      stopRingtone()
      stopRingback()
      // Save to history
      const num = number || callerID || digits || 'Unknown'
      const wasIncoming = session === incomingSession
      addHistoryEntry(wasIncoming ? 'incoming' : 'outgoing', num, duration)
      setStatus('idle')
      setMuted(false)
      setHeld(false)
      setIncomingSession(null)
      setCallerID('')
      sessionRef.current = null
      setTransferTarget('')
      addLog('info', 'Call ended')
    }
  }

  // DTMF tone frequencies
  const DTMF_FREQS = {
    '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
    '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
    '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
    '*': [941, 1209], '0': [941, 1336], '#': [941, 1477],
  }
  const audioCtxRef = useRef(null)

  function playDtmfTone(key) {
    const freqs = DTMF_FREQS[key]
    if (!freqs) return
    try {
      if (!audioCtxRef.current) audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)()
      const ctx = audioCtxRef.current
      const gain = ctx.createGain()
      gain.gain.value = 0.15
      gain.connect(ctx.destination)
      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      osc1.frequency.value = freqs[0]
      osc2.frequency.value = freqs[1]
      osc1.connect(gain)
      osc2.connect(gain)
      osc1.start()
      osc2.start()
      osc1.stop(ctx.currentTime + 0.15)
      osc2.stop(ctx.currentTime + 0.15)
      gain.gain.setValueAtTime(0.15, ctx.currentTime + 0.13)
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.15)
    } catch { /* silent */ }
  }

  function handleKey(k) {
    setDigits(d => d + k)
    playDtmfTone(k)
    // Send DTMF if in-call
    if (status === 'in-call' && sessionRef.current) {
      sessionRef.current.sessionDescriptionHandler?.sendDtmf?.(k)
    }
  }

  function placeCall(number) {
    if (!number || !uaRef.current || regState !== 'registered') return
    const cfg = sipCfgRef.current
    if (!cfg) return
    const target = UserAgent.makeURI(`sip:${number}@${cfg.sip_domain}`)
    if (!target) return
    const inviter = new Inviter(uaRef.current, target, {
      sessionDescriptionHandlerOptions: { constraints: { audio: true, video: false } }
    })
    sessionRef.current = inviter
    setCallerID(number)
    inviter.stateChange.addListener(state => handleSessionState(state, inviter, number))

    // Attach early media (ringback tone from carrier via 183 Session Progress)
    const attachEarlyMedia = () => {
      const pc = inviter.sessionDescriptionHandler?.peerConnection
      if (!pc) return
      pc.ontrack = (event) => {
        if (audioRef.current && event.streams?.[0]) {
          audioRef.current.srcObject = event.streams[0]
          audioRef.current.volume = volume / 100
          audioRef.current.play().catch(() => {})
        }
      }
    }
    // SDH may not exist until invite(), so also check after
    inviter.delegate = {
      ...inviter.delegate,
      onSessionDescriptionHandler: () => attachEarlyMedia(),
    }

    inviter.invite().then(() => {
      setStatus('calling')
      addLog('outgoing', `Calling ${number}`)
      attachEarlyMedia()
    }).catch(e => {
      addLog('error', `Call failed: ${e.message}`)
      setStatus('idle')
    })
  }

  function handleCall() {
    if (!digits || !uaRef.current || regState !== 'registered') return
    placeCall(digits)
  }

  function handleHangup() {
    clearInterval(timerRef.current)
    stopRingtone()
    if (sessionRef.current) {
      try {
        if (status === 'calling') sessionRef.current.cancel()
        else sessionRef.current.bye()
      } catch { /* ignore */ }
    }
    if (incomingSession && status === 'ringing') {
      try { incomingSession.reject() } catch { /* ignore */ }
      addHistoryEntry('missed', callerID || 'Unknown', 0)
      setIncomingSession(null)
    }
    setStatus('idle')
    setMuted(false)
    setHeld(false)
    setCallerID('')
    setTransferTarget('')
  }

  function handleAnswer() {
    if (!incomingSession) return
    stopRingtone()
    incomingSession.accept({
      sessionDescriptionHandlerOptions: { constraints: { audio: true, video: false } }
    }).then(() => {
      sessionRef.current = incomingSession
      setStatus('in-call')
      addLog('success', 'Call answered')
    }).catch(e => addLog('error', `Answer failed: ${e.message}`))
    setIncomingSession(null)
  }

  // ── Send incoming call to voicemail ──
  function handleSendToVM() {
    if (!incomingSession) return
    stopRingtone()
    // Reject the call with 486 Busy — FreeSWITCH continue_on_fail will route to voicemail
    try { incomingSession.reject({ statusCode: 486 }) } catch { /* ignore */ }
    addLog('info', `Sent ${callerID || 'caller'} to voicemail`)
    addHistoryEntry('missed', callerID || 'Unknown', 0)
    setIncomingSession(null)
    setStatus('idle')
    setCallerID('')
  }

  function handleMute() {
    const session = sessionRef.current
    if (!session) return
    const pc = session.sessionDescriptionHandler?.peerConnection
    if (!pc) return
    pc.getSenders().forEach(s => {
      if (s.track?.kind === 'audio') s.track.enabled = muted
    })
    setMuted(!muted)
    addLog('info', muted ? 'Unmuted' : 'Muted')
  }

  async function handleHold() {
    const session = sessionRef.current
    if (!session) return
    const newHold = !held
    try {
      // SIP.js 0.21.x: hold/unhold via re-INVITE with hold option on SDH
      const sdh = session.sessionDescriptionHandler
      if (!sdh) throw new Error('No session description handler')
      session.sessionDescriptionHandlerOptionsReInvite = {
        ...session.sessionDescriptionHandlerOptionsReInvite,
        hold: newHold,
      }
      await session.invite({
        requestDelegate: {
          onAccept: () => {
            // Mute/unmute local tracks to stop sending audio while on hold
            const pc = sdh.peerConnection
            if (pc) {
              pc.getSenders().forEach(s => { if (s.track && s.track.kind === 'audio') s.track.enabled = !newHold })
            }
          },
        },
      })
      setHeld(newHold)
      addLog('info', newHold ? 'On hold' : 'Resumed')
    } catch (e) {
      addLog('error', `${newHold ? 'Hold' : 'Resume'} failed: ${e.message}`)
    }
  }

  // ── Blind Transfer (via FreeSWITCH API — goes through dialplan for voicemail fallback) ──
  async function handleBlindTransfer() {
    const session = sessionRef.current
    if (!session || !transferTarget) return
    const cfg = sipCfgRef.current
    if (!cfg) return
    addLog('info', `Transferring to ${transferTarget}...`)
    try {
      const res = await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: SYNC_TOKEN,
          action: 'call_transfer',
          from_extension: cfg.extension,
          to_extension: transferTarget,
          mode: 'blind',
        }),
      })
      const data = await res.json()
      if (data.ok) {
        addLog('success', `Transferred to ${transferTarget}`)
        setTransferTarget('')
        setActiveTab('keypad')
        // Don't send BYE — FreeSWITCH transfers the B-leg and will disconnect us when done
      } else {
        addLog('error', `Transfer failed: ${data.message}`)
      }
    } catch (e) {
      addLog('error', `Transfer failed: ${e.message}`)
    }
  }

  // ── Attended Transfer (hold → consult → transfer via API) ──
  async function handleAttendedTransfer() {
    const session = sessionRef.current
    if (!session || !transferTarget) return
    const cfg = sipCfgRef.current
    if (!cfg) return
    // Put current call on hold first
    try {
      const sdh = session.sessionDescriptionHandler
      session.sessionDescriptionHandlerOptionsReInvite = {
        ...session.sessionDescriptionHandlerOptionsReInvite,
        hold: true,
      }
      await session.invite()
      // Mute sender tracks
      const pc = sdh?.peerConnection
      if (pc) pc.getSenders().forEach(s => { if (s.track?.kind === 'audio') s.track.enabled = false })
      setHeld(true)
      addLog('info', `Consulting ${transferTarget}...`)
    } catch (e) {
      addLog('error', `Hold failed: ${e.message}`)
      return
    }
    // Place consultation call to the target
    const target = UserAgent.makeURI(`sip:${transferTarget}@${cfg.sip_domain}`)
    if (!target) { addLog('error', 'Invalid transfer target'); return }
    const inviter = new Inviter(uaRef.current, target, {
      sessionDescriptionHandlerOptions: { constraints: { audio: true, video: false } }
    })
    try {
      await inviter.invite()
      addLog('info', 'Consultation call connected. Click "Complete" to finish transfer.')
      consultRef.current = inviter
      setConsulting(true)
    } catch (e) {
      addLog('error', `Consultation call failed: ${e.message}`)
      consultRef.current = null
      setConsulting(false)
      // Unhold
      try {
        session.sessionDescriptionHandlerOptionsReInvite = { ...session.sessionDescriptionHandlerOptionsReInvite, hold: false }
        await session.invite()
        const pc = session.sessionDescriptionHandler?.peerConnection
        if (pc) pc.getSenders().forEach(s => { if (s.track?.kind === 'audio') s.track.enabled = true })
        setHeld(false)
      } catch {}
    }
  }

  // ── Complete Attended Transfer ──
  async function completeAttendedTransfer() {
    const session = sessionRef.current
    const consult = consultRef.current
    if (!session || !consult) return
    const cfg = sipCfgRef.current
    if (!cfg) return
    addLog('info', `Completing attended transfer to ${transferTarget}...`)
    try {
      // End consultation call
      try { consult.bye() } catch {}
      consultRef.current = null
      // Transfer original call via API
      const res = await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: SYNC_TOKEN,
          action: 'call_transfer',
          from_extension: cfg.extension,
          to_extension: transferTarget,
          mode: 'blind',
        }),
      })
      const data = await res.json()
      if (data.ok) {
        addLog('success', `Attended transfer to ${transferTarget} complete`)
        setTransferTarget('')
        setActiveTab('keypad')
        setConsulting(false)
        try { session.bye() } catch {}
      } else {
        addLog('error', `Transfer failed: ${data.message}`)
        setConsulting(false)
        try { await session.unhold(); setHeld(false) } catch {}
      }
    } catch (e) {
      addLog('error', `Transfer failed: ${e.message}`)
      setConsulting(false)
      try { await session.unhold(); setHeld(false) } catch {}
    }
  }

  // ── Contact management ──
  function saveContact() {
    if (!contactForm?.name || !contactForm?.number) return
    if (contactForm.id) {
      setContacts(prev => prev.map(c => c.id === contactForm.id ? { ...c, name: contactForm.name, number: contactForm.number } : c))
    } else {
      setContacts(prev => [...prev, { id: Date.now(), name: contactForm.name, number: contactForm.number }])
    }
    setContactForm(null)
  }

  function deleteContact(id) {
    setContacts(prev => prev.filter(c => c.id !== id))
  }

  const isActive  = status === 'in-call'
  const isCalling = status === 'calling'
  const isRinging = status === 'ringing'
  const canCall   = digits.length > 0 && regState === 'registered' && (status === 'idle')

  const regDot = regState === 'registered' ? 'dot-green'
               : regState === 'registering' ? 'dot-yellow'
               : 'dot-red'

  // Find contact name for a number
  function contactName(num) {
    const c = contacts.find(c => c.number === num)
    return c ? c.name : null
  }

  return (
    <>
      <audio ref={audioRef} autoPlay style={{ display: 'none' }} />
      <audio ref={ringtoneRef} loop preload="auto" style={{ display: 'none' }}>
        <source src="/ringtone.wav" type="audio/wav" />
      </audio>

      {/* FAB trigger */}
      {!open && (
        <button className={`dialer-fab ${regState === 'registered' ? 'dialer-fab-reg' : 'dialer-fab-unreg'}${isRinging ? ' dialer-fab-ringing' : ''}${isActive ? ' dialer-fab-active' : ''}`} onClick={() => { setOpen(true); setSipActive(true) }} title={isRinging ? 'Incoming Call!' : isActive ? 'Call In Progress' : regState === 'registered' ? `Registered - Ext ${sipCfgRef.current?.extension}` : 'Open Dialer'}>
          <i className={`fa-solid ${isRinging ? 'fa-phone-volume' : isActive ? 'fa-phone-flip' : 'fa-phone'}`} />
          {isRinging && <span className="dialer-fab-badge"><i className="fa-solid fa-bell" /></span>}
          {isActive && <span className="dialer-fab-badge dialer-fab-badge-active"><i className="fa-solid fa-circle" /></span>}
        </button>
      )}

      {/* Dialer panel */}
      {open && (
        <div className="dialer-panel">

          {/* Header */}
          <div className="dialer-header">
            <div className="dialer-title">
              <span className={`dialer-dot ${regDot}`} />
              <span>
                {regState === 'registered' ? `Ext ${sipCfgRef.current?.extension}` :
                 regState === 'registering' ? 'Connecting...' :
                 regState === 'error'       ? 'Not Registered' : 'Dialer'}
              </span>
            </div>
            <div className="dialer-header-btns">
              <button onClick={() => setOpen(false)} title="Minimize to icon" className="dialer-hbtn">
                <i className="fa-solid fa-phone" />
              </button>
              <button onClick={() => setCloseConfirm(true)} title="Close" className="dialer-hbtn dialer-close">
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
          </div>

          {/* Dialer body */}
            <>
              {/* Incoming call banner */}
              {isRinging && (
                <div className="dialer-incoming">
                  <i className="fa-solid fa-phone fa-beat" />
                  <span>Incoming: {contactName(callerID) || callerID}</span>
                  <div className="dialer-incoming-btns">
                    <button className="dialer-btn-answer" onClick={handleAnswer} title="Answer">
                      <i className="fa-solid fa-phone" />
                    </button>
                    <button className="dialer-btn-vm" onClick={handleSendToVM} title="Send to Voicemail">
                      <i className="fa-solid fa-voicemail" />
                    </button>
                    <button className="dialer-btn-decline" onClick={handleHangup} title="Decline">
                      <i className="fa-solid fa-phone-slash" />
                    </button>
                  </div>
                </div>
              )}

              {/* Display */}
              <div className="dialer-display">
                <div className="dialer-digits">
                  {digits || (isActive ? (contactName(callerID) || callerID || 'In Call') : isCalling ? 'Calling...' : '')}
                </div>
                {isActive && (
                  <div className="dialer-timer">
                    <i className="fa-regular fa-clock" /> {formatDuration(duration)}
                  </div>
                )}
                {digits && !isActive && !isCalling && (
                  <button className="dialer-backspace" onClick={() => setDigits(d => d.slice(0, -1))}>
                    <i className="fa-solid fa-delete-left" />
                  </button>
                )}
              </div>

              {/* Tab bar */}
              <div className="dialer-tabs">
                {[
                  { id: 'keypad',   icon: 'fa-table-cells', label: 'Keypad' },
                  { id: 'history',  icon: 'fa-clock-rotate-left', label: 'History' },
                  { id: 'contacts', icon: 'fa-address-book', label: 'Contacts' },
                  { id: 'log',      icon: 'fa-list', label: 'Log' },
                ].map(t => (
                  <button
                    key={t.id}
                    className={`dialer-tab${activeTab === t.id ? ' active' : ''}`}
                    onClick={() => setActiveTab(t.id)}
                    title={t.label}
                  >
                    <i className={`fa-solid ${t.icon}`} />
                  </button>
                ))}
                {isActive && (
                  <button
                    className={`dialer-tab${activeTab === 'transfer' ? ' active' : ''}`}
                    onClick={() => setActiveTab('transfer')}
                    title="Transfer"
                  >
                    <i className="fa-solid fa-right-left" />
                  </button>
                )}
              </div>

              {/* ── Keypad Tab ── */}
              {activeTab === 'keypad' && (
                <div className="dialer-keypad">
                  {KEYS.map(row => (
                    <div key={row.join('')} className="dialer-row">
                      {row.map(k => (
                        <button key={k} className="dialer-key" onClick={() => handleKey(k)}>{k}</button>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* ── History Tab ── */}
              {activeTab === 'history' && (
                <div className="dialer-history">
                  {history.length === 0 && <div className="dialer-empty">No call history</div>}
                  {history.map(h => (
                    <div key={h.id} className="dialer-history-row" onClick={() => { setDigits(h.number); setActiveTab('keypad') }}>
                      <i className={`fa-solid ${
                        h.type === 'outgoing' ? 'fa-arrow-up-right' :
                        h.type === 'incoming' ? 'fa-arrow-down-left' :
                        'fa-phone-missed'
                      } history-icon history-${h.type}`} />
                      <div className="history-info">
                        <span className="history-number">{contactName(h.number) || h.number}</span>
                        <span className="history-meta">{formatDate(h.timestamp)}{h.duration > 0 ? ` - ${formatDuration(h.duration)}` : ''}</span>
                      </div>
                      <button
                        className="history-call-btn"
                        onClick={(e) => { e.stopPropagation(); setDigits(h.number); placeCall(h.number) }}
                        title="Call"
                        disabled={regState !== 'registered' || isActive || isCalling}
                      >
                        <i className="fa-solid fa-phone" />
                      </button>
                    </div>
                  ))}
                  {history.length > 0 && (
                    <button className="dialer-clear-history" onClick={() => setHistory([])}>
                      <i className="fa-solid fa-trash" /> Clear History
                    </button>
                  )}
                </div>
              )}

              {/* ── Contacts Tab ── */}
              {activeTab === 'contacts' && (
                <div className="dialer-contacts">
                  {contactForm ? (
                    <div className="contact-form">
                      <input
                        className="contact-input"
                        placeholder="Name"
                        value={contactForm.name}
                        onChange={e => setContactForm(f => ({ ...f, name: e.target.value }))}
                      />
                      <input
                        className="contact-input"
                        placeholder="Number / Extension"
                        value={contactForm.number}
                        onChange={e => setContactForm(f => ({ ...f, number: e.target.value }))}
                      />
                      <div className="contact-form-btns">
                        <button className="contact-save-btn" onClick={saveContact} disabled={!contactForm.name || !contactForm.number}>
                          <i className="fa-solid fa-check" /> Save
                        </button>
                        <button className="contact-cancel-btn" onClick={() => setContactForm(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button className="contact-add-btn" onClick={() => setContactForm({ name: '', number: digits || '' })}>
                        <i className="fa-solid fa-plus" /> Add Contact
                      </button>
                      {contacts.length === 0 && <div className="dialer-empty">No contacts saved</div>}
                      {contacts.map(c => (
                        <div key={c.id} className="contact-row">
                          <div className="contact-avatar">{c.name[0]?.toUpperCase()}</div>
                          <div className="contact-info" onClick={() => { setDigits(c.number); setActiveTab('keypad') }}>
                            <span className="contact-name">{c.name}</span>
                            <span className="contact-number">{c.number}</span>
                          </div>
                          <button
                            className="history-call-btn"
                            onClick={() => { setDigits(c.number); placeCall(c.number) }}
                            title="Call"
                            disabled={regState !== 'registered' || isActive || isCalling}
                          >
                            <i className="fa-solid fa-phone" />
                          </button>
                          <button
                            className="contact-edit-btn"
                            onClick={() => setContactForm({ id: c.id, name: c.name, number: c.number })}
                            title="Edit"
                          >
                            <i className="fa-solid fa-pen" />
                          </button>
                          <button className="contact-del-btn" onClick={() => deleteContact(c.id)} title="Delete">
                            <i className="fa-solid fa-trash" />
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}

              {/* ── Log Tab ── */}
              {activeTab === 'log' && (
                <div className="dialer-log">
                  {log.length === 0 && <div className="dialer-empty">No recent events</div>}
                  {log.map((entry, i) => (
                    <div key={i} className={`dialer-log-entry log-${entry.type}`}>
                      <span className="log-time">{entry.time}</span>
                      <span>{entry.text}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* ── Transfer Tab ── */}
              {activeTab === 'transfer' && isActive && (
                <div className="dialer-transfer">
                  <div className="transfer-label">Transfer call to:</div>
                  <input
                    className="transfer-input"
                    placeholder="Extension or number"
                    value={transferTarget}
                    onChange={e => setTransferTarget(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && transferTarget) handleBlindTransfer() }}
                  />
                  {/* Quick transfer to contacts */}
                  {contacts.length > 0 && (
                    <div className="transfer-contacts">
                      {contacts.map(c => (
                        <button key={c.id} className="transfer-quick" onClick={() => setTransferTarget(c.number)}>
                          {c.name} ({c.number})
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="transfer-btns">
                    <button
                      className="transfer-blind-btn"
                      onClick={handleBlindTransfer}
                      disabled={!transferTarget}
                      title="Blind transfer — immediately sends call"
                    >
                      <i className="fa-solid fa-right-left" /> Blind
                    </button>
                    <button
                      className="transfer-attended-btn"
                      onClick={handleAttendedTransfer}
                      disabled={!transferTarget}
                      title="Attended transfer — consult first, then transfer"
                    >
                      <i className="fa-solid fa-users" /> Attended
                    </button>
                  </div>
                </div>
              )}

              {/* Action bar */}
              <div className="dialer-actions">
                {(isActive || isCalling) ? (
                  <>
                    {isActive && (
                      <>
                        <button
                          className={`dialer-act-btn${muted ? ' active-red' : ''}`}
                          onClick={handleMute}
                          title={muted ? 'Unmute' : 'Mute'}
                        >
                          <i className={`fa-solid ${muted ? 'fa-microphone-slash' : 'fa-microphone'}`} />
                        </button>
                        <button
                          className={`dialer-act-btn${held ? ' active-yellow' : ''}`}
                          onClick={handleHold}
                          title={held ? 'Resume' : 'Hold'}
                        >
                          <i className={`fa-solid ${held ? 'fa-play' : 'fa-pause'}`} />
                        </button>
                      </>
                    )}
                    <button className="dialer-btn-hangup" onClick={handleHangup}>
                      <i className="fa-solid fa-phone-slash" />
                    </button>
                  </>
                ) : (
                  <button
                    className="dialer-btn-call"
                    onClick={handleCall}
                    disabled={!canCall}
                    title="Call"
                  >
                    <i className="fa-solid fa-phone" />
                  </button>
                )}
              </div>

              {/* Volume & Ringtone controls */}
              <div className="dialer-volume">
                <i className={`fa-solid ${volume === 0 ? 'fa-volume-xmark' : volume < 50 ? 'fa-volume-low' : 'fa-volume-high'}`} />
                <input
                  type="range" min="0" max="100" value={volume}
                  onChange={e => setVolume(Number(e.target.value))}
                  className="volume-slider"
                />
                <span className="volume-val">{volume}%</span>
                <button
                  className={`ringtone-toggle${ringtoneOn ? '' : ' ringtone-off'}`}
                  onClick={() => setRingtoneOn(v => !v)}
                  title={ringtoneOn ? 'Ringtone ON — click to mute' : 'Ringtone OFF — click to enable'}
                >
                  <i className={`fa-solid ${ringtoneOn ? 'fa-bell' : 'fa-bell-slash'}`} />
                </button>
              </div>

              {/* Status */}
              {status === 'error' && (
                <div className="dialer-status-error">
                  <i className="fa-solid fa-triangle-exclamation" />
                  <span>No SIP extension found for your account. Assign one in FusionPBX under <b>Accounts &rarr; Extensions</b>.</span>
                </div>
              )}
            </>

          {/* Close confirmation overlay */}
          {closeConfirm && (
            <div className="dialer-confirm-overlay">
              <div className="dialer-confirm">
                <div className="dialer-confirm-icon">
                  <i className="fa-solid fa-triangle-exclamation" />
                </div>
                <div className="dialer-confirm-title">Close Dialer?</div>
                <p className="dialer-confirm-text">
                  Closing will <strong>unregister</strong> your extension. You will not be able to make or receive calls until you reopen the dialer.
                </p>
                <div className="dialer-confirm-btns">
                  <button className="dialer-confirm-btn dialer-confirm-minimize" onClick={() => { setCloseConfirm(false); setOpen(false) }}>
                    <i className="fa-solid fa-window-minimize" /> Minimize
                  </button>
                  <button className="dialer-confirm-btn dialer-confirm-close" onClick={() => { setCloseConfirm(false); setOpen(false); setSipActive(false) }}>
                    <i className="fa-solid fa-power-off" /> Close & Unregister
                  </button>
                </div>
                <button className="dialer-confirm-cancel" onClick={() => setCloseConfirm(false)}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}
