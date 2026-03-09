import { useState, useEffect } from 'react'
import { useAuth } from '../auth/AuthContext'
import VoicemailInbox from './VoicemailInbox'
import './UserProfile.css'

const API_URL  = '/pbx/app/workspace/user_api.php'
const API_TOKEN = 'ws-fusion-2026-token'

const TABS = [
  { key: 'identity',   icon: 'fa-user',           label: 'Identity'    },
  { key: 'telephony',  icon: 'fa-phone',          label: 'Telephony'   },
  { key: 'forwarding', icon: 'fa-share',          label: 'Forwarding'  },
  { key: 'voicemail',  icon: 'fa-voicemail',      label: 'Voicemail'   },
  { key: 'dids',       icon: 'fa-hashtag',        label: 'DIDs'        },
  { key: 'security',   icon: 'fa-shield-halved',  label: 'Security'    },
]

const STATUS_OPTIONS = [
  { key: 'available', label: 'Available',       icon: 'fa-circle',    css: 'up-status-available', color: '#10b981' },
  { key: 'busy',      label: 'Busy',            icon: 'fa-circle',    css: 'up-status-busy',      color: '#fb923c' },
  { key: 'break',     label: 'Break',           icon: 'fa-mug-hot',   css: 'up-status-break',     color: '#f59e0b' },
  { key: 'dnd',       label: 'Do Not Disturb',  icon: 'fa-ban',       css: 'up-status-dnd',       color: '#a855f7' },
]

function avatarColor(name) {
  let h = 0
  for (let i = 0; i < (name || '').length; i++) h = name.charCodeAt(i) + ((h << 5) - h)
  const colors = ['#4f46e5','#7c3aed','#db2777','#ea580c','#0891b2','#059669','#d97706','#6366f1']
  return colors[Math.abs(h) % colors.length]
}

function initials(name) {
  return (name || 'U').split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2)
}

