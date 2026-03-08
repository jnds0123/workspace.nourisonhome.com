import { useState, useEffect, useRef } from 'react'
import './VoicemailInbox.css'

const API_URL  = '/pbx/app/workspace/user_api.php'
const API_TOKEN = 'ws-fusion-2026-token'

function formatDate(epoch) {
  if (!epoch) return '—'
  const d = new Date(epoch * 1000)
  const now = new Date()
  const diff = now - d
  if (diff < 60000) return 'Just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  if (diff < 172800000) return 'Yesterday'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined })
}

function formatTime(epoch) {
  if (!epoch) return ''
  return new Date(epoch * 1000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

function formatDuration(secs) {
  if (!secs) return '0:00'
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export default function VoicemailInbox({ extension, onClose }) {
  const [messages, setMessages] = useState([])
  const [loading, setLoading]   = useState(true)
  const [playing, setPlaying]   = useState(null)
  const [audioLoading, setAudioLoading] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [downloading, setDownloading] = useState(null)
  const [forwardTarget, setForwardTarget] = useState(null) // msg being forwarded
  const [forwardExt, setForwardExt] = useState('')
  const [forwardLoading, setForwardLoading] = useState(false)
  const [extensions, setExtensions] = useState([])
  const audioRef = useRef(null)

  async function loadMessages() {
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: API_TOKEN, action: 'voicemail_list', extension }),
      })
      const data = await res.json()
      if (data.ok) setMessages(data.messages)
    } catch { /* silent */ }
    setLoading(false)
  }

  useEffect(() => { loadMessages() }, [extension])

  useEffect(() => {
    // Load extensions for forward picker (exclude 1001 admin and current extension)
    fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: API_TOKEN, action: 'extensions_list' }),
    })
      .then(r => r.json())
      .then(data => {
        if (data.ok) setExtensions(data.extensions.filter(e => e.extension !== '1001' && e.extension !== extension))
      })
      .catch(() => {})
  }, [extension])

  async function handlePlay(msg) {
    // If already playing this message, pause
    if (playing === msg.id) {
      if (audioRef.current) { audioRef.current.pause(); audioRef.current = null }
      setPlaying(null)
      return
    }

    // Stop any current playback
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null }

    setAudioLoading(msg.id)
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: API_TOKEN, action: 'voicemail_audio', extension, message_id: msg.id }),
      })
      const data = await res.json()
      if (data.ok && data.audio_base64) {
        const mime = data.format === 'mp3' ? 'audio/mpeg' : 'audio/wav'
        const audio = new Audio(`data:${mime};base64,${data.audio_base64}`)
        audio.onended = () => { setPlaying(null); audioRef.current = null }
        audio.play()
        audioRef.current = audio
        setPlaying(msg.id)

        // Mark as read if not already
        if (!msg.read) {
          await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: API_TOKEN, action: 'voicemail_toggle_read', extension, message_id: msg.id }),
          })
          setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, read: Date.now() / 1000, status: 'saved' } : m))
        }
      }
    } catch { /* silent */ }
    setAudioLoading(null)
  }

  async function handleDownload(msg) {
    setDownloading(msg.id)
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: API_TOKEN, action: 'voicemail_audio', extension, message_id: msg.id }),
      })
      const data = await res.json()
      if (data.ok && data.audio_base64) {
        const mime = data.format === 'mp3' ? 'audio/mpeg' : 'audio/wav'
        const ext = data.format === 'mp3' ? 'mp3' : 'wav'
        const blob = new Blob([Uint8Array.from(atob(data.audio_base64), c => c.charCodeAt(0))], { type: mime })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `voicemail-${msg.caller_number || 'unknown'}-${new Date(msg.created * 1000).toISOString().slice(0, 10)}.${ext}`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      }
    } catch { /* silent */ }
    setDownloading(null)
  }

  function handleForwardOpen(msg) {
    setForwardTarget(msg)
    setForwardExt('')
  }

  async function handleForwardSubmit() {
    if (!forwardTarget || !forwardExt) return
    setForwardLoading(true)
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: API_TOKEN, action: 'voicemail_forward',
          extension, message_id: forwardTarget.id, target_extension: forwardExt,
        }),
      })
      const data = await res.json()
      if (data.ok) setForwardTarget(null)
    } catch { /* silent */ }
    setForwardLoading(false)
  }

  async function handleToggleRead(msg) {
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: API_TOKEN, action: 'voicemail_toggle_read', extension, message_id: msg.id }),
      })
      const data = await res.json()
      if (data.ok) {
        setMessages(prev => prev.map(m =>
          m.id === msg.id ? { ...m, read: data.read ? data.read_epoch : null, status: data.read ? 'saved' : 'new' } : m
        ))
      }
    } catch { /* silent */ }
  }

  async function handleDelete(msg) {
    setDeleting(msg.id)
    try {
      // Stop playback if this message is playing
      if (playing === msg.id && audioRef.current) { audioRef.current.pause(); audioRef.current = null; setPlaying(null) }

      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: API_TOKEN, action: 'voicemail_delete', extension, message_id: msg.id }),
      })
      const data = await res.json()
      if (data.ok) {
        setMessages(prev => prev.filter(m => m.id !== msg.id))
      }
    } catch { /* silent */ }
    setDeleting(null)
  }

  // Cleanup audio on unmount
  useEffect(() => {
    return () => { if (audioRef.current) { audioRef.current.pause(); audioRef.current = null } }
  }, [])

  const unreadCount = messages.filter(m => !m.read).length

  return (
    <div className="vmi-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="vmi-modal">
        <div className="vmi-head">
          <h2>
            <i className="fa-solid fa-voicemail" /> Voicemail Inbox
            {unreadCount > 0 && <span className="vmi-unread-badge">{unreadCount} new</span>}
          </h2>
          <div className="vmi-head-right">
            <span className="vmi-ext-badge"><i className="fa-solid fa-phone" /> Ext {extension}</span>
            <button className="vmi-close" onClick={onClose}><i className="fa-solid fa-xmark" /></button>
          </div>
        </div>

        <div className="vmi-body">
          {loading ? (
            <div className="vmi-empty"><i className="fa-solid fa-spinner fa-spin" /> Loading messages...</div>
          ) : messages.length === 0 ? (
            <div className="vmi-empty">
              <i className="fa-solid fa-inbox" />
              <p>No voicemail messages</p>
              <span>When someone leaves a voicemail, it will appear here.</span>
            </div>
          ) : (
            <div className="vmi-list">
              {messages.map(msg => (
                <div
                  key={msg.id}
                  className={`vmi-msg ${!msg.read ? 'vmi-msg-unread' : ''} ${playing === msg.id ? 'vmi-msg-playing' : ''}`}
                >
                  <div className="vmi-msg-left">
                    <button
                      className={`vmi-play-btn ${playing === msg.id ? 'vmi-playing' : ''}`}
                      onClick={() => handlePlay(msg)}
                      disabled={audioLoading === msg.id}
                    >
                      {audioLoading === msg.id
                        ? <i className="fa-solid fa-spinner fa-spin" />
                        : playing === msg.id
                          ? <i className="fa-solid fa-pause" />
                          : <i className="fa-solid fa-play" />}
                    </button>
                  </div>

                  <div className="vmi-msg-info">
                    <div className="vmi-msg-caller">
                      <span className="vmi-caller-name">{msg.caller_name || 'Unknown'}</span>
                      <span className="vmi-caller-number">{msg.caller_number || '—'}</span>
                      {!msg.read && <span className="vmi-new-dot" />}
                    </div>
                    <div className="vmi-msg-meta">
                      <span><i className="fa-regular fa-clock" /> {formatDate(msg.created)}</span>
                      <span><i className="fa-solid fa-stopwatch" /> {formatDuration(msg.duration)}</span>
                      {msg.created && <span className="vmi-time">{formatTime(msg.created)}</span>}
                    </div>
                    {msg.transcription && (
                      <div className="vmi-transcription">
                        <i className="fa-solid fa-quote-left" /> {msg.transcription}
                      </div>
                    )}
                  </div>

                  <div className="vmi-msg-actions">
                    <button
                      className="vmi-act-btn vmi-act-download"
                      onClick={() => handleDownload(msg)}
                      disabled={downloading === msg.id}
                      title="Download"
                    >
                      {downloading === msg.id
                        ? <i className="fa-solid fa-spinner fa-spin" />
                        : <i className="fa-solid fa-download" />}
                    </button>
                    <button
                      className="vmi-act-btn vmi-act-forward"
                      onClick={() => handleForwardOpen(msg)}
                      title="Forward to another user"
                    >
                      <i className="fa-solid fa-share" />
                    </button>
                    <button
                      className="vmi-act-btn"
                      onClick={() => handleToggleRead(msg)}
                      title={msg.read ? 'Mark as unread' : 'Mark as read'}
                    >
                      <i className={`fa-solid ${msg.read ? 'fa-envelope' : 'fa-envelope-open'}`} />
                    </button>
                    <button
                      className="vmi-act-btn vmi-act-delete"
                      onClick={() => handleDelete(msg)}
                      disabled={deleting === msg.id}
                      title="Delete"
                    >
                      {deleting === msg.id
                        ? <i className="fa-solid fa-spinner fa-spin" />
                        : <i className="fa-solid fa-trash" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {forwardTarget && (
          <div className="vmi-fwd-overlay" onClick={e => { if (e.target === e.currentTarget) setForwardTarget(null) }}>
            <div className="vmi-fwd-box">
              <div className="vmi-fwd-title">
                <i className="fa-solid fa-share" /> Forward Voicemail
              </div>
              <p className="vmi-fwd-info">
                From <strong>{forwardTarget.caller_name || 'Unknown'}</strong> ({forwardTarget.caller_number || '---'}) - {formatDuration(forwardTarget.duration)}
              </p>
              <label className="vmi-fwd-label">Forward to extension:</label>
              <select className="vmi-fwd-select" value={forwardExt} onChange={e => setForwardExt(e.target.value)}>
                <option value="">Select extension...</option>
                {extensions.map(e => (
                  <option key={e.extension} value={e.extension}>
                    {e.extension} - {e.effective_caller_id_name || e.description || ''}
                  </option>
                ))}
              </select>
              <div className="vmi-fwd-btns">
                <button className="vmi-fwd-cancel" onClick={() => setForwardTarget(null)}>Cancel</button>
                <button className="vmi-fwd-send" disabled={!forwardExt || forwardLoading} onClick={handleForwardSubmit}>
                  {forwardLoading ? <><i className="fa-solid fa-spinner fa-spin" /> Sending...</> : <><i className="fa-solid fa-share" /> Forward</>}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="vmi-footer">
          <span className="vmi-footer-info">
            {messages.length} message{messages.length !== 1 ? 's' : ''}
            {unreadCount > 0 && ` (${unreadCount} unread)`}
          </span>
          <button className="vmi-btn-refresh" onClick={() => { setLoading(true); loadMessages() }}>
            <i className="fa-solid fa-arrows-rotate" /> Refresh
          </button>
          <button className="vmi-btn-close" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}
