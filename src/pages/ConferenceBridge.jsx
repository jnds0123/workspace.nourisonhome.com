import { useState, useEffect, useRef, useCallback } from 'react'
import './UserManagement.css'

const API_URL = '/pbx/app/workspace/user_api.php'
const UPLOAD_URL = '/pbx/app/workspace/upload_api.php'
const API_TOKEN = 'ws-fusion-2026-token'

const PROFILES = [
  { value: 'default', label: 'Default' },
  { value: 'wait-mod', label: 'Wait for Moderator' },
  { value: 'wideband', label: 'Wideband' },
  { value: 'ultrawideband', label: 'Ultra Wideband' },
  { value: 'cdquality', label: 'CD Quality' },
]

const BLANK_ROOM = {
  room_name: '',
  profile: 'default',
  moderator_pin: '',
  participant_pin: '',
  max_members: 0,
  record: false,
  wait_for_moderator: false,
  mute_on_join: false,
  announce_name: false,
  announce_count: false,
  moderator_end_conference: false,
  enabled: true,
}

const BLANK_CONFERENCE = {
  conference_center_name: '',
  extension: '',
  pin_length: 6,
  greeting: '',
  description: '',
  enabled: true,
  rooms: [],
}

function ToggleRow({ icon, label, value, onChange }) {
  return (
    <div className="um-toggle-row" onClick={() => onChange(!value)}>
      <span className="um-toggle-label">
        <i className={`fa-solid ${icon}`} />
        {label}
      </span>
      <div className={`um-toggle ${value ? 'um-toggle-on' : ''}`}>
        <span className="um-toggle-thumb" />
      </div>
    </div>
  )
}

async function apiCall(action, params = {}) {
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: API_TOKEN, action, ...params }),
    })
    return await res.json()
  } catch (e) {
    return { ok: false, error: e.message }
  }
}