export default function UserProfile({ onClose }) {
  const { user, updateUser } = useAuth()
  const [tab, setTab]         = useState('identity')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving]   = useState(false)
  const [msg, setMsg]         = useState('')
  const [msgOk, setMsgOk]     = useState(true)
  const [profile, setProfile] = useState(null)
  const [showVmInbox, setShowVmInbox] = useState(false)

  // Editable state
  const [status, setStatus]   = useState('available')
  const [mobile, setMobile]   = useState('')
  const [ext, setExt]         = useState({})
  const [vm, setVm]           = useState({})
  const [newPwd, setNewPwd]   = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [showNewPwd, setShowNewPwd] = useState(false)
  const [newSipPwd, setNewSipPwd]   = useState('')
  const [showSipPwd, setShowSipPwd] = useState(false)
  const [primaryQueue, setPrimaryQueue] = useState('')
  const [myQueues, setMyQueues] = useState([])

  useEffect(() => {
    if (!user?.email) return
    async function load() {
      try {
        const res = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: API_TOKEN, action: 'profile_get', email: user.email }),
        })
        const data = await res.json()
        if (data.ok) {
          const p = data.profile || {}
          const vmData = data.voicemail || {}
          const extData = data.ext || {}
          // Attach voicemail + ext to profile for tab render checks
          p.voicemail = vmData
          p.ext = extData
          setProfile(p)
          setStatus(p.user_status || 'available')
          setMobile(p.mobile || '')
          setExt(extData)
          setVm({
            enabled: vmData.voicemail_enabled,
            pin: vmData.voicemail_password,
            mail_to: vmData.voicemail_mail_to,
            attach_file: vmData.voicemail_attach_file === 'true' || vmData.voicemail_attach_file === true,
            local_after_email: vmData.voicemail_local_after_email,
          })
          setPrimaryQueue(p.primary_queue_uuid || '')
          setMyQueues(data.my_queues || [])
        }
      } catch { /* silent */ }
      setLoading(false)
    }
    load()
  }, [user?.email])

  function updateExt(key, val) { setExt(prev => ({ ...prev, [key]: val })) }
  function updateVm(key, val)  { setVm(prev => ({ ...prev, [key]: val })) }

  async function handleSave() {
    if (newPwd && newPwd !== confirmPwd) {
      setMsgOk(false); setMsg('Passwords do not match'); return
    }
    setSaving(true); setMsg('')
    try {
      const body = {
        token: API_TOKEN, action: 'profile_save', email: user.email,
        user_status: status, mobile,
        ext, voicemail: {
          voicemail_enabled: vm.enabled,
          voicemail_password: vm.pin,
          voicemail_mail_to: vm.mail_to,
          voicemail_attach_file: vm.attach_file,
          voicemail_local_after_email: vm.local_after_email,
        },
        primary_queue_uuid: primaryQueue || null,
      }
      if (newPwd) body.new_password = newPwd
      if (newSipPwd) body.new_sip_password = newSipPwd

      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (data.ok) {
        setMsgOk(true); setMsg('Profile saved successfully.')
        setNewPwd(''); setConfirmPwd(''); setNewSipPwd('')
        updateUser({ name: profile.name, role: profile.role })
        window.dispatchEvent(new Event('profile-updated'))
      } else {
        setMsgOk(false); setMsg(data.message || 'Save failed')
      }
    } catch (e) {
      setMsgOk(false); setMsg('Error: ' + e.message)
    }
    setSaving(false)
  }

  function Toggle({ value, onChange }) {
    return (
      <div className={`up-toggle ${value ? 'up-toggle-on' : ''}`} onClick={() => onChange(!value)}>
        <span className="up-toggle-thumb" />
      </div>
    )
  }

  function ToggleRow({ icon, label, value, onChange }) {
    return (
      <div className="up-toggle-row" onClick={() => onChange(!value)}>
        <span className="up-toggle-label">
          <i className={`fa-solid ${icon}`} />
          {label}
        </span>
        <Toggle value={value} onChange={onChange} />
      </div>
    )
  }

  // ── Tab content renderers ──

  function renderIdentity() {
    return (
      <>
        <div className="up-identity-card">
          <div className="up-identity-avatar" style={{ background: avatarColor(profile.name) }}>
            {user?.avatar
              ? <img src={user.avatar} style={{ width: 56, height: 56, borderRadius: 14 }} alt="" />
              : initials(profile.name)}
          </div>
          <div className="up-identity-info">
            <div className="up-identity-name">{profile.name}</div>
            <div className="up-identity-email">{profile.email}</div>
            <div className="up-identity-badges">
              <span className="up-badge up-badge-role">
                <i className="fa-solid fa-shield-halved" /> {profile.role}
              </span>
              {profile.sip_extension && (
                <span className="up-badge up-badge-ext">
                  <i className="fa-solid fa-phone" /> Ext {profile.sip_extension}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="up-section-title"><i className="fa-solid fa-signal" /> Status</div>
        <div className="up-status-row">
          {STATUS_OPTIONS.map(s => (
            <button
              key={s.key}
              className={`up-status-btn ${s.css} ${status === s.key ? 'up-status-active' : ''}`}
              onClick={() => { setStatus(s.key); updateExt('dnd', s.key !== 'available') }}
            >
              <i className={`fa-solid ${s.icon}`} style={{ color: status === s.key ? s.color : undefined }} />
              {s.label}
            </button>
          ))}
        </div>

        <div className="up-section-title"><i className="fa-solid fa-address-card" /> Contact</div>
        <div className="up-grid-2">
          <div className="up-field">
            <label>Email</label>
            <input type="text" value={profile.email} readOnly />
          </div>
          <div className="up-field">
            <label>Mobile <span className="up-hint">E.164 format</span></label>
            <input
              type="text"
              value={mobile}
              onChange={e => setMobile(e.target.value)}
              placeholder="+15551234567"
            />
          </div>
        </div>
      </>
    )
  }

  function renderTelephony() {
    if (!profile.sip_extension) {
      return <div className="up-empty"><i className="fa-solid fa-phone-slash" />No extension assigned</div>
    }
    return (
      <>
        <div className="up-section-title"><i className="fa-solid fa-id-badge" /> Caller ID</div>
        <div className="up-grid-2">
          <div className="up-field">
            <label>Internal Caller ID Name</label>
            <input type="text" value={ext.caller_id_name || ''} onChange={e => updateExt('caller_id_name', e.target.value)} />
          </div>
          <div className="up-field">
            <label>Internal Caller ID Number</label>
            <input type="text" value={ext.caller_id_number || ''} onChange={e => updateExt('caller_id_number', e.target.value)} />
          </div>
        </div>
        <div className="up-grid-2">
          <div className="up-field">
            <label>Outbound Caller ID Name</label>
            <input type="text" value={ext.outbound_caller_id_name || ''} onChange={e => updateExt('outbound_caller_id_name', e.target.value)} />
          </div>
          <div className="up-field">
            <label>Outbound Caller ID Number</label>
            <input type="text" value={ext.outbound_caller_id_number || ''} onChange={e => updateExt('outbound_caller_id_number', e.target.value)} />
          </div>
        </div>
        <div className="up-grid-2">
          <div className="up-field">
            <label>Emergency Caller ID Name</label>
            <input type="text" value={ext.emergency_caller_id_name || ''} onChange={e => updateExt('emergency_caller_id_name', e.target.value)} />
          </div>
          <div className="up-field">
            <label>Emergency Caller ID Number</label>
            <input type="text" value={ext.emergency_caller_id_number || ''} onChange={e => updateExt('emergency_caller_id_number', e.target.value)} />
          </div>
        </div>

        <div className="up-section-title"><i className="fa-solid fa-sliders" /> Call Settings</div>
        <div className="up-grid-2">
          <div className="up-field">
            <label>Extension</label>
            <input type="text" value={profile.sip_extension} readOnly />
          </div>
          <div className="up-field">
            <label>Call Timeout (seconds)</label>
            <input type="number" value={ext.call_timeout || 30} onChange={e => updateExt('call_timeout', parseInt(e.target.value) || 30)} min={5} max={300} />
          </div>
        </div>

        {myQueues.length > 0 && (
          <>
            <div className="up-section-title"><i className="fa-solid fa-layer-group" /> Primary Queue</div>
            <div className="up-grid-2">
              <div className="up-field">
                <label>Fallback Queue <span className="up-hint">Used when your extension is unavailable during a transfer</span></label>
                <select value={primaryQueue} onChange={e => setPrimaryQueue(e.target.value)}>
                  <option value="">Auto (lowest tier level)</option>
                  {myQueues.map(q => (
                    <option key={q.call_center_queue_uuid} value={q.call_center_queue_uuid}>
                      {(q.queue_name || '').replace(/@.*$/, '')} (Ext {q.queue_extension})
                    </option>
                  ))}
                </select>
              </div>
              <div className="up-field">
                <label>&nbsp;</label>
                <span className="up-hint"><i className="fa-solid fa-circle-info" /> When a call is transferred to you and you are unavailable, the caller will be routed to this queue instead of voicemail.</span>
              </div>
            </div>
          </>
        )}

      </>
    )
  }

  function renderForwarding() {
    if (!profile.sip_extension) {
      return <div className="up-empty"><i className="fa-solid fa-share" />No extension assigned</div>
    }
    const rows = [
      { key: 'all',            label: 'Forward All Calls',      icon: 'fa-forward',        enKey: 'fwd_all_enabled',            destKey: 'fwd_all_dest'            },
      { key: 'busy',           label: 'Forward When Busy',      icon: 'fa-phone-missed',   enKey: 'fwd_busy_enabled',           destKey: 'fwd_busy_dest'           },
      { key: 'no_answer',      label: 'Forward No Answer',      icon: 'fa-clock',          enKey: 'fwd_no_answer_enabled',      destKey: 'fwd_no_answer_dest'      },
      { key: 'not_registered', label: 'Forward Not Registered', icon: 'fa-plug-circle-xmark', enKey: 'fwd_not_registered_enabled', destKey: 'fwd_not_registered_dest' },
    ]
    return (
      <>
        <div className="up-section-title"><i className="fa-solid fa-share" /> Call Forwarding Rules</div>
        {rows.map(r => (
          <div className="up-fwd-row" key={r.key}>
            <div className="up-fwd-label"><i className={`fa-solid ${r.icon}`} /> {r.label}</div>
            <Toggle value={!!ext[r.enKey]} onChange={v => updateExt(r.enKey, v)} />
            <input
              className="up-fwd-input"
              type="text"
              value={ext[r.destKey] || ''}
              onChange={e => updateExt(r.destKey, e.target.value)}
              placeholder="Destination (ext or number)"
              disabled={!ext[r.enKey]}
            />
          </div>
        ))}
        <div style={{ marginTop: 8 }}>
          <span className="up-hint"><i className="fa-solid fa-circle-info" /> Use *99{profile.sip_extension} for voicemail, or an extension number for forwarding to another user.</span>
        </div>
      </>
    )
  }

  function renderVoicemail() {
    if (!profile.voicemail) {
      return <div className="up-empty"><i className="fa-solid fa-voicemail" />No voicemail configured for this extension</div>
    }
    return (
      <>
        <div className="up-section-title"><i className="fa-solid fa-voicemail" /> Voicemail Settings</div>
        <ToggleRow icon="fa-power-off" label="Voicemail Enabled" value={!!vm.enabled} onChange={v => updateVm('enabled', v)} />

        <div className="up-grid-2" style={{ marginTop: 12 }}>
          <div className="up-field">
            <label>Voicemail PIN</label>
            <input type="text" value={vm.pin || ''} onChange={e => updateVm('pin', e.target.value)} placeholder="Numeric PIN" />
          </div>
          <div className="up-field">
            <label>Email Notifications</label>
            <input type="email" value={vm.mail_to || ''} onChange={e => updateVm('mail_to', e.target.value)} placeholder="email@example.com" />
          </div>
        </div>

        <ToggleRow icon="fa-paperclip" label="Attach Audio File to Email" value={!!vm.attach_file} onChange={v => updateVm('attach_file', v)} />
        <ToggleRow icon="fa-box-archive" label="Keep Message After Email" value={!!vm.local_after_email} onChange={v => updateVm('local_after_email', v)} />
      </>
    )
  }

  function renderDids() {
    const dids = profile.dids || []
    if (!dids.length) {
      return <div className="up-empty"><i className="fa-solid fa-hashtag" />No DIDs routed to your extension</div>
    }
    return (
      <>
        <div className="up-section-title"><i className="fa-solid fa-hashtag" /> Assigned Phone Numbers</div>
        {dids.map((d, i) => (
          <div className="up-did-item" key={i}>
            <div className="up-did-number">
              <i className="fa-solid fa-phone-volume" />
              {d.number}
            </div>
            <div className="up-did-desc">{d.description || 'No description'}</div>
          </div>
        ))}
      </>
    )
  }

  function renderSecurity() {
    return (
      <>
        <div className="up-section-title"><i className="fa-solid fa-lock" /> Change Login Password</div>
        <div className="up-grid-2">
          <div className="up-field">
            <label>New Password</label>
            <div className="up-pwd-wrap">
              <input
                type={showNewPwd ? 'text' : 'password'}
                value={newPwd}
                onChange={e => setNewPwd(e.target.value)}
                placeholder="Leave blank to keep current"
              />
              <button className="up-pwd-toggle" type="button" onClick={() => setShowNewPwd(!showNewPwd)}>
                <i className={`fa-solid ${showNewPwd ? 'fa-eye-slash' : 'fa-eye'}`} />
              </button>
            </div>
          </div>
          <div className="up-field">
            <label>Confirm Password</label>
            <div className="up-pwd-wrap">
              <input
                type={showNewPwd ? 'text' : 'password'}
                value={confirmPwd}
                onChange={e => setConfirmPwd(e.target.value)}
                placeholder="Confirm new password"
              />
            </div>
          </div>
        </div>

        {profile.sip_extension && (
          <>
            <div className="up-section-title" style={{ marginTop: 16 }}><i className="fa-solid fa-phone-flip" /> Change SIP Password</div>
            <div className="up-grid-2">
              <div className="up-field">
                <label>New SIP Password</label>
                <div className="up-pwd-wrap">
                  <input
                    type={showSipPwd ? 'text' : 'password'}
                    value={newSipPwd}
                    onChange={e => setNewSipPwd(e.target.value)}
                    placeholder="Leave blank to keep current"
                  />
                  <button className="up-pwd-toggle" type="button" onClick={() => setShowSipPwd(!showSipPwd)}>
                    <i className={`fa-solid ${showSipPwd ? 'fa-eye-slash' : 'fa-eye'}`} />
                  </button>
                </div>
              </div>
              <div className="up-field">
                <label>&nbsp;</label>
                <span className="up-hint"><i className="fa-solid fa-triangle-exclamation" /> Changing SIP password requires re-registration of your softphone.</span>
              </div>
            </div>
          </>
        )}
      </>
    )
  }

  const tabContent = {
    identity: renderIdentity,
    telephony: renderTelephony,
    forwarding: renderForwarding,
    voicemail: renderVoicemail,
    dids: renderDids,
    security: renderSecurity,
  }

  return (
    <div className="up-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="up-modal">
        <div className="up-head">
          <h2><i className="fa-solid fa-user-gear" /> My Profile</h2>
          <button className="up-close" onClick={onClose}><i className="fa-solid fa-xmark" /></button>
        </div>

        <div className="up-tabs">
          {TABS.map(t => (
            <button
              key={t.key}
              className={`up-tab ${tab === t.key ? 'up-tab-active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              <i className={`fa-solid ${t.icon}`} /> {t.label}
            </button>
          ))}
        </div>

        <div className="up-body">
          {loading ? (
            <div className="up-loading"><i className="fa-solid fa-spinner" /> Loading profile...</div>
          ) : !profile ? (
            <div className="up-empty"><i className="fa-solid fa-circle-exclamation" /> Could not load profile</div>
          ) : (
            <>
              {msg && (
                <div className={`up-sync-msg ${msgOk ? 'up-sync-ok' : 'up-sync-err'}`}>
                  <i className={`fa-solid ${msgOk ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} /> {msg}
                </div>
              )}
              {tabContent[tab]?.()}
            </>
          )}
        </div>

        <div className="up-footer">
          {profile?.voicemail && profile?.sip_extension && (
            <button className="up-btn up-btn-vm" onClick={() => setShowVmInbox(true)}>
              <i className="fa-solid fa-voicemail" /> Voicemail Inbox
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button className="up-btn up-btn-ghost" onClick={onClose}>Close</button>
          <button className="up-btn up-btn-primary" onClick={handleSave} disabled={saving || loading || !profile}>
            <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk'}`} />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
      {showVmInbox && <VoicemailInbox extension={profile.sip_extension} onClose={() => setShowVmInbox(false)} />}
    </div>
  )
}