export default function ConferenceBridge() {
  const [conferences, setConferences] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editId, setEditId] = useState(null)
  const [form, setForm] = useState(BLANK_CONFERENCE)
  const [tab, setTab] = useState('general')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [msgOk, setMsgOk] = useState(true)
  const [delConfirm, setDelConfirm] = useState(null)
  const [activeConfs, setActiveConfs] = useState([])
  const [uploadingGreeting, setUploadingGreeting] = useState(false)
  const pollRef = useRef(null)
  const greetingInputRef = useRef(null)

  // Upload greeting file
  async function uploadGreeting(file) {
    if (file.size > 10 * 1024 * 1024) {
      setMsg('File too large (max 10MB)')
      setMsgOk(false)
      return
    }
    setUploadingGreeting(true)
    try {
      const fd = new FormData()
      fd.append('token', API_TOKEN)
      fd.append('type', 'conference_greeting')
      fd.append('file', file)
      const res = await fetch(UPLOAD_URL, { method: 'POST', body: fd })
      const data = await res.json()
      if (data.ok) {
        setForm(f => ({ ...f, greeting: data.path }))
        setMsg('Greeting uploaded')
        setMsgOk(true)
      } else {
        setMsg(data.message || 'Upload failed')
        setMsgOk(false)
      }
    } catch (e) {
      setMsg('Upload failed: ' + e.message)
      setMsgOk(false)
    }
    setUploadingGreeting(false)
  }

  // Load conference list
  const loadConferences = useCallback(async () => {
    const data = await apiCall('conference_list')
    if (data.ok) {
      // Filter out any conferences tied to admin extension 1001
      const centers = (data.centers || []).map(c => ({
        ...c,
        extension: c.conference_center_extension,
        pin_length: c.conference_center_pin_length,
        description: c.conference_center_description,
        greeting: c.conference_center_greeting,
        enabled: c.conference_center_enabled,
        room_count: parseInt(c.room_count, 10) || 0,
        rooms: (data.rooms || []).filter(r => r.conference_center_uuid === c.conference_center_uuid),
      }))
      const filtered = centers.filter(c => c.extension !== '1001')
      setConferences(filtered)
    }
    setLoading(false)
  }, [])

  // Poll active conferences
  const pollActive = useCallback(async () => {
    const data = await apiCall('conference_active')
    if (data.ok) {
      setActiveConfs(data.conferences || data.active || [])
    }
  }, [])

  useEffect(() => {
    loadConferences()
    pollActive()
    pollRef.current = setInterval(pollActive, 5000)
    return () => clearInterval(pollRef.current)
  }, [loadConferences, pollActive])

  // Open modal for new conference
  function openNew() {
    setEditId(null)
    setForm({ ...BLANK_CONFERENCE, rooms: [] })
    setTab('general')
    setMsg('')
    setShowModal(true)
  }

  // Open modal for editing
  async function openEdit(conf) {
    setEditId(conf.conference_center_uuid || conf.id)
    setTab('general')
    setMsg('')
    // Load full details
    const data = await apiCall('conference_get', { conference_center_uuid: conf.conference_center_uuid || conf.id })
    if (data.ok && data.center) {
      const cc = data.center
      setForm({
        conference_center_name: cc.conference_center_name || '',
        extension: cc.conference_center_extension || '',
        pin_length: cc.conference_center_pin_length ?? 6,
        greeting: cc.conference_center_greeting || '',
        description: cc.conference_center_description || '',
        enabled: cc.conference_center_enabled !== false && cc.conference_center_enabled !== 'false',
        rooms: (data.rooms || []).map(r => ({
          conference_room_uuid: r.conference_room_uuid,
          room_name: r.conference_room_name || '',
          profile: r.profile || 'default',
          moderator_pin: r.moderator_pin || '',
          participant_pin: r.participant_pin || '',
          max_members: r.max_members ?? 0,
          record: r.record === true || r.record === 'true',
          wait_for_moderator: r.wait_mod === true || r.wait_mod === 'true',
          mute_on_join: r.mute === true || r.mute === 'true',
          announce_name: r.announce_name === true || r.announce_name === 'true',
          announce_count: r.announce_count === true || r.announce_count === 'true',
          moderator_end_conference: r.moderator_endconf === true || r.moderator_endconf === 'true',
          enabled: r.enabled !== false && r.enabled !== 'false',
        })),
      })
    } else {
      setForm({
        conference_center_name: conf.conference_center_name || '',
        extension: conf.extension || '',
        pin_length: conf.pin_length ?? 6,
        greeting: conf.greeting || '',
        description: conf.description || '',
        enabled: conf.enabled !== false && conf.enabled !== 'false',
        rooms: [],
      })
    }
    setShowModal(true)
  }

  // Save
  async function handleSave() {
    if (!form.conference_center_name.trim()) {
      setMsg('Conference name is required')
      setMsgOk(false)
      return
    }
    if (!form.extension.trim()) {
      setMsg('Extension is required')
      setMsgOk(false)
      return
    }
    setSaving(true)
    setMsg('')
    const payload = {
      name: form.conference_center_name,
      extension: form.extension,
      pin_length: parseInt(form.pin_length, 10) || 6,
      greeting: form.greeting,
      description: form.description,
      enabled: form.enabled,
      rooms: form.rooms.map(r => ({
        name: r.room_name,
        profile: r.profile,
        moderator_pin: r.moderator_pin,
        participant_pin: r.participant_pin,
        max_members: parseInt(r.max_members, 10) || 0,
        record: r.record,
        wait_mod: r.wait_for_moderator,
        mute: r.mute_on_join,
        announce_name: r.announce_name,
        announce_count: r.announce_count,
        moderator_endconf: r.moderator_end_conference,
        enabled: r.enabled,
        description: r.description || '',
      })),
    }
    if (editId) payload.conference_center_uuid = editId
    const data = await apiCall('conference_save', payload)
    setSaving(false)
    if (data.ok) {
      setMsg(editId ? 'Conference updated' : 'Conference created')
      setMsgOk(true)
      await loadConferences()
      setTimeout(() => setShowModal(false), 800)
    } else {
      setMsg(data.message || data.error || 'Save failed')
      setMsgOk(false)
    }
  }

  // Delete
  async function handleDelete(id) {
    await apiCall('conference_delete', { conference_center_uuid: id })
    setDelConfirm(null)
    loadConferences()
  }

  // Room helpers
  function addRoom() {
    setForm(f => ({ ...f, rooms: [...f.rooms, { ...BLANK_ROOM }] }))
  }

  function updateRoom(idx, key, val) {
    setForm(f => {
      const rooms = [...f.rooms]
      rooms[idx] = { ...rooms[idx], [key]: val }
      return { ...f, rooms }
    })
  }

  function removeRoom(idx) {
    setForm(f => ({ ...f, rooms: f.rooms.filter((_, i) => i !== idx) }))
  }

  // Count active participants across all live conferences
  const totalActive = activeConfs.reduce((sum, a) => sum + (a.member_count || 0), 0)

  // Check if a conference is currently active
  function getActiveInfo(confId) {
    return activeConfs.find(a => a.conference_center_uuid === confId)
  }

  return (
    <div className="um-page">
      {/* Header */}
      <div className="um-header">
        <div>
          <div className="um-title">
            <i className="fa-solid fa-users-between-lines" style={{ color: 'var(--accent)' }} />
            Conference Bridge
            <span className="um-count">{conferences.length}</span>
          </div>
          <div className="um-sub">
            Manage dial-in conference centers and rooms
            {totalActive > 0 && (
              <span className="um-badge um-badge-active" style={{ marginLeft: 12 }}>
                <i className="fa-solid fa-signal" style={{ marginRight: 4, fontSize: 10 }} />
                {totalActive} active participant{totalActive !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="um-btn-add" onClick={openNew}>
            <i className="fa-solid fa-plus" /> New Conference
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="um-card">
        <table className="um-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Extension</th>
              <th>PIN Length</th>
              <th>Rooms</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="um-empty">
                  <i className="fa-solid fa-spinner fa-spin" />
                  <b>Loading conferences...</b>
                </td>
              </tr>
            ) : conferences.length === 0 ? (
              <tr>
                <td colSpan={6} className="um-empty">
                  <i className="fa-solid fa-users-between-lines" />
                  <b>No conference bridges</b>
                  <span>Click "New Conference" to create one</span>
                </td>
              </tr>
            ) : (
              conferences.map(conf => {
                const active = getActiveInfo(conf.conference_center_uuid || conf.id)
                return (
                  <tr key={conf.conference_center_uuid || conf.id}>
                    <td>
                      <div className="um-user-cell">
                        <div
                          className="um-avatar"
                          style={{ background: 'var(--accent)', fontSize: 12 }}
                        >
                          <i className="fa-solid fa-users-between-lines" />
                        </div>
                        <div>
                          <div className="um-name">{conf.conference_center_name}</div>
                          {conf.description && (
                            <div className="um-cell-muted" style={{ fontSize: 11 }}>{conf.description}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="um-ext-badge">
                        <i className="fa-solid fa-phone" />
                        {conf.extension}
                      </span>
                    </td>
                    <td className="um-cell-muted">{conf.pin_length || 6}</td>
                    <td>
                      <span className="um-cell-muted">{conf.room_count ?? (conf.rooms || []).length}</span>
                    </td>
                    <td>
                      {active ? (
                        <span className="um-badge um-badge-active">
                          <i className="fa-solid fa-signal" style={{ marginRight: 4, fontSize: 10 }} />
                          {active.member_count || 0} live
                        </span>
                      ) : conf.enabled === false || conf.enabled === 'false' ? (
                        <span className="um-badge um-badge-off">Disabled</span>
                      ) : (
                        <span className="um-badge um-badge-off">Idle</span>
                      )}
                    </td>
                    <td>
                      <div className="um-row-actions">
                        <button
                          className="um-act-btn"
                          title="Edit"
                          onClick={() => openEdit(conf)}
                        >
                          <i className="fa-solid fa-pen-to-square" />
                        </button>
                        <button
                          className="um-act-btn um-act-del"
                          title="Delete"
                          onClick={() => setDelConfirm(conf.conference_center_uuid || conf.id)}
                        >
                          <i className="fa-solid fa-trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Conference Modal ─────────────────────────────── */}
      {showModal && (
        <div className="um-overlay" onClick={() => setShowModal(false)}>
          <div className="um-modal um-modal-lg" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span>
                <i className="fa-solid fa-users-between-lines" style={{ marginRight: 8, color: 'var(--accent)' }} />
                {editId ? 'Edit Conference' : 'New Conference'}
              </span>
              <button className="um-modal-close" onClick={() => setShowModal(false)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            {/* Tabs */}
            <div className="um-trunk-tabs">
              <button
                className={`um-trunk-tab ${tab === 'general' ? 'um-trunk-tab-active' : ''}`}
                onClick={() => setTab('general')}
              >
                <i className="fa-solid fa-gear" style={{ marginRight: 6 }} />
                General
              </button>
              <button
                className={`um-trunk-tab ${tab === 'rooms' ? 'um-trunk-tab-active' : ''}`}
                onClick={() => setTab('rooms')}
              >
                <i className="fa-solid fa-door-open" style={{ marginRight: 6 }} />
                Rooms ({form.rooms.length})
              </button>
            </div>

            <div className="um-modal-body">
              {msg && (
                <div className={`um-sync-msg ${msgOk ? 'um-sync-ok' : 'um-sync-err'}`}>
                  <i className={`fa-solid ${msgOk ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} />
                  {msg}
                </div>
              )}

              {/* ── General Tab ──────────────────────────── */}
              {tab === 'general' && (
                <>
                  <div className="um-grid-2">
                    <div className="um-field">
                      <label>Conference Name <span className="um-req">*</span></label>
                      <input
                        type="text"
                        placeholder="e.g. Daily Standup"
                        value={form.conference_center_name}
                        onChange={e => setForm(f => ({ ...f, conference_center_name: e.target.value }))}
                      />
                    </div>
                    <div className="um-field">
                      <label>Extension <span className="um-req">*</span></label>
                      <input
                        type="text"
                        placeholder="e.g. 3000"
                        value={form.extension}
                        onChange={e => setForm(f => ({ ...f, extension: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="um-grid-2">
                    <div className="um-field">
                      <label>PIN Length</label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={form.pin_length}
                        onChange={e => setForm(f => ({ ...f, pin_length: e.target.value }))}
                      />
                    </div>
                    <div className="um-field">
                      <label>Greeting <span className="um-hint">(optional)</span></label>
                      {form.greeting ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <i className="fa-solid fa-file-audio" style={{ color: 'var(--accent)', fontSize: 16 }} />
                          <span style={{ flex: 1, fontSize: 13, color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{form.greeting.split('/').pop()}</span>
                          <button type="button" className="um-act-btn" title="Remove greeting" onClick={() => setForm(f => ({ ...f, greeting: '' }))} style={{ padding: '4px 8px' }}>
                            <i className="fa-solid fa-xmark" />
                          </button>
                        </div>
                      ) : (
                        <div
                          style={{ border: '2px dashed var(--border)', borderRadius: 8, padding: '16px 12px', textAlign: 'center', cursor: 'pointer', transition: 'border-color 0.2s' }}
                          onDragOver={e => { e.preventDefault(); e.currentTarget.style.borderColor = 'var(--accent)' }}
                          onDragLeave={e => { e.currentTarget.style.borderColor = 'var(--border)' }}
                          onDrop={e => {
                            e.preventDefault()
                            e.currentTarget.style.borderColor = 'var(--border)'
                            const file = e.dataTransfer.files[0]
                            if (file) uploadGreeting(file)
                          }}
                          onClick={() => greetingInputRef.current?.click()}
                        >
                          <i className="fa-solid fa-cloud-arrow-up" style={{ fontSize: 22, color: 'var(--text-3)', marginBottom: 6, display: 'block' }} />
                          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>
                            {uploadingGreeting ? 'Uploading...' : 'Drop audio file or click to browse'}
                          </span>
                          <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>WAV, MP3, OGG (max 10MB)</div>
                        </div>
                      )}
                      <input ref={greetingInputRef} type="file" accept="audio/*" style={{ display: 'none' }} onChange={e => {
                        const file = e.target.files[0]
                        if (file) uploadGreeting(file)
                        e.target.value = ''
                      }} />
                    </div>
                  </div>
                  <div className="um-field">
                    <label>Description <span className="um-hint">(optional)</span></label>
                    <input
                      type="text"
                      placeholder="Brief description"
                      value={form.description}
                      onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    />
                  </div>
                  <div className="um-toggles">
                    <ToggleRow
                      icon="fa-toggle-on"
                      label="Enabled"
                      value={form.enabled}
                      onChange={v => setForm(f => ({ ...f, enabled: v }))}
                    />
                  </div>
                </>
              )}

              {/* ── Rooms Tab ────────────────────────────── */}
              {tab === 'rooms' && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-2)' }}>
                      <i className="fa-solid fa-door-open" style={{ marginRight: 6, color: 'var(--accent)' }} />
                      Conference Rooms
                    </span>
                    <button className="um-btn-add" style={{ padding: '6px 14px', fontSize: 12 }} onClick={addRoom}>
                      <i className="fa-solid fa-plus" /> Add Room
                    </button>
                  </div>

                  {form.rooms.length === 0 ? (
                    <div className="um-empty" style={{ padding: '32px 16px', border: '1px solid var(--border)', borderRadius: 10 }}>
                      <i className="fa-solid fa-door-open" />
                      <b>No rooms configured</b>
                      <span>Add rooms for participants to join</span>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      {form.rooms.map((room, idx) => (
                        <div
                          key={idx}
                          style={{
                            border: '1px solid var(--border)',
                            borderRadius: 10,
                            background: 'var(--bg-card2)',
                            overflow: 'hidden',
                          }}
                        >
                          {/* Room header */}
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 14px',
                            borderBottom: '1px solid var(--border)',
                            background: 'rgba(99,102,241,0.06)',
                          }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: 0.3 }}>
                              <i className="fa-solid fa-hashtag" style={{ marginRight: 5, color: 'var(--accent)', fontSize: 11 }} />
                              Room {idx + 1}{room.room_name ? `: ${room.room_name}` : ''}
                            </span>
                            <button
                              className="um-act-btn um-act-del"
                              title="Remove room"
                              onClick={() => removeRoom(idx)}
                              style={{ width: 26, height: 26 }}
                            >
                              <i className="fa-solid fa-trash" style={{ fontSize: 11 }} />
                            </button>
                          </div>

                          {/* Room fields */}
                          <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <div className="um-grid-2">
                              <div className="um-field">
                                <label>Room Name <span className="um-req">*</span></label>
                                <input
                                  type="text"
                                  placeholder="e.g. Main Room"
                                  value={room.room_name}
                                  onChange={e => updateRoom(idx, 'room_name', e.target.value)}
                                />
                              </div>
                              <div className="um-field">
                                <label>Profile</label>
                                <select
                                  value={room.profile}
                                  onChange={e => updateRoom(idx, 'profile', e.target.value)}
                                >
                                  {PROFILES.map(p => (
                                    <option key={p.value} value={p.value}>{p.label}</option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            <div className="um-grid-2">
                              <div className="um-field">
                                <label>Moderator PIN</label>
                                <input
                                  type="text"
                                  placeholder="e.g. 123456"
                                  value={room.moderator_pin}
                                  onChange={e => updateRoom(idx, 'moderator_pin', e.target.value)}
                                />
                              </div>
                              <div className="um-field">
                                <label>Participant PIN</label>
                                <input
                                  type="text"
                                  placeholder="e.g. 654321"
                                  value={room.participant_pin}
                                  onChange={e => updateRoom(idx, 'participant_pin', e.target.value)}
                                />
                              </div>
                            </div>
                            <div className="um-grid-2">
                              <div className="um-field">
                                <label>Max Members <span className="um-hint">(0 = unlimited)</span></label>
                                <input
                                  type="number"
                                  min={0}
                                  value={room.max_members}
                                  onChange={e => updateRoom(idx, 'max_members', e.target.value)}
                                />
                              </div>
                              <div />
                            </div>

                            {/* Room toggles */}
                            <div className="um-toggles">
                              <ToggleRow
                                icon="fa-circle-dot"
                                label="Record"
                                value={room.record}
                                onChange={v => updateRoom(idx, 'record', v)}
                              />
                              <ToggleRow
                                icon="fa-user-shield"
                                label="Wait for Moderator"
                                value={room.wait_for_moderator}
                                onChange={v => updateRoom(idx, 'wait_for_moderator', v)}
                              />
                              <ToggleRow
                                icon="fa-gavel"
                                label="Moderator End Conference"
                                value={room.moderator_end_conference}
                                onChange={v => updateRoom(idx, 'moderator_end_conference', v)}
                              />
                              <ToggleRow
                                icon="fa-id-card"
                                label="Announce Name"
                                value={room.announce_name}
                                onChange={v => updateRoom(idx, 'announce_name', v)}
                              />
                              <ToggleRow
                                icon="fa-hashtag"
                                label="Announce Count"
                                value={room.announce_count}
                                onChange={v => updateRoom(idx, 'announce_count', v)}
                              />
                              <ToggleRow
                                icon="fa-microphone-slash"
                                label="Mute on Join"
                                value={room.mute_on_join}
                                onChange={v => updateRoom(idx, 'mute_on_join', v)}
                              />
                              <ToggleRow
                                icon="fa-toggle-on"
                                label="Enabled"
                                value={room.enabled}
                                onChange={v => updateRoom(idx, 'enabled', v)}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="um-btn-save" disabled={saving} onClick={handleSave}>
                {saving ? <i className="fa-solid fa-spinner fa-spin" /> : <i className="fa-solid fa-check" />}
                {editId ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirmation Modal ────────────────────── */}
      {delConfirm && (
        <div className="um-overlay" onClick={() => setDelConfirm(null)}>
          <div className="um-modal um-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span>Delete Conference</span>
              <button className="um-modal-close" onClick={() => setDelConfirm(null)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="um-modal-body">
              {(() => {
                const c = conferences.find(x => (x.conference_center_uuid || x.id) === delConfirm)
                return (
                  <>
                    <p>
                      Delete <b>{c?.conference_center_name}</b> (ext{' '}
                      <span style={{ color: 'var(--text-3)', fontSize: 12 }}>{c?.extension}</span>
                      )? This will remove all associated rooms. This cannot be undone.
                    </p>
                    {getActiveInfo(delConfirm) && (
                      <div className="um-sync-msg um-sync-err" style={{ marginTop: 12 }}>
                        <i className="fa-solid fa-triangle-exclamation" />
                        This conference currently has active participants. Deleting it will disconnect them.
                      </div>
                    )}
                  </>
                )
              })()}
            </div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setDelConfirm(null)}>Cancel</button>
              <button className="um-btn-danger" onClick={() => handleDelete(delConfirm)}>
                <i className="fa-solid fa-trash" /> Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
