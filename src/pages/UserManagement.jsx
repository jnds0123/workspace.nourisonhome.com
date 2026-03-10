import { useState, useEffect, useRef } from 'react'
import './UserManagement.css'

const SYNC_URL   = '/pbx/app/workspace/user_api.php'
const SYNC_TOKEN = 'ws-fusion-2026-token'

function formatDuration(ms) {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${sec}s`
  return `${sec}s`
}

function LoginDuration({ since }) {
  const [, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const elapsed = Date.now() - new Date(since).getTime()
  if (elapsed < 0) return <span className="um-dash">Offline</span>
  return (
    <span className="um-badge um-badge-active" title={`Logged in since ${new Date(since).toLocaleTimeString()}`}>
      <i className="fa-solid fa-clock" style={{ marginRight: 4, fontSize: 10 }} />
      {formatDuration(elapsed)}
    </span>
  )
}

const ROLES = [
  { value: 'superadmin', label: 'Super Admin', color: '#8b5cf6' },
  { value: 'admin',      label: 'Admin',       color: '#3b82f6' },
  { value: 'user',       label: 'User',        color: '#22c55e' },
  { value: 'agent',      label: 'Agent',       color: '#f97316' },
  { value: 'fax',        label: 'Fax',         color: '#14b8a6' },
  { value: 'public',     label: 'Public',      color: '#94a3b8' },
]

function roleInfo(role) {
  return ROLES.find(r => r.value === role) || { label: role, color: '#94a3b8' }
}

function genPassword() {
  const upper   = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  const lower   = 'abcdefghijklmnopqrstuvwxyz'
  const digits  = '0123456789'
  const special = '!@#$%^&*'
  const all     = upper + lower + digits + special
  const arr     = new Uint32Array(12)
  crypto.getRandomValues(arr)
  let pwd = ''
  pwd += upper[arr[0]   % upper.length]
  pwd += lower[arr[1]   % lower.length]
  pwd += digits[arr[2]  % digits.length]
  pwd += special[arr[3] % special.length]
  for (let i = 4; i < 12; i++) pwd += all[arr[i] % all.length]
  return pwd.split('').sort(() => Math.random() - 0.5).join('')
}

async function loadUsersFromAPI() {
  try {
    const res = await fetch(SYNC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: SYNC_TOKEN, action: 'ws_users_list' }),
    })
    const data = await res.json()
    if (data.ok) return data.users
    return []
  } catch { return [] }
}

const BLANK = {
  name: '', email: '', mobile: '', password: '',
  role: 'user', twofa: false, syncFusion: true, createVoicemail: true, createAgent: true, enabled: true,
  sipExtension: '', sipPassword: '',
}

export default function UserManagement({ view = 'all' }) {
  const [users, setUsers]             = useState([])
  const [showModal, setShowModal]     = useState(false)
  const [editId,   setEditId]         = useState(null)
  const [form,     setForm]           = useState(BLANK)
  const [showPwd,  setShowPwd]        = useState(false)
  const [showSipPwd, setShowSipPwd]  = useState(false)
  const [saving,   setSaving]         = useState(false)
  const [syncMsg,  setSyncMsg]        = useState('')
  const [syncOk,   setSyncOk]         = useState(true)
  const [delConfirm, setDelConfirm]   = useState(null)
  const [kickConfirm, setKickConfirm] = useState(null)
  const [kicking, setKicking]         = useState(false)
  const [mobileErr,  setMobileErr]    = useState('')

  // Import from FusionPBX
  const [importing,    setImporting]    = useState(false)
  const [importModal,  setImportModal]  = useState(false)
  const [importRows,   setImportRows]   = useState([])   // { user, status, tempPwd }
  const [importDone,   setImportDone]   = useState(false)

  // View FusionPBX users
  const [fusionModal,  setFusionModal]  = useState(false)
  const [fusionUsers,  setFusionUsers]  = useState([])
  const [fusionLoading, setFusionLoading] = useState(false)

  // Pull from FusionPBX (per-row) — opens read-only data modal
  const [pulling,       setPulling]       = useState({})
  const [pullStatus,    setPullStatus]    = useState({})
  const [fusionDataModal, setFusionDataModal] = useState(false)
  const [fusionData,    setFusionData]    = useState(null)  // { user, extension }

  // Device provisioning modal
  const [provisionModal,   setProvisionModal]   = useState(false)
  const [provisionLoading, setProvisionLoading] = useState(false)
  const [provisionSaving,  setProvisionSaving]  = useState(false)
  const [provisionMsg,     setProvisionMsg]     = useState('')
  const [provisionOk,      setProvisionOk]      = useState(true)
  const [vendors,          setVendors]          = useState([])
  const [provisionForm,    setProvisionForm]    = useState(null)

  // SIP registration status — polled every 2s
  const [regStatus, setRegStatus] = useState(new Set())

  // Admin password reset
  const [resetModal,   setResetModal]   = useState(false)
  const [resetTarget,  setResetTarget]  = useState(null)
  const [resetNewPwd,  setResetNewPwd]  = useState('')
  const [resetShowPwd, setResetShowPwd] = useState(false)

  // ── Call Handling (IVR, Ring Groups, Queues, DIDs) ────────────────────────
  const [chTab, setChTab] = useState('ivr')  // 'ivr' | 'ring_group' | 'queue' | 'did'

  // IVR / Digital Receptionist
  const [ivrs, setIvrs]                     = useState([])
  const [ivrsLoading, setIvrsLoading]       = useState(false)
  const [ivrModal, setIvrModal]             = useState(false)
  const [ivrEditId, setIvrEditId]           = useState(null)
  const [ivrSaving, setIvrSaving]           = useState(false)
  const [ivrMsg, setIvrMsg]                 = useState('')
  const [ivrMsgOk, setIvrMsgOk]            = useState(true)
  const [ivrDel, setIvrDel]                 = useState(null)
  const [ivrTab, setIvrTab]                 = useState('general')
  const [ivrRecordings, setIvrRecordings]   = useState([])
  const [ivrRecsLoading, setIvrRecsLoading] = useState(false)
  const [ivrUpLoading, setIvrUpLoading]     = useState(false)
  const [ivrTtsText, setIvrTtsText]         = useState('')
  const [ivrTtsName, setIvrTtsName]         = useState('')
  const [ivrTtsLoading, setIvrTtsLoading]   = useState(false)
  const [ivrRecMsg, setIvrRecMsg]           = useState('')
  const [ivrRecMsgOk, setIvrRecMsgOk]       = useState(true)
  const [ivrPlaying, setIvrPlaying]         = useState(null)  // filename currently playing
  const ivrAudioRef = useRef(null)
  const REC_API = '/pbx/app/workspace/recordings_api.php'
  const IVR_BLANK = {
    ivr_menu_name: '', ivr_menu_extension: '',
    ivr_menu_greet_long: '', ivr_menu_greet_short: '',
    ivr_menu_invalid_sound: '', ivr_menu_exit_sound: '',
    ivr_menu_timeout: 3000, ivr_menu_inter_digit_timeout: 2000,
    ivr_menu_max_failures: 1, ivr_menu_max_timeouts: 1,
    ivr_menu_digit_len: 5, ivr_menu_direct_dial: false,
    ivr_menu_ringback: 'local_stream://default',
    ivr_menu_cid_prefix: '', ivr_menu_pin_number: '',
    ivr_menu_exit_app: '', ivr_menu_exit_data: '',
    ivr_menu_language: 'en', ivr_menu_dialect: 'us', ivr_menu_voice: 'callie',
    ivr_menu_tts_engine: 'flite', ivr_menu_tts_voice: 'rms',
    ivr_menu_confirm_attempts: 1, ivr_menu_confirm_macro: '', ivr_menu_confirm_key: '',
    ivr_menu_context: 'fusion.jedapps.com',
    ivr_menu_enabled: true, ivr_menu_description: '',
    options: [],
  }
  const [ivrForm, setIvrForm] = useState(IVR_BLANK)

  // Ring Groups
  const [ringGroups, setRingGroups]         = useState([])
  const [rgLoading, setRgLoading]           = useState(false)
  const [rgModal, setRgModal]               = useState(false)
  const [rgEditId, setRgEditId]             = useState(null)
  const [rgSaving, setRgSaving]             = useState(false)
  const [rgMsg, setRgMsg]                   = useState('')
  const [rgMsgOk, setRgMsgOk]              = useState(true)
  const [rgDel, setRgDel]                   = useState(null)
  const RG_BLANK = {
    ring_group_name: '', ring_group_extension: '',
    ring_group_strategy: 'simultaneous', ring_group_call_timeout: 30,
    ring_group_greeting: '', ring_group_ringback: '',
    ring_group_timeout_app: '', ring_group_timeout_data: '',
    ring_group_caller_id_name: '', ring_group_caller_id_number: '',
    ring_group_cid_name_prefix: '', ring_group_cid_number_prefix: '',
    ring_group_distinctive_ring: '', ring_group_exit_key: '',
    ring_group_forward_enabled: false, ring_group_forward_destination: '',
    ring_group_call_forward_enabled: false, ring_group_follow_me_enabled: false,
    ring_group_call_screen_enabled: false,
    ring_group_missed_call_app: '', ring_group_missed_call_data: '',
    ring_group_context: 'fusion.jedapps.com',
    ring_group_enabled: true, ring_group_description: '',
    destinations: [],
  }
  const [rgForm, setRgForm] = useState(RG_BLANK)

  // Queues
  const [queues, setQueues]                 = useState([])
  const [queuesLoading, setQueuesLoading]   = useState(false)
  const [queueModal, setQueueModal]         = useState(false)
  const [queueEditId, setQueueEditId]       = useState(null)
  const [queueSaving, setQueueSaving]       = useState(false)
  const [queueMsg, setQueueMsg]             = useState('')
  const [queueMsgOk, setQueueMsgOk]        = useState(true)
  const [queueDel, setQueueDel]             = useState(null)
  const Q_BLANK = {
    queue_name: '', queue_extension: '',
    queue_strategy: 'ring-all', queue_greeting: '',
    queue_moh_sound: 'local_stream://default',
    queue_record_template: '', queue_language: 'en', queue_dialect: 'us', queue_voice: 'callie',
    queue_limit: '5', queue_max_wait_time: 0,
    queue_max_wait_time_with_no_agent: 90,
    queue_max_wait_time_with_no_agent_time_reached: 30,
    queue_tier_rules_apply: false, queue_tier_rule_wait_second: 300,
    queue_tier_rule_no_agent_no_wait: false, queue_tier_rule_wait_multiply_level: false,
    queue_timeout_action: '', queue_discard_abandoned_after: 900,
    queue_abandoned_resume_allowed: false,
    queue_cid_prefix: '', queue_outbound_caller_id_name: '', queue_outbound_caller_id_number: '',
    queue_announce_position: '', queue_announce_sound: '', queue_announce_frequency: 0,
    queue_cc_exit_keys: '', queue_email_address: '',
    queue_time_base_score: 'system', queue_time_base_score_sec: 0,
    queue_context: 'fusion.jedapps.com',
    queue_description: '',
    tiers: [],
  }
  const [queueForm, setQueueForm] = useState(Q_BLANK)

  // Shared helper data for call handling
  const [chExtensions, setChExtensions]     = useState([])
  const [chRecordings, setChRecordings]     = useState([])
  const [chAgents, setChAgents]             = useState([])
  const [confCenters, setConfCenters]       = useState([])
  const [rgSearch, setRgSearch]             = useState('')
  const [rgSearchOpen, setRgSearchOpen]     = useState(false)
  const [qSearch, setQSearch]               = useState('')
  const [qSearchOpen, setQSearchOpen]       = useState(false)

  // DIDs
  const [dids, setDids]                     = useState([])
  const [didsLoading, setDidsLoading]       = useState(false)
  const [didSaving, setDidSaving]           = useState(null)  // destination_uuid being saved
  const [didDel, setDidDel]                 = useState(null)

  // SIP Trunks
  const [trunks,         setTrunks]         = useState([])
  const [trunksLoading,  setTrunksLoading]  = useState(false)
  const [trunkModal,     setTrunkModal]     = useState(false)
  const [trunkEditId,    setTrunkEditId]    = useState(null)
  const [trunkSaving,    setTrunkSaving]    = useState(false)
  const [trunkMsg,       setTrunkMsg]       = useState('')
  const [trunkMsgOk,     setTrunkMsgOk]     = useState(true)
  const [trunkDel,       setTrunkDel]       = useState(null)
  const [trunkGwStatus,  setTrunkGwStatus]  = useState({})
  const [trunkShowPwd,   setTrunkShowPwd]   = useState(false)
  const [trunkTab,       setTrunkTab]       = useState('general')
  const [profiles,       setProfiles]       = useState(['external', 'internal'])
  // IP Whitelist (ACL)
  const [aclNodes,       setAclNodes]       = useState([])
  const [aclLoading,     setAclLoading]     = useState(false)
  const [aclForm,        setAclForm]        = useState({ cidr: '', description: '' })
  const [aclMsg,         setAclMsg]         = useState('')
  const [aclMsgOk,       setAclMsgOk]       = useState(true)
  const [aclDelConfirm,  setAclDelConfirm]  = useState(null)
  const TRUNK_BLANK = {
    // General — Account Details
    gateway: '', proxy: '', username: '', password: '',
    main_number: '', auth_username: '',
    port: '', register_transport: 'udp',
    // General — Settings
    register: true, expire_seconds: 800, retry_seconds: 30,
    context: 'public', profile: 'external', enabled: true, description: '',
    // DID Numbers
    did_numbers: '',
    // Options — Configuration
    channels: '', allow_inbound: true, allow_outbound: true,
    // Options — Caller ID Control
    outbound_caller_id: '', sip_cid_type: '', caller_id_in_from: false,
    from_user: '', from_domain: '',
    // Options — Advanced
    realm: '', register_proxy: '', outbound_proxy: '',
    extension: '', ping: '', codec_prefs: '',
    extension_in_contact: '', hostname: '',
    distinct_to: false, contact_params: '',
    ping_min: '', ping_max: '', contact_in_ping: false,
    supress_cng: false,
  }
  const [trunkForm, setTrunkForm] = useState(TRUNK_BLANK)

  useEffect(() => {
    loadUsersFromAPI().then(setUsers)
  }, [])

  async function refreshUsers() {
    const list = await loadUsersFromAPI()
    setUsers(list)
    return list
  }

  useEffect(() => {
    async function fetchRegs() {
      try {
        const res  = await fetch(SYNC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: SYNC_TOKEN, action: 'sip_registrations' }),
        })
        const data = await res.json()
        if (data.ok) setRegStatus(new Set(data.registered.map(String)))
      } catch { /* silent */ }
    }
    fetchRegs()
    const timer = setInterval(fetchRegs, 2000)
    return () => clearInterval(timer)
  }, [])

  // Refresh user list when profile is saved (status change, etc.)
  useEffect(() => {
    function onProfileUpdate() { loadUsersFromAPI().then(setUsers) }
    window.addEventListener('profile-updated', onProfileUpdate)
    return () => window.removeEventListener('profile-updated', onProfileUpdate)
  }, [])

  async function openAdd() {
    setEditId(null); setForm(BLANK); setShowPwd(false); setShowSipPwd(false); setSyncMsg(''); setMobileErr('')
    setShowModal(true)
    // Pre-fetch next available extension
    try {
      const res  = await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'sip_next_ext' }),
      })
      const data = await res.json()
      if (data.ok) setForm(prev => ({ ...prev, sipExtension: data.extension }))
    } catch { /* non-critical — admin can fill manually */ }
  }

  function openEdit(u) {
    setEditId(u.id)
    setForm({
      name: u.name, email: u.email, originalEmail: u.email, mobile: u.mobile || '',
      password: '', role: u.role,
      twofa: !!u.twofa, syncFusion: !!u.sync_fusion, createVoicemail: !!u.has_voicemail, createAgent: !!u.is_agent, enabled: u.enabled !== false,
      sipExtension: u.sip_extension || '', sipPassword: '',
    })
    setShowPwd(false); setShowSipPwd(false); setSyncMsg(''); setMobileErr('')
    setShowModal(true)
  }

  function closeModal() { setShowModal(false); setSyncMsg('') }

  function f(key, val) {
    setForm(prev => {
      const next = { ...prev, [key]: val }
      // For new users, mirror the login password into sipPassword automatically
      if (key === 'password' && !editId) next.sipPassword = val
      return next
    })
  }

  function validateMobile(val) {
    if (!val) { setMobileErr(''); return true }
    const ok = /^\+[1-9]\d{6,14}$/.test(val)
    setMobileErr(ok ? '' : 'Must be E.164 format: +15551234567')
    return ok
  }

  async function handleSave() {
    if (!form.name.trim() || !form.email.trim()) return
    if (!editId && !form.password.trim()) return
    if (form.mobile && !validateMobile(form.mobile)) return

    setSaving(true); setSyncMsg('')
    const isNew = !editId

    // Step 1: Save to ws_users (PostgreSQL)
    try {
      const body = {
        token: SYNC_TOKEN, action: 'ws_users_save',
        name: form.name.trim(), email: form.email.trim(),
        mobile: form.mobile.trim() || '', role: form.role,
        twofa: form.twofa, sync_fusion: form.syncFusion, enabled: form.enabled,
        sip_extension: form.sipExtension.trim(),
      }
      if (editId) body.id = editId
      if (form.password) body.password = form.password
      if (editId && form.originalEmail) body.original_email = form.originalEmail

      const res  = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json()
      if (!data.ok) {
        setSyncOk(false); setSyncMsg(data.message || 'Save failed'); setSaving(false); return
      }
    } catch (e) {
      setSyncOk(false); setSyncMsg('Save error: ' + e.message); setSaving(false); return
    }

    // Step 2: FusionPBX user account sync
    if (form.syncFusion) {
      try {
        const res  = await fetch(SYNC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: SYNC_TOKEN,
            action: isNew ? 'create' : 'update',
            email: form.email, password: form.password || undefined,
            name: form.name,  role: form.role, mobile: form.mobile,
            ...(editId && form.originalEmail ? { original_email: form.originalEmail } : {}),
          }),
        })
        const data = await res.json()
        if (!data.ok) {
          setSyncOk(false)
          setSyncMsg('FusionPBX sync failed: ' + (data.message || 'unknown error'))
          setSaving(false)
          return
        }
      } catch (e) {
        setSyncOk(false); setSyncMsg('FusionPBX sync error: ' + e.message)
        setSaving(false)
        return
      }
    }

    // Step 3: SIP extension — create for new users, update mapping for edits
    if (form.sipExtension.trim() || isNew) {
      try {
        const sipAction = isNew ? 'sip_provision' : 'sip_assign'
        const sipBody   = isNew
          ? { token: SYNC_TOKEN, action: sipAction, email: form.email.trim(), name: form.name.trim(), extension: form.sipExtension.trim(), create_voicemail: form.createVoicemail, create_agent: form.createAgent }
          : { token: SYNC_TOKEN, action: sipAction, email: form.email.trim(), extension: form.sipExtension.trim(), sip_password: form.sipPassword.trim() || null, create_voicemail: form.createVoicemail, create_agent: form.createAgent }
        const sipRes  = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sipBody) })
        const sipData = await sipRes.json()
        if (!sipData.ok) {
          setSyncOk(false)
          setSyncMsg('SIP provisioning failed: ' + (sipData.message || 'unknown error'))
          setSaving(false)
          return
        }
      } catch (e) {
        setSyncOk(false); setSyncMsg('SIP provisioning error: ' + e.message)
        setSaving(false)
        return
      }
    }

    await refreshUsers()
    setSyncOk(true)
    setSyncMsg(isNew ? 'User and SIP extension created.' : 'Changes saved.')
    setSaving(false)
  }

  async function handleDelete(id) {
    const target = users.find(u => u.id === id)
    setDelConfirm(null)
    // Delete from ws_users (PostgreSQL)
    try {
      await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'ws_users_delete', id }),
      })
    } catch { /* silent */ }
    // Also delete from FusionPBX if this user was synced
    if (target?.sync_fusion || target?.syncFusion) {
      try {
        await fetch(SYNC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: SYNC_TOKEN, action: 'delete', email: target.email }),
        })
      } catch { /* silent */ }
    }
    await refreshUsers()
  }

  async function fetchFusionUsers() {
    setFusionLoading(true)
    try {
      const res  = await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'list' }),
      })
      const data = await res.json()
      if (data.ok) {
        const adhocMap = {}
        users.forEach(u => { adhocMap[u.email.toLowerCase()] = u })
        const enriched = data.users.map(fu => {
          const key   = fu.username.toLowerCase()
          const adhoc = adhocMap[key] || null
          const status = fu.username === 'admin'   ? 'protected'
                       : !adhoc                    ? 'orphan'
                       : adhoc.role !== fu.role    ? 'mismatch'
                       :                            'synced'
          return { ...fu, adhoc, status }
        })
        setFusionUsers(enriched)
      }
    } catch { /* show empty */ }
    setFusionLoading(false)
  }

  async function openFusionUsers() {
    setFusionUsers([]); setFusionModal(true)
    await fetchFusionUsers()
  }

  async function fusionFixSync(fu) {
    const u = fu.adhoc
    try {
      await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'update', email: u.email, password: u.password, name: u.name, role: u.role }),
      })
    } catch { /* ignore */ }
    await fetchFusionUsers()
  }

  async function fusionRemoveOrphan(fu) {
    try {
      await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'delete', email: fu.username }),
      })
    } catch { /* ignore */ }
    await fetchFusionUsers()
  }

  async function fusionSyncAll() {
    const mismatches = fusionUsers.filter(fu => fu.status === 'mismatch')
    await Promise.all(mismatches.map(fu => fusionFixSync(fu)))
  }

  async function pullFromFusion(u) {
    setPulling(prev => ({ ...prev, [u.id]: true }))
    setPullStatus(prev => ({ ...prev, [u.id]: null }))
    try {
      const res  = await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'fusion_get_user', email: u.email }),
      })
      const data = await res.json()
      if (data.ok) {
        setFusionData({ ...data, localUser: u })
        setFusionDataModal(true)
        setPullStatus(prev => ({ ...prev, [u.id]: 'ok' }))
      } else {
        setPullStatus(prev => ({ ...prev, [u.id]: 'err' }))
      }
    } catch {
      setPullStatus(prev => ({ ...prev, [u.id]: 'err' }))
    }
    setPulling(prev => ({ ...prev, [u.id]: false }))
    setTimeout(() => setPullStatus(prev => ({ ...prev, [u.id]: null })), 3000)
  }

  function openResetPwd(u) {
    setResetTarget(u)
    setResetNewPwd('')
    setResetShowPwd(false)
    setResetModal(true)
  }

  async function handleResetPwd() {
    if (!resetNewPwd.trim()) return
    try {
      await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: SYNC_TOKEN, action: 'ws_users_save', id: resetTarget.id,
          name: resetTarget.name, email: resetTarget.email, password: resetNewPwd.trim(),
          mobile: resetTarget.mobile || '', role: resetTarget.role || 'user',
          twofa: !!resetTarget.twofa, sync_fusion: !!resetTarget.sync_fusion,
          enabled: resetTarget.enabled !== false, sip_extension: resetTarget.sip_extension || '',
        }),
      })
      await refreshUsers()
    } catch { /* silent */ }
    setResetModal(false)
  }

  // ── Kick user (flush SIP + clear login) ─────────────────────────────────────
  async function handleKickUser(id) {
    setKicking(true)
    try {
      await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'kick_user', id }),
      })
      await refreshUsers()
    } catch { /* silent */ }
    setKicking(false)
    setKickConfirm(null)
  }

  // ── SIP Trunk functions ──────────────────────────────────────────────────────
  async function fetchTrunks() {
    setTrunksLoading(true)
    try {
      const res  = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'gateway_list' }) })
      const data = await res.json()
      if (data.ok) setTrunks(data.gateways || [])
    } catch { /* silent */ }
    setTrunksLoading(false)
  }

  async function fetchProfiles() {
    try {
      const res  = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'sip_profiles' }) })
      const data = await res.json()
      if (data.ok && data.profiles?.length) setProfiles(data.profiles.map(p => typeof p === 'object' ? p.name : p))
    } catch { /* use defaults */ }
  }

  function openTrunkAdd() {
    setTrunkEditId(null)
    setTrunkForm({ ...TRUNK_BLANK })
    setTrunkMsg('')
    setTrunkTab('general')
    setTrunkShowPwd(false)
    setTrunkModal(true)
    fetchProfiles()
  }

  function openTrunkEdit(gw) {
    setTrunkEditId(gw.gateway_uuid)
    const toBool = v => v === true || v === 'true'
    setTrunkForm({
      gateway:              gw.gateway || '',
      proxy:                gw.proxy || '',
      username:             gw.username || '',
      password:             gw.password || '',
      main_number:          gw.extension || '',
      auth_username:        gw.auth_username || '',
      port:                 gw.ping ? '' : '',  // port not in v_gateways, derived from proxy
      register_transport:   gw.register_transport || 'udp',
      register:             toBool(gw.register),
      expire_seconds:       gw.expire_seconds || 800,
      retry_seconds:        gw.retry_seconds || 30,
      context:              gw.context || 'public',
      profile:              gw.profile || 'external',
      enabled:              toBool(gw.enabled),
      description:          gw.description || '',
      did_numbers:          gw.did_numbers || gw.extension || '',
      channels:             gw.channels || '',
      allow_inbound:        true,
      allow_outbound:       true,
      outbound_caller_id:   gw.from_user || '',
      sip_cid_type:         gw.sip_cid_type || '',
      caller_id_in_from:    toBool(gw.caller_id_in_from),
      from_user:            gw.from_user || '',
      from_domain:          gw.from_domain || '',
      realm:                gw.realm || '',
      register_proxy:       gw.register_proxy || '',
      outbound_proxy:       gw.outbound_proxy || '',
      extension:            gw.extension || '',
      ping:                 gw.ping || '',
      codec_prefs:          gw.codec_prefs || '',
      extension_in_contact: gw.extension_in_contact || '',
      hostname:             gw.hostname || '',
      distinct_to:          toBool(gw.distinct_to),
      contact_params:       gw.contact_params || '',
      ping_min:             gw.ping_min || '',
      ping_max:             gw.ping_max || '',
      contact_in_ping:      toBool(gw.contact_in_ping),
      supress_cng:          toBool(gw.supress_cng),
    })
    setTrunkMsg('')
    setTrunkTab('general')
    setTrunkShowPwd(false)
    setTrunkModal(true)
    fetchProfiles()
  }

  function tf(key, val) { setTrunkForm(prev => ({ ...prev, [key]: val })) }

  async function handleTrunkSave() {
    if (!trunkForm.gateway.trim() || !trunkForm.proxy.trim()) {
      setTrunkMsgOk(false); setTrunkMsg('Name and Registrar/Server are required.'); setTrunkTab('general'); return
    }
    if (trunkForm.register && !trunkForm.username.trim()) {
      setTrunkMsgOk(false); setTrunkMsg('Authentication ID is required when registration is enabled.'); setTrunkTab('general'); return
    }
    setTrunkSaving(true); setTrunkMsg('')
    try {
      // Map 3CX-style form to FusionPBX gateway fields
      const payload = {
        token: SYNC_TOKEN, action: 'gateway_save',
        ...(trunkEditId ? { gateway_uuid: trunkEditId } : {}),
        gateway:              trunkForm.gateway,
        proxy:                trunkForm.proxy,
        username:             trunkForm.username,
        password:             trunkForm.password,
        auth_username:        trunkForm.auth_username || trunkForm.username,
        realm:                trunkForm.realm,
        from_user:            trunkForm.from_user,
        from_domain:          trunkForm.from_domain,
        register_proxy:       trunkForm.register_proxy,
        outbound_proxy:       trunkForm.outbound_proxy,
        expire_seconds:       trunkForm.expire_seconds,
        register:             trunkForm.register,
        register_transport:   trunkForm.register_transport,
        retry_seconds:        trunkForm.retry_seconds,
        context:              trunkForm.context,
        profile:              trunkForm.profile,
        enabled:              trunkForm.enabled,
        description:          trunkForm.description,
        channels:             trunkForm.channels,
        caller_id_in_from:    trunkForm.caller_id_in_from,
        sip_cid_type:         trunkForm.sip_cid_type,
        extension:            trunkForm.main_number || trunkForm.did_numbers?.split(/[\n,]/).map(s=>s.trim()).filter(Boolean)[0] || trunkForm.extension,
        did_numbers:          trunkForm.did_numbers,
        ping:                 trunkForm.ping,
        codec_prefs:          trunkForm.codec_prefs,
        extension_in_contact: trunkForm.extension_in_contact,
        hostname:             trunkForm.hostname,
        distinct_to:          trunkForm.distinct_to,
        contact_params:       trunkForm.contact_params,
        ping_min:             trunkForm.ping_min,
        ping_max:             trunkForm.ping_max,
        contact_in_ping:      trunkForm.contact_in_ping,
        supress_cng:          trunkForm.supress_cng,
      }
      const res  = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload) })
      const data = await res.json()
      setTrunkMsgOk(!!data.ok)
      setTrunkMsg(data.ok ? (trunkEditId ? 'SIP trunk updated successfully.' : 'SIP trunk created successfully.') : (data.message || 'Save failed.'))
      if (data.ok) { fetchTrunks(); setTimeout(fetchGwStatus, 3000) }
    } catch (e) {
      setTrunkMsgOk(false); setTrunkMsg('Error: ' + e.message)
    }
    setTrunkSaving(false)
  }

  async function handleTrunkDelete(uuid) {
    try {
      await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'gateway_delete', gateway_uuid: uuid }) })
    } catch { /* silent */ }
    setTrunkDel(null)
    fetchTrunks()
    setTimeout(fetchGwStatus, 3000)
  }

  // ── IP Whitelist (ACL) functions ────────────────────────────────────────────
  async function fetchAclNodes() {
    setAclLoading(true)
    try {
      const res = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'acl_list' }) })
      const data = await res.json()
      if (data.ok) setAclNodes(data.nodes || [])
    } catch { /* silent */ }
    setAclLoading(false)
  }

  async function handleAclAdd() {
    const cidr = aclForm.cidr.trim()
    if (!cidr) { setAclMsgOk(false); setAclMsg('IP address or CIDR is required.'); return }
    setAclMsg('')
    try {
      const res = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'acl_add', cidr, description: aclForm.description.trim() }) })
      const data = await res.json()
      setAclMsgOk(!!data.ok)
      setAclMsg(data.message || (data.ok ? 'Added.' : 'Failed.'))
      if (data.ok) { setAclForm({ cidr: '', description: '' }); fetchAclNodes() }
    } catch (e) {
      setAclMsgOk(false); setAclMsg('Error: ' + e.message)
    }
  }

  async function handleAclDelete(node_uuid) {
    try {
      const res = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'acl_delete', node_uuid }) })
      const data = await res.json()
      setAclMsgOk(!!data.ok)
      setAclMsg(data.message || '')
      fetchAclNodes()
    } catch (e) {
      setAclMsgOk(false); setAclMsg('Error: ' + e.message)
    }
    setAclDelConfirm(null)
  }

  async function fetchGwStatus() {
    try {
      const res  = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'gateway_status' }) })
      const data = await res.json()
      if (data.ok) setTrunkGwStatus(data.statuses || {})
    } catch { /* silent */ }
  }

  // Load trunks + status on mount, poll status every 10s
  useEffect(() => {
    fetchTrunks()
    fetchGwStatus()
    const timer = setInterval(fetchGwStatus, 10000)
    return () => clearInterval(timer)
  }, [])

  // ── Call Handling Functions ──────────────────────────────────────────────
  const chPost = async (action, extra = {}) => {
    const res = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: SYNC_TOKEN, action, ...extra }) })
    return res.json()
  }

  async function fetchChHelpers() {
    try {
      const [ext, rec, ag, conf] = await Promise.all([
        chPost('extensions_list'), chPost('recordings_list'), chPost('agents_list'), chPost('conference_list')
      ])
      if (ext.ok) setChExtensions(ext.extensions || [])
      if (rec.ok) setChRecordings(rec.recordings || [])
      if (ag.ok) setChAgents(ag.agents || [])
      if (conf.ok) setConfCenters(conf.centers || [])
    } catch { /* silent */ }
  }

  // Recordings
  async function fetchIvrRecordings() {
    setIvrRecsLoading(true)
    try {
      const r = await fetch(`${REC_API}?action=list&token=ws-fusion-2026-token`)
      const d = await r.json()
      if (d.ok) setIvrRecordings(d.recordings || [])
    } catch { /* silent */ }
    setIvrRecsLoading(false)
  }
  async function handleRecUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setIvrUpLoading(true); setIvrRecMsg('')
    const fd = new FormData()
    fd.append('action', 'upload')
    fd.append('token', 'ws-fusion-2026-token')
    fd.append('file', file)
    try {
      const r = await fetch(REC_API, { method: 'POST', body: fd })
      const d = await r.json()
      if (d.ok) { setIvrRecMsg('Uploaded: ' + d.filename); setIvrRecMsgOk(true); fetchIvrRecordings() }
      else { setIvrRecMsg(d.message || 'Upload failed'); setIvrRecMsgOk(false) }
    } catch (err) { setIvrRecMsg('Upload error'); setIvrRecMsgOk(false) }
    setIvrUpLoading(false)
    e.target.value = ''
  }
  async function handleRecDelete(filename) {
    if (!confirm('Delete recording "' + filename + '"?')) return
    try {
      const fd = new FormData()
      fd.append('action', 'delete')
      fd.append('token', 'ws-fusion-2026-token')
      fd.append('filename', filename)
      const r = await fetch(REC_API, { method: 'POST', body: fd })
      const d = await r.json()
      if (d.ok) { setIvrRecMsg('Deleted: ' + filename); setIvrRecMsgOk(true); fetchIvrRecordings() }
      else { setIvrRecMsg(d.message || 'Delete failed'); setIvrRecMsgOk(false) }
    } catch { setIvrRecMsg('Delete error'); setIvrRecMsgOk(false) }
  }
  async function handleTtsGenerate() {
    if (!ivrTtsText.trim()) return
    setIvrTtsLoading(true); setIvrRecMsg('')
    const fd = new FormData()
    fd.append('action', 'generate_tts')
    fd.append('token', 'ws-fusion-2026-token')
    fd.append('text', ivrTtsText)
    fd.append('filename', ivrTtsName || 'greeting_' + Date.now())
    try {
      const r = await fetch(REC_API, { method: 'POST', body: fd })
      const d = await r.json()
      if (d.ok) { setIvrRecMsg('Generated: ' + d.filename); setIvrRecMsgOk(true); fetchIvrRecordings(); setIvrTtsText(''); setIvrTtsName('') }
      else { setIvrRecMsg(d.message || 'Generation failed'); setIvrRecMsgOk(false) }
    } catch { setIvrRecMsg('TTS error'); setIvrRecMsgOk(false) }
    setIvrTtsLoading(false)
  }
  function applyRecording(path) {
    setIvrForm(prev => ({ ...prev, ivr_menu_greet_long: path, ivr_menu_greet_short: path }))
    setIvrRecMsg('Greeting applied. Switch to General tab to verify, then Save.')
    setIvrRecMsgOk(true)
  }
  function handleRecPlay(filename) {
    if (ivrPlaying === filename) {
      // Stop
      if (ivrAudioRef.current) { ivrAudioRef.current.pause(); ivrAudioRef.current.currentTime = 0 }
      setIvrPlaying(null)
      return
    }
    if (ivrAudioRef.current) { ivrAudioRef.current.pause(); ivrAudioRef.current.currentTime = 0 }
    const url = `${REC_API}?action=download&token=ws-fusion-2026-token&filename=${encodeURIComponent(filename)}`
    const audio = new Audio(url)
    ivrAudioRef.current = audio
    setIvrPlaying(filename)
    audio.play().catch(() => {})
    audio.onended = () => { setIvrPlaying(null); ivrAudioRef.current = null }
  }
  function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB'
    return (bytes / 1048576).toFixed(1) + ' MB'
  }

  // IVR
  async function fetchIvrs() {
    setIvrsLoading(true)
    try { const d = await chPost('ivr_list'); if (d.ok) setIvrs(d.ivr_menus || []) } catch {}
    setIvrsLoading(false)
  }
  function openIvrAdd() {
    setIvrEditId(null); setIvrForm(IVR_BLANK); setIvrTab('general'); setIvrMsg(''); setIvrModal(true)
    fetchChHelpers()
  }
  async function openIvrEdit(ivr) {
    setIvrEditId(ivr.ivr_menu_uuid); setIvrTab('general'); setIvrMsg('')
    fetchChHelpers()
    try {
      const d = await chPost('ivr_get', { ivr_menu_uuid: ivr.ivr_menu_uuid })
      if (d.ok) {
        const m = d.ivr_menu
        setIvrForm({
          ...IVR_BLANK,
          ...Object.fromEntries(Object.keys(IVR_BLANK).filter(k => k !== 'options').map(k => [k, m[k] ?? IVR_BLANK[k]])),
          ivr_menu_direct_dial: m.ivr_menu_direct_dial === 'true' || m.ivr_menu_direct_dial === true,
          ivr_menu_enabled: m.ivr_menu_enabled === 'true' || m.ivr_menu_enabled === true,
          options: (m.options || []).map(o => ({
            ivr_menu_option_uuid: o.ivr_menu_option_uuid,
            ivr_menu_option_digits: o.ivr_menu_option_digits || '',
            ivr_menu_option_action: o.ivr_menu_option_action || 'menu-exec-app',
            ivr_menu_option_param: o.ivr_menu_option_param || '',
            ivr_menu_option_order: o.ivr_menu_option_order || 0,
            ivr_menu_option_description: o.ivr_menu_option_description || '',
            ivr_menu_option_enabled: o.ivr_menu_option_enabled === 'true' || o.ivr_menu_option_enabled === true,
          })),
        })
      }
    } catch {}
    setIvrModal(true)
  }
  function ivrF(key, val) { setIvrForm(prev => ({ ...prev, [key]: val })) }
  function ivrOptUpdate(idx, key, val) {
    setIvrForm(prev => {
      const opts = [...prev.options]
      opts[idx] = { ...opts[idx], [key]: val }
      return { ...prev, options: opts }
    })
  }
  function ivrOptAdd() {
    setIvrForm(prev => ({
      ...prev, options: [...prev.options, {
        ivr_menu_option_digits: '', ivr_menu_option_action: 'menu-exec-app',
        ivr_menu_option_param: '', ivr_menu_option_order: prev.options.length,
        ivr_menu_option_description: '', ivr_menu_option_enabled: true,
      }]
    }))
  }
  function ivrOptRemove(idx) {
    setIvrForm(prev => ({ ...prev, options: prev.options.filter((_, i) => i !== idx) }))
  }
  async function handleIvrSave() {
    setIvrSaving(true); setIvrMsg('')
    try {
      const payload = { ...ivrForm, token: SYNC_TOKEN, action: 'ivr_save' }
      if (ivrEditId) payload.ivr_menu_uuid = ivrEditId
      const d = await chPost('ivr_save', payload)
      if (d.ok) { fetchIvrs(); setIvrModal(false); setIvrSaving(false); return }
      setIvrMsgOk(false); setIvrMsg(d.message || 'Save failed.')
    } catch (e) { setIvrMsgOk(false); setIvrMsg('Error: ' + e.message) }
    setIvrSaving(false)
  }
  async function handleIvrDelete(uuid) {
    try { await chPost('ivr_delete', { ivr_menu_uuid: uuid }) } catch {}
    setIvrDel(null); fetchIvrs()
  }

  // Ring Groups
  async function fetchRingGroups() {
    setRgLoading(true)
    try { const d = await chPost('ring_group_list'); if (d.ok) setRingGroups(d.ring_groups || []) } catch {}
    setRgLoading(false)
  }
  function openRgAdd() {
    setRgEditId(null); setRgForm(RG_BLANK); setRgMsg(''); setRgModal(true)
    fetchChHelpers()
  }
  async function openRgEdit(rg) {
    setRgEditId(rg.ring_group_uuid); setRgMsg('')
    fetchChHelpers()
    try {
      const d = await chPost('ring_group_get', { ring_group_uuid: rg.ring_group_uuid })
      if (d.ok) {
        const r = d.ring_group
        setRgForm({
          ...RG_BLANK,
          ...Object.fromEntries(Object.keys(RG_BLANK).filter(k => k !== 'destinations').map(k => [k, r[k] ?? RG_BLANK[k]])),
          ring_group_enabled: r.ring_group_enabled === 'true' || r.ring_group_enabled === true,
          ring_group_forward_enabled: r.ring_group_forward_enabled === 'true' || r.ring_group_forward_enabled === true,
          ring_group_call_forward_enabled: r.ring_group_call_forward_enabled === 'true' || r.ring_group_call_forward_enabled === true,
          ring_group_follow_me_enabled: r.ring_group_follow_me_enabled === 'true' || r.ring_group_follow_me_enabled === true,
          ring_group_call_screen_enabled: r.ring_group_call_screen_enabled === 'true' || r.ring_group_call_screen_enabled === true,
          destinations: (r.destinations || []).map(d => ({
            ring_group_destination_uuid: d.ring_group_destination_uuid,
            destination_number: d.destination_number || '',
            destination_delay: parseInt(d.destination_delay) || 0,
            destination_timeout: parseInt(d.destination_timeout) || 30,
            destination_prompt: parseInt(d.destination_prompt) || 0,
            destination_enabled: d.destination_enabled === 'true' || d.destination_enabled === true,
            destination_description: d.destination_description || '',
          })),
        })
      }
    } catch {}
    setRgModal(true)
  }
  function rgF(key, val) { setRgForm(prev => ({ ...prev, [key]: val })) }
  function rgDestUpdate(idx, key, val) {
    setRgForm(prev => {
      const dests = [...prev.destinations]
      dests[idx] = { ...dests[idx], [key]: val }
      return { ...prev, destinations: dests }
    })
  }
  function rgDestAdd() {
    setRgForm(prev => ({
      ...prev, destinations: [...prev.destinations, {
        destination_number: '', destination_delay: 0, destination_timeout: 30,
        destination_prompt: 0, destination_enabled: true, destination_description: '',
      }]
    }))
  }
  function rgDestRemove(idx) {
    setRgForm(prev => ({ ...prev, destinations: prev.destinations.filter((_, i) => i !== idx) }))
  }
  function rgDestMove(idx, dir) {
    setRgForm(prev => {
      const dests = [...prev.destinations]
      const target = idx + dir
      if (target < 0 || target >= dests.length) return prev
      ;[dests[idx], dests[target]] = [dests[target], dests[idx]]
      return { ...prev, destinations: dests }
    })
  }
  async function handleRgSave() {
    setRgSaving(true); setRgMsg('')
    try {
      const payload = { ...rgForm, token: SYNC_TOKEN, action: 'ring_group_save' }
      if (rgEditId) payload.ring_group_uuid = rgEditId
      const d = await chPost('ring_group_save', payload)
      setRgMsgOk(!!d.ok)
      if (d.ok) { fetchRingGroups(); setRgModal(false); setRgSaving(false); return }
      setRgMsgOk(false); setRgMsg(d.message || 'Save failed.')
    } catch (e) { setRgMsgOk(false); setRgMsg('Error: ' + e.message) }
    setRgSaving(false)
  }
  async function handleRgDelete(uuid) {
    try { await chPost('ring_group_delete', { ring_group_uuid: uuid }) } catch {}
    setRgDel(null); fetchRingGroups()
  }

  // Queues
  async function fetchQueues() {
    setQueuesLoading(true)
    try { const d = await chPost('queue_list'); if (d.ok) setQueues(d.queues || []) } catch {}
    setQueuesLoading(false)
  }
  function openQueueAdd() {
    setQueueEditId(null); setQueueForm(Q_BLANK); setQueueMsg(''); setQueueModal(true)
    fetchChHelpers()
  }
  async function openQueueEdit(q) {
    setQueueEditId(q.call_center_queue_uuid); setQueueMsg('')
    fetchChHelpers()
    try {
      const d = await chPost('queue_get', { call_center_queue_uuid: q.call_center_queue_uuid })
      if (d.ok) {
        const qu = d.queue
        setQueueForm({
          ...Q_BLANK,
          ...Object.fromEntries(Object.keys(Q_BLANK).filter(k => k !== 'tiers').map(k => [k, qu[k] ?? Q_BLANK[k]])),
          queue_tier_rules_apply: qu.queue_tier_rules_apply === 'true' || qu.queue_tier_rules_apply === true,
          queue_tier_rule_no_agent_no_wait: qu.queue_tier_rule_no_agent_no_wait === 'true' || qu.queue_tier_rule_no_agent_no_wait === true,
          queue_tier_rule_wait_multiply_level: qu.queue_tier_rule_wait_multiply_level === 'true' || qu.queue_tier_rule_wait_multiply_level === true,
          queue_abandoned_resume_allowed: qu.queue_abandoned_resume_allowed === 'true' || qu.queue_abandoned_resume_allowed === true,
          // Strip @domain from queue_name for display
          queue_name: (qu.queue_name || '').replace(/@.*$/, ''),
          tiers: (qu.tiers || []).map(t => ({
            call_center_agent_uuid: t.call_center_agent_uuid || '',
            agent_name: t.agent_name || '',
            tier_level: parseInt(t.tier_level) || 1,
            tier_position: parseInt(t.tier_position) || 1,
          })),
        })
      }
    } catch {}
    setQueueModal(true)
  }
  function qF(key, val) { setQueueForm(prev => ({ ...prev, [key]: val })) }
  function qTierUpdate(idx, key, val) {
    setQueueForm(prev => {
      const tiers = [...prev.tiers]
      tiers[idx] = { ...tiers[idx], [key]: val }
      return { ...prev, tiers }
    })
  }
  function qTierAdd() {
    setQueueForm(prev => ({
      ...prev, tiers: [...prev.tiers, {
        call_center_agent_uuid: '', agent_name: '', tier_level: 1, tier_position: 1,
      }]
    }))
  }
  function qTierRemove(idx) {
    setQueueForm(prev => ({ ...prev, tiers: prev.tiers.filter((_, i) => i !== idx) }))
  }
  function qTierMove(idx, dir) {
    setQueueForm(prev => {
      const tiers = [...prev.tiers]
      const target = idx + dir
      if (target < 0 || target >= tiers.length) return prev
      ;[tiers[idx], tiers[target]] = [tiers[target], tiers[idx]]
      return { ...prev, tiers }
    })
  }
  async function handleQueueSave() {
    setQueueSaving(true); setQueueMsg('')
    try {
      const payload = { ...queueForm, token: SYNC_TOKEN, action: 'queue_save' }
      if (queueEditId) payload.call_center_queue_uuid = queueEditId
      const d = await chPost('queue_save', payload)
      setQueueMsgOk(!!d.ok)
      if (d.ok) { fetchQueues(); setQueueModal(false); setQueueSaving(false); return }
      setQueueMsgOk(false); setQueueMsg(d.message || 'Save failed.')
    } catch (e) { setQueueMsgOk(false); setQueueMsg('Error: ' + e.message) }
    setQueueSaving(false)
  }
  async function handleQueueDelete(uuid) {
    try { await chPost('queue_delete', { call_center_queue_uuid: uuid }) } catch {}
    setQueueDel(null); fetchQueues()
  }

  // DIDs
  async function fetchDids() {
    setDidsLoading(true)
    try { const d = await chPost('did_list'); if (d.ok) setDids(d.destinations || []) } catch {}
    setDidsLoading(false)
  }
  async function handleDidAssign(did, assignValue) {
    // assignValue format: "" (unassign) or "transfer XXXX XML fusion.jedapps.com"
    setDidSaving(did.destination_uuid)
    let app = '', data = ''
    if (assignValue) {
      const parts = assignValue.split(' ')
      app = parts[0] || ''
      data = parts.slice(1).join(' ')
    }
    try {
      const d = await chPost('did_save', {
        destination_uuid: did.destination_uuid,
        destination_app: app,
        destination_data: data,
        destination_enabled: true,
      })
      if (d.ok) fetchDids()
    } catch {}
    setDidSaving(null)
  }
  async function handleDidDelete() {
    if (!didDel) return
    try {
      const d = await chPost('did_delete', { destination_uuid: didDel })
      if (d.ok) fetchDids()
    } catch {}
    setDidDel(null)
  }

  // Load call handling data on mount
  useEffect(() => {
    fetchIvrs(); fetchRingGroups(); fetchQueues(); fetchDids()
    fetchChHelpers()
  }, [])

  // IVR destination helper — builds "transfer X XML domain" string
  function buildIvrParam(type, value) {
    if (type === 'extension') return `transfer ${value} XML fusion.jedapps.com`
    if (type === 'voicemail') return `transfer *99${value} XML fusion.jedapps.com`
    if (type === 'ivr') return `transfer ${value} XML fusion.jedapps.com`
    if (type === 'ring_group') return `transfer ${value} XML fusion.jedapps.com`
    if (type === 'hangup') return 'hangup'
    return value
  }

  async function openProvision(u) {
    setProvisionModal(true)
    setProvisionLoading(true)
    setProvisionMsg('')
    setProvisionForm(null)
    try {
      const [devRes, vendRes] = await Promise.all([
        fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: SYNC_TOKEN, action: 'device_get', email: u.email }) }),
        fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: SYNC_TOKEN, action: 'device_vendors' }) }),
      ])
      const [devData, vendData] = await Promise.all([devRes.json(), vendRes.json()])
      if (vendData.ok) setVendors(vendData.vendors)
      const ext  = devData.extension
      const dev  = devData.device
      const line = devData.line
      setProvisionForm({
        localUser:      u,
        device_uuid:    dev?.device_uuid    || '',
        mac:            dev?.device_address || '',
        label:          dev?.device_label   || u.name,
        vendor:         dev?.device_vendor  || '',
        model:          dev?.device_model   || '',
        description:    dev?.device_description || '',
        server_address: line?.server_address    || 'fusion.jedapps.com',
        display_name:   line?.display_name      || ext?.effective_caller_id_name || u.name,
        user_id:        line?.user_id            || ext?.extension  || u.sip_extension || '',
        auth_id:        line?.auth_id            || ext?.extension  || u.sip_extension || '',
        password:       line?.password           || ext?.sip_password || '',
        sip_port:       line?.sip_port           || 5060,
        sip_transport:  line?.sip_transport      || 'TCP',
        register_expires: line?.register_expires || 120,
        showPwd: false,
      })
    } catch (e) {
      setProvisionMsg('Failed to load device data: ' + e.message)
      setProvisionOk(false)
    }
    setProvisionLoading(false)
  }

  function pf(key, val) {
    setProvisionForm(prev => ({ ...prev, [key]: val }))
  }

  async function handleProvisionSave() {
    if (!provisionForm.mac.trim()) { setProvisionMsg('MAC address is required.'); setProvisionOk(false); return }
    setProvisionSaving(true); setProvisionMsg('')
    try {
      const res  = await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token:            SYNC_TOKEN,
          action:           'device_save',
          email:            provisionForm.localUser.email,
          device_uuid:      provisionForm.device_uuid,
          mac:              provisionForm.mac,
          label:            provisionForm.label,
          vendor:           provisionForm.vendor,
          model:            provisionForm.model,
          description:      provisionForm.description,
          server_address:   provisionForm.server_address,
          display_name:     provisionForm.display_name,
          user_id:          provisionForm.user_id,
          auth_id:          provisionForm.auth_id,
          password:         provisionForm.password,
          sip_port:         provisionForm.sip_port,
          sip_transport:    provisionForm.sip_transport,
          register_expires: provisionForm.register_expires,
        }),
      })
      const data = await res.json()
      setProvisionOk(!!data.ok)
      setProvisionMsg(data.ok ? 'Device saved successfully.' : (data.message || 'Save failed.'))
      if (data.ok && data.device_uuid) pf('device_uuid', data.device_uuid)
    } catch (e) {
      setProvisionOk(false); setProvisionMsg('Error: ' + e.message)
    }
    setProvisionSaving(false)
  }

  async function openImport() {
    setImporting(true); setImportDone(false); setImportRows([])
    try {
      const res  = await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: SYNC_TOKEN, action: 'list' }),
      })
      const data = await res.json()
      if (!data.ok) { alert('FusionPBX error: ' + data.message); setImporting(false); return }
      const existing = new Set(users.map(u => u.email.toLowerCase()))
      const rows = data.users.map(u => ({
        user:    u,
        status:  existing.has(u.email.toLowerCase()) ? 'exists' : 'new',
        tempPwd: existing.has(u.email.toLowerCase()) ? '' : genPassword(),
      }))
      setImportRows(rows)
      setImportModal(true)
    } catch (e) {
      alert('Import error: ' + e.message)
    }
    setImporting(false)
  }

  async function confirmImport() {
    const toAdd  = importRows.filter(r => r.status === 'new')
    if (!toAdd.length) { setImportModal(false); return }
    for (const r of toAdd) {
      try {
        await fetch(SYNC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: SYNC_TOKEN, action: 'ws_users_save',
            name: r.user.name, email: r.user.email, password: r.tempPwd,
            role: r.user.role, sync_fusion: true, enabled: r.user.enabled,
          }),
        })
      } catch { /* continue */ }
    }
    await refreshUsers()
    setImportDone(true)
  }

  const canSave = form.name.trim() && form.email.trim() && (editId || form.password.trim()) && !mobileErr

  return (
    <div className="um-page">

      {/* Header */}
      {(view === 'all' || view === 'users') && <div className="um-header">
        <div>
          <h1 className="um-title">
            {view === 'users' ? 'User Management' : 'User Management'}
            <span className="um-count">{users.filter(u => u.email.toLowerCase() !== 'admin@workspace.jedapps.com').length}</span>
          </h1>
          <p className="um-sub">Manage workspace accounts, SIP extensions, and user settings</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="um-btn-import" title="Refresh" onClick={refreshUsers} style={{ minWidth: 'auto', padding: '0 12px' }}>
            <i className="fa-solid fa-arrows-rotate" />
          </button>
          <button className="um-btn-import" onClick={openFusionUsers}>
            <i className="fa-solid fa-phone-volume" /> FusionPBX Users
          </button>
          <button className="um-btn-add" onClick={openAdd}>
            <i className="fa-solid fa-plus" /> Add User
          </button>
        </div>
      </div>}

      {/* Table */}
      {(view === 'all' || view === 'users') && <div className="um-card">
        <table className="um-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Email</th>
              <th>Mobile</th>
              <th>Role</th>
              <th>Ext</th>
              <th>2FA</th>
              <th></th>
              <th>Login Duration</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 && (
              <tr>
                <td colSpan={9} className="um-empty">
                  <i className="fa-solid fa-users" />
                  <span>No users yet. Click <b>Add User</b> to create the first one.</span>
                </td>
              </tr>
            )}
            {users.filter(u => u.email.toLowerCase() !== 'admin@workspace.jedapps.com').map(u => {
              const ri = roleInfo(u.role)
              const initials = u.name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()
              return (
                <tr key={u.id}>
                  <td>
                    <div className="um-user-cell">
                      <div className="um-avatar" style={{ background: ri.color }}>{initials}</div>
                      <span className="um-name">{u.name}</span>
                    </div>
                  </td>
                  <td className="um-cell-muted">{u.email}</td>
                  <td className="um-cell-muted">{u.mobile || <span className="um-dash">—</span>}</td>
                  <td>
                    <span className="um-role-badge" style={{ background: ri.color + '20', color: ri.color, borderColor: ri.color + '40' }}>
                      {ri.label}
                    </span>
                  </td>
                  <td className="um-cell-muted">
                    {u.sip_extension
                      ? <span className="um-ext-badge" title={`Click to call ${u.sip_extension}`} onClick={() => window.dispatchEvent(new CustomEvent('ws:dial', { detail: { number: u.sip_extension } }))}><i className="fa-solid fa-phone-flip" /> {u.sip_extension}</span>
                      : <span className="um-dash">—</span>}
                  </td>
                  <td>
                    {u.twofa
                      ? <span className="um-icon-yes"><i className="fa-solid fa-shield-halved" /></span>
                      : <span className="um-dash">—</span>}
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {u.sync_fusion
                        ? <span className="um-icon-yes"><i className="fa-solid fa-check" /></span>
                        : <span className="um-dash">—</span>}
                      {u.sip_extension && (() => {
                        const isReg = regStatus.has(String(u.sip_extension))
                        const st = u.user_status || 'available'
                        const dotClass = !isReg ? 'um-reg-offline'
                          : st === 'busy' ? 'um-reg-busy'
                          : st === 'break' ? 'um-reg-break'
                          : st === 'dnd' ? 'um-reg-dnd'
                          : 'um-reg-online'
                        const statusLabel = !isReg ? 'Not registered'
                          : st === 'busy' ? 'Busy'
                          : st === 'break' ? 'On Break'
                          : st === 'dnd' ? 'Do Not Disturb'
                          : 'Available'
                        return (
                          <span className={`um-reg-dot ${dotClass} um-tip-wrap`}>
                            <span className="um-tip">{statusLabel}</span>
                          </span>
                        )
                      })()}
                    </div>
                  </td>
                  <td>
                    {u.enabled === false
                      ? <span className="um-badge um-badge-off">Disabled</span>
                      : u.logged_in_at
                        ? <LoginDuration since={u.logged_in_at} />
                        : <span className="um-dash">Offline</span>}
                  </td>
                  <td>
                    <div className="um-row-actions">
                      <button className="um-act-btn" onClick={() => openEdit(u)} title="Edit">
                        <i className="fa-solid fa-pen" />
                      </button>
                      <button
                        className={`um-act-btn um-act-pull${pullStatus[u.id] === 'ok' ? ' um-act-pull-ok' : pullStatus[u.id] === 'err' || pullStatus[u.id] === 'nodata' ? ' um-act-pull-err' : ''}`}
                        onClick={() => pullFromFusion(u)}
                        disabled={pulling[u.id]}
                        title="Pull data from FusionPBX"
                      >
                        {pulling[u.id]
                          ? <i className="fa-solid fa-circle-notch fa-spin" />
                          : pullStatus[u.id] === 'ok'
                            ? <i className="fa-solid fa-circle-check" />
                            : pullStatus[u.id] === 'err' || pullStatus[u.id] === 'nodata'
                              ? <i className="fa-solid fa-circle-exclamation" />
                              : <i className="fa-solid fa-cloud-arrow-down" />}
                      </button>
                      <button className="um-act-btn um-act-provision" onClick={() => openProvision(u)} title="Provision desktop phone">
                        <i className="fa-solid fa-desktop" />
                      </button>
                      <button className="um-act-btn um-act-reset-pwd" onClick={() => openResetPwd(u)} title="Reset login password">
                        <i className="fa-solid fa-key" />
                      </button>
                      <button className="um-act-btn um-act-kick" onClick={() => setKickConfirm(u)} title="Kick user (flush SIP registration &amp; clear login)">
                        <i className="fa-solid fa-plug-circle-xmark" />
                      </button>
                      <button className="um-act-btn um-act-del" onClick={() => setDelConfirm(u.id)} title="Delete">
                        <i className="fa-solid fa-trash" />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>}

      {/* ── SIP Trunks Section ─────────────────────────────────────────────── */}
      {(view === 'all' || view === 'carriers') && <div className="um-trunk-section">
        <div className="um-header" style={{ marginTop: view === 'carriers' ? 0 : 32 }}>
          <div>
            <h2 className="um-title" style={{ fontSize: 18 }}>
              <i className="fa-solid fa-tower-cell" style={{ color: 'var(--accent)' }} />
              {view === 'carriers' ? 'Carrier Connections' : 'SIP Trunks'}
              <span className="um-count">{trunks.length}</span>
            </h2>
            <p className="um-sub">{view === 'carriers' ? 'Manage carrier connections and SIP trunk gateways' : 'Manage SIP trunk gateways for external PSTN connectivity'}</p>
          </div>
          <button className="um-btn-add" onClick={openTrunkAdd}>
            <i className="fa-solid fa-plus" /> Add Trunk
          </button>
        </div>
        <div className="um-card">
          <table className="um-table">
            <thead>
              <tr>
                <th>Gateway Name</th>
                <th>Proxy</th>
                <th>Username</th>
                <th>Profile</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {trunksLoading && (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-3)' }}>
                  <i className="fa-solid fa-circle-notch fa-spin" /> Loading trunks...
                </td></tr>
              )}
              {!trunksLoading && trunks.length === 0 && (
                <tr>
                  <td colSpan={6} className="um-empty">
                    <i className="fa-solid fa-tower-cell" />
                    <span>No SIP trunks configured. Click <b>Add Trunk</b> to create one.</span>
                  </td>
                </tr>
              )}
              {trunks.map(gw => (
                <tr key={gw.gateway_uuid}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <i className="fa-solid fa-tower-cell" style={{ color: 'var(--accent)', fontSize: 13 }} />
                      <span style={{ fontWeight: 500 }}>{gw.gateway}</span>
                    </div>
                  </td>
                  <td className="um-cell-muted">{gw.proxy}</td>
                  <td className="um-cell-muted">{gw.username || <span className="um-dash">--</span>}</td>
                  <td><span className="um-fd-tag">{gw.profile || 'external'}</span></td>
                  <td>
                    {(() => {
                      const enabled = gw.enabled === true || gw.enabled === 'true'
                      const wantsReg = gw.register === true || gw.register === 'true'
                      const state = trunkGwStatus[gw.gateway_uuid]
                      if (!enabled) return <span className="um-badge um-badge-off">Disabled</span>
                      if (!wantsReg) return <span className="um-badge um-badge-off">No Registration</span>
                      if (state === 'REGED') return <span className="um-badge um-badge-active"><span className="um-reg-dot um-reg-online" style={{ marginRight: 5 }} />Registered</span>
                      if (state === 'FAIL_WAIT' || state === 'FAILED') return <span className="um-badge" style={{ color: '#ef4444', borderColor: 'rgba(239,68,68,0.25)', background: 'rgba(239,68,68,0.10)' }}><span className="um-reg-dot um-reg-offline" style={{ marginRight: 5 }} />Failed</span>
                      if (state === 'TRYING') return <span className="um-badge" style={{ color: '#f59e0b', borderColor: 'rgba(245,158,11,0.30)', background: 'rgba(245,158,11,0.10)' }}><i className="fa-solid fa-circle-notch fa-spin" style={{ marginRight: 5, fontSize: 10 }} />Trying</span>
                      if (state === 'UNREGED') return <span className="um-badge um-badge-off"><span className="um-reg-dot um-reg-offline" style={{ marginRight: 5 }} />Unregistered</span>
                      if (state === 'NOREG') return <span className="um-badge um-badge-off">Not Registered</span>
                      return <span className="um-badge um-badge-off"><i className="fa-solid fa-circle-notch fa-spin" style={{ marginRight: 5, fontSize: 10 }} />Checking</span>
                    })()}
                  </td>
                  <td>
                    <div className="um-row-actions">
                      <button className="um-act-btn" onClick={() => openTrunkEdit(gw)} title="Edit trunk">
                        <i className="fa-solid fa-pen" />
                      </button>
                      <button className="um-act-btn um-act-del" onClick={() => setTrunkDel(gw.gateway_uuid)} title="Delete trunk">
                        <i className="fa-solid fa-trash" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>}

      {/* ── Call Handling Section ─────────────────────────────────────────── */}
      {(view === 'all' || view === 'routing') && <div className="um-trunk-section">
        <div className="um-header" style={{ marginTop: view === 'routing' ? 0 : 32 }}>
          <div>
            <h2 className="um-title" style={{ fontSize: 18 }}>
              <i className="fa-solid fa-headset" style={{ color: 'var(--accent)' }} />
              {view === 'routing' ? 'Call Routing' : 'Call Handling'}
              <span className="um-count">{ivrs.length + ringGroups.length + queues.length}</span>
            </h2>
            <p className="um-sub">{view === 'routing' ? 'Manage Digital Receptionists (IVR), Ring Groups, and Call Queues' : 'Manage DIDs, Digital Receptionists (IVR), Ring Groups, and Call Queues'}</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {chTab === 'ivr' && <button className="um-btn-add" onClick={openIvrAdd}><i className="fa-solid fa-plus" /> Add IVR</button>}
            {chTab === 'ring_group' && <button className="um-btn-add" onClick={openRgAdd}><i className="fa-solid fa-plus" /> Add Ring Group</button>}
            {chTab === 'queue' && <button className="um-btn-add" onClick={openQueueAdd}><i className="fa-solid fa-plus" /> Add Queue</button>}
          </div>
        </div>

        {/* Call Handling Tabs */}
        <div className="um-trunk-tabs" style={{ paddingLeft: 0, marginBottom: 0 }}>
          <button className={`um-trunk-tab ${chTab === 'ivr' ? 'um-trunk-tab-active' : ''}`} onClick={() => setChTab('ivr')}>
            <i className="fa-solid fa-robot" style={{ marginRight: 6 }} /> Digital Receptionist ({ivrs.length})
          </button>
          <button className={`um-trunk-tab ${chTab === 'ring_group' ? 'um-trunk-tab-active' : ''}`} onClick={() => setChTab('ring_group')}>
            <i className="fa-solid fa-users" style={{ marginRight: 6 }} /> Ring Groups ({ringGroups.length})
          </button>
          <button className={`um-trunk-tab ${chTab === 'queue' ? 'um-trunk-tab-active' : ''}`} onClick={() => setChTab('queue')}>
            <i className="fa-solid fa-layer-group" style={{ marginRight: 6 }} /> Queues ({queues.length})
          </button>
          {view !== 'routing' && <button className={`um-trunk-tab ${chTab === 'did' ? 'um-trunk-tab-active' : ''}`} onClick={() => setChTab('did')}>
            <i className="fa-solid fa-hashtag" style={{ marginRight: 6 }} /> Manage DID ({dids.length})
          </button>}
        </div>

        <div className="um-card" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}>
          {/* ── IVR Tab ── */}
          {chTab === 'ivr' && (
            <table className="um-table">
              <thead><tr><th>Name</th><th>Extension</th><th>Options</th><th>Enabled</th><th></th></tr></thead>
              <tbody>
                {ivrsLoading && <tr><td colSpan={5} style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-3)' }}><i className="fa-solid fa-circle-notch fa-spin" /> Loading...</td></tr>}
                {!ivrsLoading && ivrs.length === 0 && (
                  <tr><td colSpan={5} className="um-empty"><i className="fa-solid fa-robot" /><span>No IVR menus configured. Click <b>Add IVR</b> to create one.</span></td></tr>
                )}
                {ivrs.map(m => (
                  <tr key={m.ivr_menu_uuid}>
                    <td><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><i className="fa-solid fa-robot" style={{ color: 'var(--accent)', fontSize: 13 }} /><span style={{ fontWeight: 500 }}>{m.ivr_menu_name}</span></div></td>
                    <td><span className="um-ext-badge"><i className="fa-solid fa-phone" />{m.ivr_menu_extension}</span></td>
                    <td className="um-cell-muted">{m.option_count || 0} options</td>
                    <td>{(m.ivr_menu_enabled === 'true' || m.ivr_menu_enabled === true) ? <span className="um-badge um-badge-active">Active</span> : <span className="um-badge um-badge-off">Disabled</span>}</td>
                    <td><div className="um-row-actions">
                      <button className="um-act-btn" onClick={() => openIvrEdit(m)} title="Edit"><i className="fa-solid fa-pen-to-square" /></button>
                      <button className="um-act-btn um-act-del" onClick={() => setIvrDel(m.ivr_menu_uuid)} title="Delete"><i className="fa-solid fa-trash" /></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* ── Ring Group Tab ── */}
          {chTab === 'ring_group' && (
            <table className="um-table">
              <thead><tr><th>Name</th><th>Extension</th><th>Strategy</th><th>Members</th><th>Enabled</th><th></th></tr></thead>
              <tbody>
                {rgLoading && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-3)' }}><i className="fa-solid fa-circle-notch fa-spin" /> Loading...</td></tr>}
                {!rgLoading && ringGroups.length === 0 && (
                  <tr><td colSpan={6} className="um-empty"><i className="fa-solid fa-users" /><span>No ring groups configured. Click <b>Add Ring Group</b> to create one.</span></td></tr>
                )}
                {ringGroups.map(rg => (
                  <tr key={rg.ring_group_uuid}>
                    <td><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><i className="fa-solid fa-users" style={{ color: '#22c55e', fontSize: 13 }} /><span style={{ fontWeight: 500 }}>{rg.ring_group_name}</span></div></td>
                    <td><span className="um-ext-badge"><i className="fa-solid fa-phone" />{rg.ring_group_extension}</span></td>
                    <td className="um-cell-muted" style={{ textTransform: 'capitalize' }}>{(rg.ring_group_strategy || 'simultaneous').replace(/-/g, ' ')}</td>
                    <td className="um-cell-muted">{rg.destination_count || 0} members</td>
                    <td>{(rg.ring_group_enabled === 'true' || rg.ring_group_enabled === true) ? <span className="um-badge um-badge-active">Active</span> : <span className="um-badge um-badge-off">Disabled</span>}</td>
                    <td><div className="um-row-actions">
                      <button className="um-act-btn" onClick={() => openRgEdit(rg)} title="Edit"><i className="fa-solid fa-pen-to-square" /></button>
                      <button className="um-act-btn um-act-del" onClick={() => setRgDel(rg.ring_group_uuid)} title="Delete"><i className="fa-solid fa-trash" /></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* ── Queue Tab ── */}
          {chTab === 'queue' && (
            <table className="um-table">
              <thead><tr><th>Name</th><th>Extension</th><th>Strategy</th><th>Agents</th><th></th></tr></thead>
              <tbody>
                {queuesLoading && <tr><td colSpan={5} style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-3)' }}><i className="fa-solid fa-circle-notch fa-spin" /> Loading...</td></tr>}
                {!queuesLoading && queues.length === 0 && (
                  <tr><td colSpan={5} className="um-empty"><i className="fa-solid fa-layer-group" /><span>No queues configured. Click <b>Add Queue</b> to create one.</span></td></tr>
                )}
                {queues.map(q => (
                  <tr key={q.call_center_queue_uuid}>
                    <td><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><i className="fa-solid fa-layer-group" style={{ color: '#f59e0b', fontSize: 13 }} /><span style={{ fontWeight: 500 }}>{(q.queue_name || '').replace(/@.*$/, '')}</span></div></td>
                    <td><span className="um-ext-badge"><i className="fa-solid fa-phone" />{q.queue_extension}</span></td>
                    <td className="um-cell-muted" style={{ textTransform: 'capitalize' }}>{(q.queue_strategy || 'ring-all').replace(/-/g, ' ')}</td>
                    <td className="um-cell-muted">{q.tier_count || 0} agents</td>
                    <td><div className="um-row-actions">
                      <button className="um-act-btn" onClick={() => openQueueEdit(q)} title="Edit"><i className="fa-solid fa-pen-to-square" /></button>
                      <button className="um-act-btn um-act-del" onClick={() => setQueueDel(q.call_center_queue_uuid)} title="Delete"><i className="fa-solid fa-trash" /></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* ── DID Tab ── */}
          {chTab === 'did' && (
            <table className="um-table">
              <thead><tr><th>DID Number</th><th>Provider</th><th>Assigned To</th><th style={{ width: 60 }}></th></tr></thead>
              <tbody>
                {didsLoading && <tr><td colSpan={4} style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-3)' }}><i className="fa-solid fa-circle-notch fa-spin" /> Loading...</td></tr>}
                {!didsLoading && dids.length === 0 && (
                  <tr><td colSpan={4} className="um-empty"><i className="fa-solid fa-hashtag" /><span>No DID numbers found. Add DIDs in the <b>SIP Trunk</b> DID Numbers tab.</span></td></tr>
                )}
                {dids.map(did => (
                  <tr key={did.destination_uuid}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <i className="fa-solid fa-hashtag" style={{ color: 'var(--accent)', fontSize: 13 }} />
                        <span style={{ fontWeight: 600 }}>{did.destination_number}</span>
                        {did.destination_enabled ? (
                          <span className="um-badge um-badge-on" style={{ fontSize: 10, padding: '1px 6px' }}>Active</span>
                        ) : (
                          <span className="um-badge um-badge-off" style={{ fontSize: 10, padding: '1px 6px' }}>Disabled</span>
                        )}
                      </div>
                    </td>
                    <td className="um-cell-muted">{did.provider || <span style={{ color: 'var(--text-3)' }}>—</span>}</td>
                    <td>
                      <select
                        value={did.destination_app && did.destination_data ? `${did.destination_app} ${did.destination_data}` : ''}
                        onChange={e => handleDidAssign(did, e.target.value)}
                        disabled={didSaving === did.destination_uuid}
                        style={{ width: '100%', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text-1)', fontSize: 13 }}
                      >
                        <option value="">-- Unassigned --</option>
                        <optgroup label="Digital Receptionist (IVR)">
                          {ivrs.map(ivr => <option key={'ivr'+ivr.ivr_menu_uuid} value={`transfer ${ivr.ivr_menu_extension} XML fusion.jedapps.com`}>{ivr.ivr_menu_name} (ext {ivr.ivr_menu_extension})</option>)}
                        </optgroup>
                        <optgroup label="Ring Groups">
                          {ringGroups.map(rg => <option key={'rg'+rg.ring_group_uuid} value={`transfer ${rg.ring_group_extension} XML fusion.jedapps.com`}>{rg.ring_group_name} (ext {rg.ring_group_extension})</option>)}
                        </optgroup>
                        <optgroup label="Queues">
                          {queues.map(q => <option key={'q'+q.call_center_queue_uuid} value={`transfer ${q.queue_extension} XML fusion.jedapps.com`}>{(q.queue_name || '').replace(/@.*$/, '')} (ext {q.queue_extension})</option>)}
                        </optgroup>
                        <optgroup label="Conference Bridge">
                          {confCenters.map(cc => <option key={'cc'+cc.conference_center_uuid} value={`transfer ${cc.conference_center_extension} XML fusion.jedapps.com`}>{cc.conference_center_name} (ext {cc.conference_center_extension})</option>)}
                        </optgroup>
                        <optgroup label="Extensions (Users)">
                          {chExtensions.map(ext => <option key={'ext'+ext.extension} value={`transfer ${ext.extension} XML fusion.jedapps.com`}>{ext.extension} - {ext.effective_caller_id_name || ext.description}</option>)}
                        </optgroup>
                        <optgroup label="Voicemail">
                          {chExtensions.map(ext => <option key={'vm'+ext.extension} value={`transfer *99${ext.extension} XML fusion.jedapps.com`}>VM {ext.extension} - {ext.effective_caller_id_name || ext.description}</option>)}
                        </optgroup>
                      </select>
                      {didSaving === did.destination_uuid && <i className="fa-solid fa-circle-notch fa-spin" style={{ marginLeft: 6, color: 'var(--accent)', fontSize: 12 }} />}
                    </td>
                    <td>
                      <div className="um-row-actions">
                        <button className="um-act-btn um-act-del" onClick={() => setDidDel(did.destination_uuid)} title="Delete"><i className="fa-solid fa-trash" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>}

      {/* ── Inbound Rules (DID-only view) ─────────────────────────────────── */}
      {view === 'inbound' && (
        <div className="um-trunk-section">
          <div className="um-header">
            <div>
              <h2 className="um-title" style={{ fontSize: 18 }}>
                <i className="fa-solid fa-arrow-right-to-bracket" style={{ color: 'var(--accent)' }} />
                Inbound Rules
                <span className="um-count">{dids.length}</span>
              </h2>
              <p className="um-sub">Manage DID numbers and inbound call routing destinations</p>
            </div>
          </div>
          <div className="um-card">
            <table className="um-table">
              <thead><tr><th>DID Number</th><th>Provider</th><th>Assigned To</th><th style={{ width: 60 }}></th></tr></thead>
              <tbody>
                {didsLoading && <tr><td colSpan={4} style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-3)' }}><i className="fa-solid fa-circle-notch fa-spin" /> Loading...</td></tr>}
                {!didsLoading && dids.length === 0 && (
                  <tr><td colSpan={4} className="um-empty"><i className="fa-solid fa-hashtag" /><span>No DID numbers found. Add DIDs in the <b>Carrier Connections</b> DID Numbers tab.</span></td></tr>
                )}
                {dids.map(did => (
                  <tr key={did.destination_uuid}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <i className="fa-solid fa-hashtag" style={{ color: 'var(--accent)', fontSize: 13 }} />
                        <span style={{ fontWeight: 600 }}>{did.destination_number}</span>
                        {did.destination_enabled ? (
                          <span className="um-badge um-badge-on" style={{ fontSize: 10, padding: '1px 6px' }}>Active</span>
                        ) : (
                          <span className="um-badge um-badge-off" style={{ fontSize: 10, padding: '1px 6px' }}>Disabled</span>
                        )}
                      </div>
                    </td>
                    <td className="um-cell-muted">{did.provider || <span style={{ color: 'var(--text-3)' }}>---</span>}</td>
                    <td>
                      <select
                        value={did.destination_app && did.destination_data ? `${did.destination_app} ${did.destination_data}` : ''}
                        onChange={e => handleDidAssign(did, e.target.value)}
                        disabled={didSaving === did.destination_uuid}
                        style={{ width: '100%', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text-1)', fontSize: 13 }}
                      >
                        <option value="">-- Unassigned --</option>
                        <optgroup label="Digital Receptionist (IVR)">
                          {ivrs.map(ivr => <option key={'ivr'+ivr.ivr_menu_uuid} value={`transfer ${ivr.ivr_menu_extension} XML fusion.jedapps.com`}>{ivr.ivr_menu_name} (ext {ivr.ivr_menu_extension})</option>)}
                        </optgroup>
                        <optgroup label="Ring Groups">
                          {ringGroups.map(rg => <option key={'rg'+rg.ring_group_uuid} value={`transfer ${rg.ring_group_extension} XML fusion.jedapps.com`}>{rg.ring_group_name} (ext {rg.ring_group_extension})</option>)}
                        </optgroup>
                        <optgroup label="Queues">
                          {queues.map(q => <option key={'q'+q.call_center_queue_uuid} value={`transfer ${q.queue_extension} XML fusion.jedapps.com`}>{(q.queue_name || '').replace(/@.*$/, '')} (ext {q.queue_extension})</option>)}
                        </optgroup>
                        <optgroup label="Conference Bridge">
                          {confCenters.map(cc => <option key={'cc'+cc.conference_center_uuid} value={`transfer ${cc.conference_center_extension} XML fusion.jedapps.com`}>{cc.conference_center_name} (ext {cc.conference_center_extension})</option>)}
                        </optgroup>
                        <optgroup label="Extensions (Users)">
                          {chExtensions.map(ext => <option key={'ext'+ext.extension} value={`transfer ${ext.extension} XML fusion.jedapps.com`}>{ext.extension} - {ext.effective_caller_id_name || ext.description}</option>)}
                        </optgroup>
                        <optgroup label="Voicemail">
                          {chExtensions.map(ext => <option key={'vm'+ext.extension} value={`transfer *99${ext.extension} XML fusion.jedapps.com`}>VM {ext.extension} - {ext.effective_caller_id_name || ext.description}</option>)}
                        </optgroup>
                      </select>
                      {didSaving === did.destination_uuid && <i className="fa-solid fa-circle-notch fa-spin" style={{ marginLeft: 6, color: 'var(--accent)', fontSize: 12 }} />}
                    </td>
                    <td>
                      <div className="um-row-actions">
                        <button className="um-act-btn um-act-del" onClick={() => setDidDel(did.destination_uuid)} title="Delete"><i className="fa-solid fa-trash" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── IVR Delete Confirm ── */}
      {ivrDel && (
        <div className="um-overlay" onClick={() => setIvrDel(null)}>
          <div className="um-modal um-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head"><span>Delete IVR Menu</span><button className="um-modal-close" onClick={() => setIvrDel(null)}><i className="fa-solid fa-xmark" /></button></div>
            <div className="um-modal-body"><p>Delete <b>{ivrs.find(m => m.ivr_menu_uuid === ivrDel)?.ivr_menu_name}</b>? This will also remove its dialplan entry.</p></div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setIvrDel(null)}>Cancel</button>
              <button className="um-btn-danger" onClick={() => handleIvrDelete(ivrDel)}><i className="fa-solid fa-trash" /> Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Ring Group Delete Confirm ── */}
      {rgDel && (
        <div className="um-overlay" onClick={() => setRgDel(null)}>
          <div className="um-modal um-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head"><span>Delete Ring Group</span><button className="um-modal-close" onClick={() => setRgDel(null)}><i className="fa-solid fa-xmark" /></button></div>
            <div className="um-modal-body"><p>Delete <b>{ringGroups.find(r => r.ring_group_uuid === rgDel)?.ring_group_name}</b>?</p></div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setRgDel(null)}>Cancel</button>
              <button className="um-btn-danger" onClick={() => handleRgDelete(rgDel)}><i className="fa-solid fa-trash" /> Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Queue Delete Confirm ── */}
      {queueDel && (
        <div className="um-overlay" onClick={() => setQueueDel(null)}>
          <div className="um-modal um-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head"><span>Delete Queue</span><button className="um-modal-close" onClick={() => setQueueDel(null)}><i className="fa-solid fa-xmark" /></button></div>
            <div className="um-modal-body"><p>Delete <b>{queues.find(q => q.call_center_queue_uuid === queueDel)?.queue_name?.replace(/@.*$/, '')}</b>?</p></div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setQueueDel(null)}>Cancel</button>
              <button className="um-btn-danger" onClick={() => handleQueueDelete(queueDel)}><i className="fa-solid fa-trash" /> Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* ── DID Delete Confirm ── */}
      {didDel && (
        <div className="um-overlay" onClick={() => setDidDel(null)}>
          <div className="um-modal um-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head"><span>Delete DID</span><button className="um-modal-close" onClick={() => setDidDel(null)}><i className="fa-solid fa-xmark" /></button></div>
            <div className="um-modal-body"><p>Delete DID <b>{dids.find(d => d.destination_uuid === didDel)?.destination_number}</b>? This will also remove the inbound dialplan route.</p></div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setDidDel(null)}>Cancel</button>
              <button className="um-btn-danger" onClick={handleDidDelete}><i className="fa-solid fa-trash" /> Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* ── IVR Add/Edit Modal ── */}
      {ivrModal && (
        <div className="um-overlay" onClick={() => setIvrModal(false)}>
          <div className="um-modal um-modal-lg" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <i className="fa-solid fa-robot" style={{ color: 'var(--accent)' }} />
                {ivrEditId ? 'Edit Digital Receptionist' : 'Add Digital Receptionist'}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button className="um-btn-save" onClick={handleIvrSave} disabled={ivrSaving}>
                  {ivrSaving ? <><i className="fa-solid fa-circle-notch fa-spin" /> Saving...</> : <><i className="fa-solid fa-floppy-disk" /> Save</>}
                </button>
                <button className="um-modal-close" onClick={() => setIvrModal(false)}><i className="fa-solid fa-xmark" /></button>
              </div>
            </div>
            {/* Tabs */}
            <div className="um-trunk-tabs">
              <button className={`um-trunk-tab ${ivrTab === 'general' ? 'um-trunk-tab-active' : ''}`} onClick={() => setIvrTab('general')}>General</button>
              <button className={`um-trunk-tab ${ivrTab === 'menu' ? 'um-trunk-tab-active' : ''}`} onClick={() => setIvrTab('menu')}>Menu Options</button>
              <button className={`um-trunk-tab ${ivrTab === 'options' ? 'um-trunk-tab-active' : ''}`} onClick={() => setIvrTab('options')}>Options</button>
              <button className={`um-trunk-tab ${ivrTab === 'recordings' ? 'um-trunk-tab-active' : ''}`} onClick={() => { setIvrTab('recordings'); fetchIvrRecordings() }}>Recordings</button>
            </div>
            <div className="um-modal-body">
              {ivrMsg && <div className={`um-sync-msg ${ivrMsgOk ? 'um-sync-ok' : 'um-sync-err'}`}><i className={`fa-solid ${ivrMsgOk ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} />{ivrMsg}</div>}

              {ivrTab === 'general' && <>
                <div className="um-grid-2">
                  <div className="um-field"><label>Name <span className="um-req">*</span></label><input value={ivrForm.ivr_menu_name} onChange={e => ivrF('ivr_menu_name', e.target.value)} placeholder="e.g. Main Reception" /></div>
                  <div className="um-field"><label>Extension <span className="um-req">*</span></label><input value={ivrForm.ivr_menu_extension} onChange={e => ivrF('ivr_menu_extension', e.target.value)} placeholder="e.g. 8000" /></div>
                </div>
                <div className="um-field"><label>Greeting (Long)</label><input value={ivrForm.ivr_menu_greet_long} onChange={e => ivrF('ivr_menu_greet_long', e.target.value)} placeholder="Path to greeting recording" /></div>
                <div className="um-field"><label>Greeting (Short)</label><input value={ivrForm.ivr_menu_greet_short} onChange={e => ivrF('ivr_menu_greet_short', e.target.value)} placeholder="Short greeting for repeat callers" /></div>
                <div className="um-grid-2">
                  <div className="um-field"><label>Invalid Sound</label><input value={ivrForm.ivr_menu_invalid_sound} onChange={e => ivrF('ivr_menu_invalid_sound', e.target.value)} placeholder="Sound on invalid input" /></div>
                  <div className="um-field"><label>Exit Sound</label><input value={ivrForm.ivr_menu_exit_sound} onChange={e => ivrF('ivr_menu_exit_sound', e.target.value)} placeholder="Sound on exit" /></div>
                </div>
                <div className="um-field"><label>Description</label><input value={ivrForm.ivr_menu_description} onChange={e => ivrF('ivr_menu_description', e.target.value)} placeholder="Optional description" /></div>
                <div className="um-toggles">
                  <ToggleRow icon="fa-circle-check" label="Enabled" value={ivrForm.ivr_menu_enabled} onChange={v => ivrF('ivr_menu_enabled', v)} />
                  <ToggleRow icon="fa-phone-volume" label="Allow direct dial" value={ivrForm.ivr_menu_direct_dial} onChange={v => ivrF('ivr_menu_direct_dial', v)} />
                </div>
              </>}

              {ivrTab === 'menu' && <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-2)' }}>DTMF Menu Options</span>
                  <button className="um-btn-add" style={{ fontSize: 12, padding: '6px 14px' }} onClick={ivrOptAdd}><i className="fa-solid fa-plus" /> Add Option</button>
                </div>
                {ivrForm.options.length === 0 && <div className="um-fd-empty"><i className="fa-solid fa-keyboard" /> No menu options. Click "Add Option" to map DTMF keys to destinations.</div>}
                {ivrForm.options.map((opt, i) => (
                  <div key={i} className="um-sip-section" style={{ marginTop: i > 0 ? 10 : 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                      <span className="um-sip-section-title" style={{ margin: 0 }}><i className="fa-solid fa-hashtag" /> Key {opt.ivr_menu_option_digits || '?'}</span>
                      <button className="um-act-btn um-act-del" onClick={() => ivrOptRemove(i)} title="Remove"><i className="fa-solid fa-trash" /></button>
                    </div>
                    <div className="um-grid-2">
                      <div className="um-field"><label>DTMF Key <span className="um-req">*</span></label><input value={opt.ivr_menu_option_digits} onChange={e => ivrOptUpdate(i, 'ivr_menu_option_digits', e.target.value)} placeholder="0-9, *, #" maxLength={5} /></div>
                      <div className="um-field">
                        <label>Destination</label>
                        <select value={opt.ivr_menu_option_param} onChange={e => ivrOptUpdate(i, 'ivr_menu_option_param', e.target.value)}>
                          <option value="">-- Select --</option>
                          <optgroup label="Extensions">
                            {chExtensions.map(ext => <option key={ext.extension} value={`transfer ${ext.extension} XML fusion.jedapps.com`}>{ext.extension} - {ext.effective_caller_id_name || ext.description}</option>)}
                          </optgroup>
                          <optgroup label="Voicemail">
                            {chExtensions.map(ext => <option key={'vm'+ext.extension} value={`transfer *99${ext.extension} XML fusion.jedapps.com`}>VM {ext.extension} - {ext.effective_caller_id_name || ext.description}</option>)}
                          </optgroup>
                          <optgroup label="Ring Groups">
                            {ringGroups.map(rg => <option key={'rg'+rg.ring_group_uuid} value={`transfer ${rg.ring_group_extension} XML fusion.jedapps.com`}>{rg.ring_group_extension} - {rg.ring_group_name}</option>)}
                          </optgroup>
                          <optgroup label="Queues">
                            {queues.map(q => <option key={'q'+q.call_center_queue_uuid} value={`transfer ${q.queue_extension} XML fusion.jedapps.com`}>{q.queue_extension} - {(q.queue_name || '').replace(/@.*$/, '')}</option>)}
                          </optgroup>
                          <optgroup label="Actions">
                            <option value="hangup">Hang Up</option>
                          </optgroup>
                        </select>
                      </div>
                    </div>
                    <div className="um-field" style={{ marginTop: 8 }}><label>Description</label><input value={opt.ivr_menu_option_description} onChange={e => ivrOptUpdate(i, 'ivr_menu_option_description', e.target.value)} placeholder="e.g. Sales department" /></div>
                  </div>
                ))}
              </>}

              {ivrTab === 'options' && <>
                <div className="um-sip-section">
                  <div className="um-sip-section-title"><i className="fa-solid fa-clock" /> Timing</div>
                  <div className="um-grid-2">
                    <div className="um-field"><label>Timeout (ms)</label><input type="number" value={ivrForm.ivr_menu_timeout} onChange={e => ivrF('ivr_menu_timeout', parseInt(e.target.value) || 0)} /></div>
                    <div className="um-field"><label>Inter-digit Timeout (ms)</label><input type="number" value={ivrForm.ivr_menu_inter_digit_timeout} onChange={e => ivrF('ivr_menu_inter_digit_timeout', parseInt(e.target.value) || 0)} /></div>
                    <div className="um-field"><label>Max Failures</label><input type="number" value={ivrForm.ivr_menu_max_failures} onChange={e => ivrF('ivr_menu_max_failures', parseInt(e.target.value) || 0)} /></div>
                    <div className="um-field"><label>Max Timeouts</label><input type="number" value={ivrForm.ivr_menu_max_timeouts} onChange={e => ivrF('ivr_menu_max_timeouts', parseInt(e.target.value) || 0)} /></div>
                    <div className="um-field"><label>Digit Length</label><input type="number" value={ivrForm.ivr_menu_digit_len} onChange={e => ivrF('ivr_menu_digit_len', parseInt(e.target.value) || 0)} /></div>
                    <div className="um-field"><label>Confirm Attempts</label><input type="number" value={ivrForm.ivr_menu_confirm_attempts} onChange={e => ivrF('ivr_menu_confirm_attempts', parseInt(e.target.value) || 0)} /></div>
                  </div>
                </div>
                <div className="um-sip-section">
                  <div className="um-sip-section-title"><i className="fa-solid fa-right-from-bracket" /> Exit Destination</div>
                  <div className="um-grid-2">
                    <div className="um-field"><label>Exit App</label><input value={ivrForm.ivr_menu_exit_app} onChange={e => ivrF('ivr_menu_exit_app', e.target.value)} placeholder="e.g. transfer" /></div>
                    <div className="um-field"><label>Exit Data</label><input value={ivrForm.ivr_menu_exit_data} onChange={e => ivrF('ivr_menu_exit_data', e.target.value)} placeholder="e.g. 1002 XML fusion.jedapps.com" /></div>
                  </div>
                </div>
                <div className="um-sip-section">
                  <div className="um-sip-section-title"><i className="fa-solid fa-sliders" /> Advanced</div>
                  <div className="um-grid-2">
                    <div className="um-field"><label>Ringback</label><input value={ivrForm.ivr_menu_ringback} onChange={e => ivrF('ivr_menu_ringback', e.target.value)} /></div>
                    <div className="um-field"><label>Caller ID Prefix</label><input value={ivrForm.ivr_menu_cid_prefix} onChange={e => ivrF('ivr_menu_cid_prefix', e.target.value)} /></div>
                    <div className="um-field"><label>PIN Number</label><input value={ivrForm.ivr_menu_pin_number} onChange={e => ivrF('ivr_menu_pin_number', e.target.value)} placeholder="Optional PIN protection" /></div>
                    <div className="um-field"><label>Confirm Key</label><input value={ivrForm.ivr_menu_confirm_key} onChange={e => ivrF('ivr_menu_confirm_key', e.target.value)} placeholder="e.g. #" /></div>
                    <div className="um-field">
                      <label>Language</label>
                      <select value={ivrForm.ivr_menu_language} onChange={e => ivrF('ivr_menu_language', e.target.value)}>
                        <option value="en">English</option><option value="es">Spanish</option><option value="fr">French</option>
                      </select>
                    </div>
                    <div className="um-field"><label>Context</label><input value={ivrForm.ivr_menu_context} onChange={e => ivrF('ivr_menu_context', e.target.value)} /></div>
                  </div>
                </div>
              </>}

              {ivrTab === 'recordings' && <>
                {ivrRecMsg && <div className={`um-sync-msg ${ivrRecMsgOk ? 'um-sync-ok' : 'um-sync-err'}`} style={{ marginBottom: 12 }}><i className={`fa-solid ${ivrRecMsgOk ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} />{ivrRecMsg}</div>}

                <div className="um-sip-section">
                  <div className="um-sip-section-title"><i className="fa-solid fa-cloud-arrow-up" /> Upload Recording</div>
                  <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 10 }}>Upload a WAV, MP3, or OGG file. Files are auto-converted to 8kHz 16-bit mono WAV for FreeSWITCH compatibility.</p>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <label className="um-btn-save" style={{ cursor: 'pointer', opacity: ivrUpLoading ? 0.6 : 1 }}>
                      {ivrUpLoading ? <><i className="fa-solid fa-circle-notch fa-spin" /> Uploading...</> : <><i className="fa-solid fa-upload" /> Choose File</>}
                      <input type="file" accept=".wav,.mp3,.ogg" onChange={handleRecUpload} style={{ display: 'none' }} disabled={ivrUpLoading} />
                    </label>
                  </div>
                </div>

                <div className="um-sip-section">
                  <div className="um-sip-section-title"><i className="fa-solid fa-wand-magic-sparkles" /> Generate Greeting (Text-to-Speech)</div>
                  <div className="um-grid-2">
                    <div className="um-field"><label>Filename</label><input value={ivrTtsName} onChange={e => setIvrTtsName(e.target.value)} placeholder="e.g. greeting_sales" /></div>
                  </div>
                  <div className="um-field"><label>Greeting Text</label><textarea value={ivrTtsText} onChange={e => setIvrTtsText(e.target.value)} rows={3} placeholder="Thank you for calling. Press 1 for Sales. Press 2 for Support..." style={{ width: '100%', resize: 'vertical' }} /></div>
                  <button className="um-btn-save" onClick={handleTtsGenerate} disabled={ivrTtsLoading || !ivrTtsText.trim()} style={{ marginTop: 6 }}>
                    {ivrTtsLoading ? <><i className="fa-solid fa-circle-notch fa-spin" /> Generating...</> : <><i className="fa-solid fa-wand-magic-sparkles" /> Generate</>}
                  </button>
                </div>

                <div className="um-sip-section">
                  <div className="um-sip-section-title"><i className="fa-solid fa-folder-open" /> Available Recordings</div>
                  {ivrRecsLoading && <p style={{ color: 'var(--text-3)', fontSize: 13 }}><i className="fa-solid fa-circle-notch fa-spin" /> Loading...</p>}
                  {!ivrRecsLoading && ivrRecordings.length === 0 && <p style={{ color: 'var(--text-3)', fontSize: 13 }}>No recordings found. Upload or generate one above.</p>}
                  {!ivrRecsLoading && ivrRecordings.length > 0 && (
                    <table className="um-table" style={{ fontSize: 13 }}>
                      <thead><tr><th>Filename</th><th>Size</th><th>Modified</th><th style={{ width: 220, textAlign: 'center' }}>Actions</th></tr></thead>
                      <tbody>
                        {ivrRecordings.map(rec => (
                          <tr key={rec.filename}>
                            <td><i className="fa-solid fa-file-audio" style={{ color: 'var(--accent)', marginRight: 6 }} />{rec.filename}</td>
                            <td>{formatFileSize(rec.size)}</td>
                            <td>{rec.modified}</td>
                            <td style={{ textAlign: 'center' }}>
                              <button className={`um-btn-sm ${ivrPlaying === rec.filename ? 'um-btn-playing' : ''}`} title={ivrPlaying === rec.filename ? 'Stop' : 'Play'} onClick={() => handleRecPlay(rec.filename)} style={{ marginRight: 4 }}><i className={`fa-solid ${ivrPlaying === rec.filename ? 'fa-stop' : 'fa-play'}`} /></button>
                              <button className="um-btn-sm" title="Apply as greeting" onClick={() => applyRecording(rec.path)} style={{ marginRight: 4 }}><i className="fa-solid fa-check" /> Apply</button>
                              <a href={`${REC_API}?action=download&token=ws-fusion-2026-token&filename=${encodeURIComponent(rec.filename)}`} className="um-btn-sm" title="Download" style={{ marginRight: 4 }}><i className="fa-solid fa-download" /></a>
                              <button className="um-btn-sm um-btn-danger" title="Delete" onClick={() => handleRecDelete(rec.filename)}><i className="fa-solid fa-trash" /></button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>}
            </div>
          </div>
        </div>
      )}

      {/* ── Ring Group Add/Edit Modal ── */}
      {rgModal && (
        <div className="um-overlay" onClick={() => setRgModal(false)}>
          <div className="um-modal um-modal-lg" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <i className="fa-solid fa-users" style={{ color: '#22c55e' }} />
                {rgEditId ? 'Edit Ring Group' : 'Add Ring Group'}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button className="um-btn-save" onClick={handleRgSave} disabled={rgSaving}>
                  {rgSaving ? <><i className="fa-solid fa-circle-notch fa-spin" /> Saving...</> : <><i className="fa-solid fa-floppy-disk" /> Save</>}
                </button>
                <button className="um-modal-close" onClick={() => setRgModal(false)}><i className="fa-solid fa-xmark" /></button>
              </div>
            </div>
            <div className="um-modal-body">
              {rgMsg && <div className={`um-sync-msg ${rgMsgOk ? 'um-sync-ok' : 'um-sync-err'}`}><i className={`fa-solid ${rgMsgOk ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} />{rgMsg}</div>}

              <div className="um-grid-2">
                <div className="um-field"><label>Name <span className="um-req">*</span></label><input value={rgForm.ring_group_name} onChange={e => rgF('ring_group_name', e.target.value)} placeholder="e.g. Sales Team" /></div>
                <div className="um-field"><label>Extension <span className="um-req">*</span></label><input value={rgForm.ring_group_extension} onChange={e => rgF('ring_group_extension', e.target.value)} placeholder="e.g. 6000" /></div>
              </div>
              <div className="um-grid-2">
                <div className="um-field">
                  <label>Strategy</label>
                  <select value={rgForm.ring_group_strategy} onChange={e => rgF('ring_group_strategy', e.target.value)}>
                    <option value="simultaneous">Simultaneous (Ring All)</option>
                    <option value="sequence">Sequence</option>
                    <option value="enterprise">Enterprise</option>
                    <option value="rollover">Rollover</option>
                    <option value="random">Random</option>
                  </select>
                </div>
                <div className="um-field"><label>Call Timeout (seconds)</label><input type="number" value={rgForm.ring_group_call_timeout} onChange={e => rgF('ring_group_call_timeout', parseInt(e.target.value) || 0)} /></div>
              </div>
              <div className="um-grid-2">
                <div className="um-field"><label>Greeting</label><input value={rgForm.ring_group_greeting} onChange={e => rgF('ring_group_greeting', e.target.value)} placeholder="Optional greeting file" /></div>
                <div className="um-field"><label>Ringback</label><input value={rgForm.ring_group_ringback} onChange={e => rgF('ring_group_ringback', e.target.value)} placeholder="Ringback tone" /></div>
              </div>
              <div className="um-field"><label>Description</label><input value={rgForm.ring_group_description} onChange={e => rgF('ring_group_description', e.target.value)} placeholder="Optional description" /></div>

              <div className="um-toggles">
                <ToggleRow icon="fa-circle-check" label="Enabled" value={rgForm.ring_group_enabled} onChange={v => rgF('ring_group_enabled', v)} />
                <ToggleRow icon="fa-forward" label="Call Forward" value={rgForm.ring_group_forward_enabled} onChange={v => rgF('ring_group_forward_enabled', v)} />
                <ToggleRow icon="fa-phone-missed" label="Call Screening" value={rgForm.ring_group_call_screen_enabled} onChange={v => rgF('ring_group_call_screen_enabled', v)} />
                <ToggleRow icon="fa-person-walking" label="Follow Me" value={rgForm.ring_group_follow_me_enabled} onChange={v => rgF('ring_group_follow_me_enabled', v)} />
              </div>

              {rgForm.ring_group_forward_enabled && (
                <div className="um-field"><label>Forward Destination</label><input value={rgForm.ring_group_forward_destination} onChange={e => rgF('ring_group_forward_destination', e.target.value)} placeholder="e.g. 1002 or external number" /></div>
              )}

              {/* Timeout Destination */}
              <div className="um-sip-section">
                <div className="um-sip-section-title"><i className="fa-solid fa-hourglass-half" /> Timeout Destination</div>
                <div className="um-grid-2">
                  <div className="um-field"><label>Timeout App</label>
                    <select value={rgForm.ring_group_timeout_app} onChange={e => rgF('ring_group_timeout_app', e.target.value)}>
                      <option value="">-- None --</option>
                      <option value="transfer">Transfer</option>
                      <option value="voicemail">Voicemail</option>
                      <option value="hangup">Hangup</option>
                    </select>
                  </div>
                  <div className="um-field"><label>Timeout Data</label><input value={rgForm.ring_group_timeout_data} onChange={e => rgF('ring_group_timeout_data', e.target.value)} placeholder={rgForm.ring_group_timeout_app === 'transfer' ? 'e.g. 1002 XML fusion.jedapps.com' : rgForm.ring_group_timeout_app === 'voicemail' ? 'e.g. default fusion.jedapps.com 1002' : ''} disabled={!rgForm.ring_group_timeout_app || rgForm.ring_group_timeout_app === 'hangup'} /></div>
                </div>
              </div>

              {/* Destinations / Members */}
              <div className="um-sip-section">
                <div className="um-sip-section-title"><i className="fa-solid fa-user-group" /> Members</div>
                <div className="um-member-table">
                  <div className="um-member-header">
                    <span style={{ width: 70 }}>Ext</span>
                    <span style={{ flex: 1 }}>Name</span>
                    <span style={{ width: 70, textAlign: 'center' }}>Delay</span>
                    <span style={{ width: 70, textAlign: 'center' }}>Timeout</span>
                    <span style={{ width: 120, textAlign: 'center' }}>Actions</span>
                  </div>
                  {rgForm.destinations.length === 0 && <div className="um-fd-empty" style={{ padding: '16px 12px' }}><i className="fa-solid fa-user-group" /> No members added yet.</div>}
                  {rgForm.destinations.map((d, i) => {
                    const ext = chExtensions.find(e => e.extension === d.destination_number)
                    return (
                      <div key={i} className="um-member-row">
                        <span style={{ width: 70, fontWeight: 600, fontSize: 13 }}>{d.destination_number || '—'}</span>
                        <span style={{ flex: 1, fontSize: 13 }}>{ext ? (ext.effective_caller_id_name || ext.description || '') : ''}</span>
                        <span style={{ width: 70 }}><input type="number" value={d.destination_delay} onChange={e => rgDestUpdate(i, 'destination_delay', parseInt(e.target.value) || 0)} style={{ width: '100%', textAlign: 'center' }} /></span>
                        <span style={{ width: 70 }}><input type="number" value={d.destination_timeout} onChange={e => rgDestUpdate(i, 'destination_timeout', parseInt(e.target.value) || 0)} style={{ width: '100%', textAlign: 'center' }} /></span>
                        <span className="um-member-actions">
                          <button className="um-mbtn" onClick={() => rgDestMove(i, -1)} disabled={i === 0} title="Move up"><i className="fa-solid fa-arrow-up" /></button>
                          <button className="um-mbtn" onClick={() => rgDestMove(i, 1)} disabled={i === rgForm.destinations.length - 1} title="Move down"><i className="fa-solid fa-arrow-down" /></button>
                          <button className="um-mbtn um-mbtn-del" onClick={() => rgDestRemove(i)} title="Remove"><i className="fa-solid fa-xmark" /></button>
                        </span>
                      </div>
                    )
                  })}
                  <div className="um-member-add" style={{ position: 'relative' }}>
                    <div style={{ flex: 1, position: 'relative' }}>
                      <input
                        type="text"
                        placeholder="Search extension to add..."
                        value={rgSearch}
                        onChange={e => { setRgSearch(e.target.value); setRgSearchOpen(true) }}
                        onFocus={() => setRgSearchOpen(true)}
                        onBlur={() => setTimeout(() => setRgSearchOpen(false), 150)}
                        style={{ width: '100%' }}
                      />
                      {rgSearchOpen && (() => {
                        const q = rgSearch.toLowerCase()
                        const filtered = chExtensions
                          .filter(e => !rgForm.destinations.some(d => d.destination_number === e.extension))
                          .filter(e => !q || e.extension.includes(q) || (e.effective_caller_id_name || '').toLowerCase().includes(q) || (e.description || '').toLowerCase().includes(q))
                        return filtered.length > 0 ? (
                          <div className="um-search-results">
                            {filtered.map(ext => (
                              <div key={ext.extension} className="um-search-item" onMouseDown={() => {
                                setRgForm(prev => ({ ...prev, destinations: [...prev.destinations, {
                                  destination_number: ext.extension, destination_delay: 0, destination_timeout: 30,
                                  destination_prompt: 0, destination_enabled: true, destination_description: '',
                                }] }))
                                setRgSearch(''); setRgSearchOpen(false)
                              }}>
                                <span className="um-search-ext">{ext.extension}</span>
                                <span className="um-search-name">{ext.effective_caller_id_name || ext.description || ''}</span>
                              </div>
                            ))}
                          </div>
                        ) : null
                      })()}
                    </div>
                  </div>
                </div>
              </div>

              {/* Caller ID */}
              <div className="um-sip-section">
                <div className="um-sip-section-title"><i className="fa-solid fa-id-card" /> Caller ID</div>
                <div className="um-grid-2">
                  <div className="um-field"><label>CID Name Prefix</label><input value={rgForm.ring_group_cid_name_prefix} onChange={e => rgF('ring_group_cid_name_prefix', e.target.value)} /></div>
                  <div className="um-field"><label>CID Number Prefix</label><input value={rgForm.ring_group_cid_number_prefix} onChange={e => rgF('ring_group_cid_number_prefix', e.target.value)} /></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Queue Add/Edit Modal ── */}
      {queueModal && (
        <div className="um-overlay" onClick={() => setQueueModal(false)}>
          <div className="um-modal um-modal-lg" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <i className="fa-solid fa-layer-group" style={{ color: '#f59e0b' }} />
                {queueEditId ? 'Edit Queue' : 'Add Queue'}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button className="um-btn-save" onClick={handleQueueSave} disabled={queueSaving}>
                  {queueSaving ? <><i className="fa-solid fa-circle-notch fa-spin" /> Saving...</> : <><i className="fa-solid fa-floppy-disk" /> Save</>}
                </button>
                <button className="um-modal-close" onClick={() => setQueueModal(false)}><i className="fa-solid fa-xmark" /></button>
              </div>
            </div>
            <div className="um-modal-body">
              {queueMsg && <div className={`um-sync-msg ${queueMsgOk ? 'um-sync-ok' : 'um-sync-err'}`}><i className={`fa-solid ${queueMsgOk ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} />{queueMsg}</div>}

              <div className="um-grid-2">
                <div className="um-field"><label>Name <span className="um-req">*</span></label><input value={queueForm.queue_name} onChange={e => qF('queue_name', e.target.value)} placeholder="e.g. Support Queue" /></div>
                <div className="um-field"><label>Extension <span className="um-req">*</span></label><input value={queueForm.queue_extension} onChange={e => qF('queue_extension', e.target.value)} placeholder="e.g. 8003" /></div>
              </div>
              <div className="um-grid-2">
                <div className="um-field">
                  <label>Strategy</label>
                  <select value={queueForm.queue_strategy} onChange={e => qF('queue_strategy', e.target.value)}>
                    <option value="ring-all">Ring All</option>
                    <option value="longest-idle-agent">Longest Idle Agent</option>
                    <option value="round-robin">Round Robin</option>
                    <option value="top-down">Top Down</option>
                    <option value="agent-with-least-talk-time">Least Talk Time</option>
                    <option value="agent-with-fewest-calls">Fewest Calls</option>
                    <option value="sequentially-by-agent-order">Sequential by Agent Order</option>
                    <option value="random">Random</option>
                  </select>
                </div>
                <div className="um-field"><label>Max Calls (Limit)</label><input value={queueForm.queue_limit} onChange={e => qF('queue_limit', e.target.value)} /></div>
              </div>
              <div className="um-grid-2">
                <div className="um-field"><label>Music on Hold</label><input value={queueForm.queue_moh_sound} onChange={e => qF('queue_moh_sound', e.target.value)} /></div>
                <div className="um-field"><label>Greeting</label><input value={queueForm.queue_greeting} onChange={e => qF('queue_greeting', e.target.value)} placeholder="Greeting file" /></div>
              </div>
              <div className="um-grid-2">
                <div className="um-field"><label>Max Wait Time (s)</label><input type="number" value={queueForm.queue_max_wait_time} onChange={e => qF('queue_max_wait_time', parseInt(e.target.value) || 0)} /></div>
                <div className="um-field"><label>Max Wait (No Agent) (s)</label><input type="number" value={queueForm.queue_max_wait_time_with_no_agent} onChange={e => qF('queue_max_wait_time_with_no_agent', parseInt(e.target.value) || 0)} /></div>
              </div>
              <div className="um-field"><label>Description</label><input value={queueForm.queue_description} onChange={e => qF('queue_description', e.target.value)} placeholder="Optional description" /></div>

              <div className="um-sip-section">
                <div className="um-sip-section-title"><i className="fa-solid fa-sliders" /> Timeouts & Abandonment</div>
                <div className="um-grid-2">
                  <div className="um-field"><label>Timeout Action</label>
                    <select value={queueForm.queue_timeout_action.split(':')[0] || ''} onChange={e => {
                      const app = e.target.value
                      if (!app || app === 'hangup') qF('queue_timeout_action', app)
                      else qF('queue_timeout_action', app + ':')
                    }}>
                      <option value="">-- None --</option>
                      <option value="transfer">Transfer</option>
                      <option value="voicemail">Voicemail</option>
                      <option value="hangup">Hangup</option>
                    </select>
                  </div>
                  <div className="um-field"><label>Timeout Data</label><input value={queueForm.queue_timeout_action.includes(':') ? queueForm.queue_timeout_action.split(':').slice(1).join(':') : ''} onChange={e => {
                    const app = queueForm.queue_timeout_action.split(':')[0] || ''
                    qF('queue_timeout_action', app + ':' + e.target.value)
                  }} placeholder={queueForm.queue_timeout_action.startsWith('transfer') ? 'e.g. 1002 XML fusion.jedapps.com' : queueForm.queue_timeout_action.startsWith('voicemail') ? 'e.g. default fusion.jedapps.com 1002' : ''} disabled={!queueForm.queue_timeout_action || queueForm.queue_timeout_action === 'hangup'} /></div>
                  <div className="um-field"><label>Discard Abandoned After (s)</label><input type="number" value={queueForm.queue_discard_abandoned_after} onChange={e => qF('queue_discard_abandoned_after', parseInt(e.target.value) || 0)} /></div>
                </div>
                <div className="um-toggles" style={{ marginTop: 10 }}>
                  <ToggleRow icon="fa-rotate" label="Resume Abandoned Calls" value={queueForm.queue_abandoned_resume_allowed} onChange={v => qF('queue_abandoned_resume_allowed', v)} />
                  <ToggleRow icon="fa-layer-group" label="Apply Tier Rules" value={queueForm.queue_tier_rules_apply} onChange={v => qF('queue_tier_rules_apply', v)} />
                </div>
              </div>

              {queueForm.queue_tier_rules_apply && (
                <div className="um-sip-section">
                  <div className="um-sip-section-title"><i className="fa-solid fa-layer-group" /> Tier Rules</div>
                  <div className="um-grid-2">
                    <div className="um-field"><label>Tier Wait Second</label><input type="number" value={queueForm.queue_tier_rule_wait_second} onChange={e => qF('queue_tier_rule_wait_second', parseInt(e.target.value) || 0)} /></div>
                  </div>
                  <div className="um-toggles" style={{ marginTop: 10 }}>
                    <ToggleRow icon="fa-forward-fast" label="No Agent = No Wait" value={queueForm.queue_tier_rule_no_agent_no_wait} onChange={v => qF('queue_tier_rule_no_agent_no_wait', v)} />
                    <ToggleRow icon="fa-multiply" label="Multiply Wait by Level" value={queueForm.queue_tier_rule_wait_multiply_level} onChange={v => qF('queue_tier_rule_wait_multiply_level', v)} />
                  </div>
                </div>
              )}

              {/* Caller ID */}
              <div className="um-sip-section">
                <div className="um-sip-section-title"><i className="fa-solid fa-id-card" /> Caller ID</div>
                <div className="um-grid-2">
                  <div className="um-field"><label>CID Prefix</label><input value={queueForm.queue_cid_prefix} onChange={e => qF('queue_cid_prefix', e.target.value)} /></div>
                  <div className="um-field"><label>Email Address</label><input value={queueForm.queue_email_address} onChange={e => qF('queue_email_address', e.target.value)} placeholder="Queue reports email" /></div>
                </div>
              </div>

              {/* Announcements */}
              <div className="um-sip-section">
                <div className="um-sip-section-title"><i className="fa-solid fa-bullhorn" /> Announcements</div>
                <div className="um-grid-2">
                  <div className="um-field"><label>Announce Position</label><input value={queueForm.queue_announce_position} onChange={e => qF('queue_announce_position', e.target.value)} /></div>
                  <div className="um-field"><label>Announce Frequency (s)</label><input type="number" value={queueForm.queue_announce_frequency} onChange={e => qF('queue_announce_frequency', parseInt(e.target.value) || 0)} /></div>
                </div>
                <div className="um-field" style={{ marginTop: 8 }}><label>Exit Keys (DTMF)</label><input value={queueForm.queue_cc_exit_keys} onChange={e => qF('queue_cc_exit_keys', e.target.value)} placeholder="e.g. # or *" /></div>
              </div>

              {/* Agent Tiers */}
              <div className="um-sip-section">
                <div className="um-sip-section-title"><i className="fa-solid fa-headset" /> Agent Assignments</div>
                <div className="um-member-table">
                  <div className="um-member-header">
                    <span style={{ width: 70 }}>Ext</span>
                    <span style={{ flex: 1 }}>Agent Name</span>
                    <span style={{ width: 60, textAlign: 'center' }}>Level</span>
                    <span style={{ width: 60, textAlign: 'center' }}>Pos</span>
                    <span style={{ width: 120, textAlign: 'center' }}>Actions</span>
                  </div>
                  {queueForm.tiers.length === 0 && <div className="um-fd-empty" style={{ padding: '16px 12px' }}><i className="fa-solid fa-headset" /> No agents assigned yet.</div>}
                  {queueForm.tiers.map((t, i) => {
                    const ag = chAgents.find(a => a.call_center_agent_uuid === t.call_center_agent_uuid)
                    const agExt = ag ? (ag.agent_contact || '').replace(/^user\//, '').replace(/@.*$/, '') : ''
                    const agName = ag ? ag.agent_name.replace(/@.*$/, '') : (t.agent_name || '').replace(/@.*$/, '')
                    return (
                      <div key={i} className="um-member-row">
                        <span style={{ width: 70, fontWeight: 600, fontSize: 13 }}>{agExt || '—'}</span>
                        <span style={{ flex: 1, fontSize: 13 }}>{agName}</span>
                        <span style={{ width: 60 }}><input type="number" value={t.tier_level} onChange={e => qTierUpdate(i, 'tier_level', parseInt(e.target.value) || 1)} min={1} style={{ width: '100%', textAlign: 'center' }} /></span>
                        <span style={{ width: 60 }}><input type="number" value={t.tier_position} onChange={e => qTierUpdate(i, 'tier_position', parseInt(e.target.value) || 1)} min={1} style={{ width: '100%', textAlign: 'center' }} /></span>
                        <span className="um-member-actions">
                          <button className="um-mbtn" onClick={() => qTierMove(i, -1)} disabled={i === 0} title="Move up"><i className="fa-solid fa-arrow-up" /></button>
                          <button className="um-mbtn" onClick={() => qTierMove(i, 1)} disabled={i === queueForm.tiers.length - 1} title="Move down"><i className="fa-solid fa-arrow-down" /></button>
                          <button className="um-mbtn um-mbtn-del" onClick={() => qTierRemove(i)} title="Remove"><i className="fa-solid fa-xmark" /></button>
                        </span>
                      </div>
                    )
                  })}
                  <div className="um-member-add" style={{ position: 'relative' }}>
                    <div style={{ flex: 1, position: 'relative' }}>
                      <input
                        type="text"
                        placeholder="Search agent to add..."
                        value={qSearch}
                        onChange={e => { setQSearch(e.target.value); setQSearchOpen(true) }}
                        onFocus={() => setQSearchOpen(true)}
                        onBlur={() => setTimeout(() => setQSearchOpen(false), 150)}
                        style={{ width: '100%' }}
                      />
                      {qSearchOpen && (() => {
                        const q = qSearch.toLowerCase()
                        const filtered = chAgents
                          .filter(a => !queueForm.tiers.some(t => t.call_center_agent_uuid === a.call_center_agent_uuid))
                          .filter(a => {
                            if (!q) return true
                            const ext = (a.agent_contact || '').replace(/^user\//, '').replace(/@.*$/, '')
                            const name = (a.agent_name || '').replace(/@.*$/, '').toLowerCase()
                            return ext.includes(q) || name.includes(q)
                          })
                        return filtered.length > 0 ? (
                          <div className="um-search-results">
                            {filtered.map(a => {
                              const ext = (a.agent_contact || '').replace(/^user\//, '').replace(/@.*$/, '')
                              return (
                                <div key={a.call_center_agent_uuid} className="um-search-item" onMouseDown={() => {
                                  setQueueForm(prev => ({ ...prev, tiers: [...prev.tiers, {
                                    call_center_agent_uuid: a.call_center_agent_uuid, agent_name: a.agent_name, tier_level: 1, tier_position: prev.tiers.length + 1,
                                  }] }))
                                  setQSearch(''); setQSearchOpen(false)
                                }}>
                                  <span className="um-search-ext">{ext}</span>
                                  <span className="um-search-name">{a.agent_name.replace(/@.*$/, '')}</span>
                                </div>
                              )
                            })}
                          </div>
                        ) : null
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Trunk delete confirm */}
      {trunkDel && (
        <div className="um-overlay" onClick={() => setTrunkDel(null)}>
          <div className="um-modal um-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span>Delete SIP Trunk</span>
              <button className="um-modal-close" onClick={() => setTrunkDel(null)}><i className="fa-solid fa-xmark" /></button>
            </div>
            <div className="um-modal-body">
              <p>Delete gateway <b>{trunks.find(g => g.gateway_uuid === trunkDel)?.gateway}</b>? This will remove it from FreeSWITCH.</p>
            </div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setTrunkDel(null)}>Cancel</button>
              <button className="um-btn-danger" onClick={() => handleTrunkDelete(trunkDel)}>
                <i className="fa-solid fa-trash" /> Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trunk add/edit modal — 3CX-style tabbed layout */}
      {trunkModal && (
        <div className="um-overlay" onClick={() => setTrunkModal(false)}>
          <div className="um-modal um-modal-lg" onClick={e => e.stopPropagation()}>
            {/* Header with save button */}
            <div className="um-modal-head">
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <i className="fa-solid fa-tower-cell" style={{ color: 'var(--accent)' }} />
                {trunkEditId ? 'Edit Trunk' : 'Add Trunk'}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button className="um-btn-save" onClick={handleTrunkSave} disabled={trunkSaving}>
                  {trunkSaving
                    ? <><i className="fa-solid fa-circle-notch fa-spin" /> Saving...</>
                    : <><i className="fa-solid fa-floppy-disk" /> Save</>}
                </button>
                <button className="um-modal-close" onClick={() => setTrunkModal(false)}><i className="fa-solid fa-xmark" /></button>
              </div>
            </div>

            {/* Tab bar */}
            <div className="um-trunk-tabs">
              <button className={`um-trunk-tab${trunkTab === 'general' ? ' um-trunk-tab-active' : ''}`} onClick={() => setTrunkTab('general')}>General</button>
              <button className={`um-trunk-tab${trunkTab === 'did' ? ' um-trunk-tab-active' : ''}`} onClick={() => setTrunkTab('did')}>DID Numbers</button>
              <button className={`um-trunk-tab${trunkTab === 'options' ? ' um-trunk-tab-active' : ''}`} onClick={() => setTrunkTab('options')}>Options</button>
              <button className={`um-trunk-tab${trunkTab === 'whitelist' ? ' um-trunk-tab-active' : ''}`} onClick={() => { setTrunkTab('whitelist'); fetchAclNodes() }}>IP Whitelist</button>
            </div>

            <div className="um-modal-body">

              {/* ── GENERAL TAB ─────────────────────────────────────── */}
              {trunkTab === 'general' && (
                <>
                  {/* Name & Profile */}
                  <div className="um-grid-2">
                    <div className="um-field">
                      <label>Name <span className="um-req">*</span></label>
                      <input type="text" value={trunkForm.gateway} onChange={e => tf('gateway', e.target.value)} placeholder="e.g. CallCentric" autoFocus />
                    </div>
                    <div className="um-field">
                      <label>SIP Profile</label>
                      <select value={trunkForm.profile} onChange={e => tf('profile', e.target.value)}>
                        {profiles.map(p => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </div>
                  </div>

                  {/* Toggles row */}
                  <div className="um-toggles">
                    <ToggleRow icon="fa-right-to-bracket" label="Register with provider" value={trunkForm.register} onChange={v => tf('register', v)} />
                    <ToggleRow icon="fa-circle-check" label="Trunk Enabled" value={trunkForm.enabled} onChange={v => tf('enabled', v)} />
                  </div>

                  {/* Account Details */}
                  <div className="um-sip-section">
                    <div className="um-sip-section-title"><i className="fa-solid fa-key" /> Account Details</div>
                    <div className="um-field">
                      <label>Main Trunk Number</label>
                      <input type="text" value={trunkForm.main_number} onChange={e => tf('main_number', e.target.value)} placeholder="e.g. 17775551234" />
                    </div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Authentication ID (SIP User ID) <span className="um-req">*</span></label>
                        <input type="text" value={trunkForm.username} onChange={e => tf('username', e.target.value)} placeholder="e.g. 17775551234" />
                      </div>
                      <div className="um-field">
                        <label>Authentication Password <span className="um-req">*</span></label>
                        <div className="um-pwd-input-wrap">
                          <input
                            type={trunkShowPwd ? 'text' : 'password'}
                            value={trunkForm.password}
                            onChange={e => tf('password', e.target.value)}
                            placeholder="SIP auth password"
                          />
                          <button type="button" className="um-pwd-eye" onClick={() => setTrunkShowPwd(v => !v)}>
                            <i className={`fa-solid ${trunkShowPwd ? 'fa-eye-slash' : 'fa-eye'}`} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Server Details */}
                  <div className="um-sip-section">
                    <div className="um-sip-section-title"><i className="fa-solid fa-server" /> Server Details</div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Registrar/Server <span className="um-req">*</span></label>
                        <input type="text" value={trunkForm.proxy} onChange={e => tf('proxy', e.target.value)} placeholder="e.g. sip.callcentric.net" />
                      </div>
                      <div className="um-field">
                        <label>Port</label>
                        <input type="text" value={trunkForm.port} onChange={e => tf('port', e.target.value)} placeholder="0 = Auto discovery" />
                      </div>
                    </div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Transport</label>
                        <select value={trunkForm.register_transport} onChange={e => tf('register_transport', e.target.value)}>
                          <option value="udp">UDP</option>
                          <option value="tcp">TCP</option>
                          <option value="tls">TLS</option>
                        </select>
                      </div>
                      <div className="um-field">
                        <label>Outbound Proxy</label>
                        <input type="text" value={trunkForm.outbound_proxy} onChange={e => tf('outbound_proxy', e.target.value)} placeholder="Optional outbound proxy" />
                      </div>
                    </div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Expire Seconds</label>
                        <input type="number" value={trunkForm.expire_seconds} onChange={e => tf('expire_seconds', parseInt(e.target.value) || 800)} />
                      </div>
                      <div className="um-field">
                        <label>Retry Seconds</label>
                        <input type="number" value={trunkForm.retry_seconds} onChange={e => tf('retry_seconds', parseInt(e.target.value) || 30)} />
                      </div>
                    </div>
                  </div>

                  {/* Description */}
                  <div className="um-field">
                    <label>Description</label>
                    <input type="text" value={trunkForm.description} onChange={e => tf('description', e.target.value)} placeholder="Optional description" />
                  </div>
                </>
              )}

              {/* ── DID NUMBERS TAB ─────────────────────────────────── */}
              {trunkTab === 'did' && (
                <>
                  <div className="um-sip-section">
                    <div className="um-sip-section-title"><i className="fa-solid fa-hashtag" /> DID Numbers</div>
                    <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 12 }}>
                      Enter DID/DDI numbers assigned to this trunk. One number per line or comma-separated.
                      These numbers will be routed to the inbound context for call routing.
                    </p>
                    <div className="um-field">
                      <label>DID Numbers</label>
                      <textarea
                        className="um-trunk-textarea"
                        value={trunkForm.did_numbers}
                        onChange={e => tf('did_numbers', e.target.value)}
                        placeholder={"e.g.\n17775551234\n17775551235\n17775551236"}
                        rows={6}
                      />
                    </div>
                    <div className="um-sip-hint">
                      <i className="fa-solid fa-circle-info" />
                      The first DID number will be used as the gateway extension for inbound routing in FreeSWITCH.
                    </div>
                  </div>
                </>
              )}

              {/* ── OPTIONS TAB ─────────────────────────────────────── */}
              {trunkTab === 'options' && (
                <>
                  {/* Configuration */}
                  <div className="um-sip-section">
                    <div className="um-sip-section-title"><i className="fa-solid fa-sliders" /> Configuration</div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Context</label>
                        <select value={trunkForm.context} onChange={e => tf('context', e.target.value)}>
                          <option value="public">Public</option>
                          <option value="default">Default</option>
                        </select>
                      </div>
                      <div className="um-field">
                        <label>Number of Simultaneous Calls</label>
                        <input type="number" value={trunkForm.channels} onChange={e => tf('channels', e.target.value)} placeholder="e.g. 10" />
                      </div>
                    </div>
                    <div className="um-toggles" style={{ marginTop: 10 }}>
                      <ToggleRow icon="fa-arrow-right-to-bracket" label="Allow inbound calls" value={trunkForm.allow_inbound} onChange={v => tf('allow_inbound', v)} />
                      <ToggleRow icon="fa-arrow-right-from-bracket" label="Allow outbound calls" value={trunkForm.allow_outbound} onChange={v => tf('allow_outbound', v)} />
                    </div>
                  </div>

                  {/* Caller ID Control */}
                  <div className="um-sip-section">
                    <div className="um-sip-section-title"><i className="fa-solid fa-id-card" /> Caller ID Control</div>
                    <div className="um-field">
                      <label>Default Outbound Caller ID</label>
                      <input type="text" value={trunkForm.outbound_caller_id} onChange={e => tf('outbound_caller_id', e.target.value)} placeholder="e.g. 17775551234" />
                    </div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>From: Display Name</label>
                        <select value={trunkForm.sip_cid_type} onChange={e => tf('sip_cid_type', e.target.value)}>
                          <option value="">Default (From header)</option>
                          <option value="none">None</option>
                          <option value="pid">P-Asserted-Identity</option>
                          <option value="rpid">Remote-Party-ID</option>
                        </select>
                      </div>
                      <div className="um-field">
                        <label>From Domain</label>
                        <input type="text" value={trunkForm.from_domain} onChange={e => tf('from_domain', e.target.value)} placeholder="e.g. sip.callcentric.net" />
                      </div>
                    </div>
                    <div className="um-toggles" style={{ marginTop: 10 }}>
                      <ToggleRow icon="fa-right-left" label="Caller ID in From header" value={trunkForm.caller_id_in_from} onChange={v => tf('caller_id_in_from', v)} />
                    </div>
                  </div>

                  {/* Advanced */}
                  <div className="um-sip-section">
                    <div className="um-sip-section-title"><i className="fa-solid fa-gear" /> Advanced</div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Auth Username</label>
                        <input type="text" value={trunkForm.auth_username} onChange={e => tf('auth_username', e.target.value)} placeholder="If different from Auth ID" />
                      </div>
                      <div className="um-field">
                        <label>Realm</label>
                        <input type="text" value={trunkForm.realm} onChange={e => tf('realm', e.target.value)} placeholder="SIP realm" />
                      </div>
                    </div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Register Proxy</label>
                        <input type="text" value={trunkForm.register_proxy} onChange={e => tf('register_proxy', e.target.value)} placeholder="Separate proxy for REGISTER" />
                      </div>
                      <div className="um-field">
                        <label>Codec Preferences</label>
                        <input type="text" value={trunkForm.codec_prefs} onChange={e => tf('codec_prefs', e.target.value)} placeholder="e.g. PCMU,PCMA,G722" />
                      </div>
                    </div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Ping Interval (ms)</label>
                        <input type="number" value={trunkForm.ping} onChange={e => tf('ping', e.target.value)} placeholder="SIP ping interval" />
                      </div>
                      <div className="um-field">
                        <label>Hostname</label>
                        <input type="text" value={trunkForm.hostname} onChange={e => tf('hostname', e.target.value)} placeholder="Hostname override" />
                      </div>
                    </div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Extension in Contact</label>
                        <select value={trunkForm.extension_in_contact} onChange={e => tf('extension_in_contact', e.target.value)}>
                          <option value="">Default</option>
                          <option value="true">True</option>
                          <option value="false">False</option>
                        </select>
                      </div>
                      <div className="um-field">
                        <label>From User</label>
                        <input type="text" value={trunkForm.from_user} onChange={e => tf('from_user', e.target.value)} placeholder="Override From user" />
                      </div>
                    </div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Contact Params</label>
                        <input type="text" value={trunkForm.contact_params} onChange={e => tf('contact_params', e.target.value)} placeholder="Additional contact parameters" />
                      </div>
                      <div className="um-field">
                        <label>Ping Min / Max</label>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <input type="text" value={trunkForm.ping_min} onChange={e => tf('ping_min', e.target.value)} placeholder="Min" style={{ flex: 1 }} />
                          <input type="text" value={trunkForm.ping_max} onChange={e => tf('ping_max', e.target.value)} placeholder="Max" style={{ flex: 1 }} />
                        </div>
                      </div>
                    </div>
                    <div className="um-toggles" style={{ marginTop: 8 }}>
                      <ToggleRow icon="fa-fingerprint" label="Distinct To (unique To header)" value={trunkForm.distinct_to} onChange={v => tf('distinct_to', v)} />
                      <ToggleRow icon="fa-address-book" label="Contact in Ping" value={trunkForm.contact_in_ping} onChange={v => tf('contact_in_ping', v)} />
                      <ToggleRow icon="fa-volume-xmark" label="Suppress Comfort Noise (CNG)" value={trunkForm.supress_cng} onChange={v => tf('supress_cng', v)} />
                    </div>
                  </div>
                </>
              )}

              {/* ── IP WHITELIST TAB ──────────────────────────────────── */}
              {trunkTab === 'whitelist' && (
                <>
                  <div className="um-sip-section">
                    <div className="um-sip-section-title"><i className="fa-solid fa-shield-halved" /> IP Whitelist (Providers ACL)</div>
                    <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 12 }}>
                      Whitelist IP addresses for SIP trunk providers. Whitelisted IPs can send inbound calls without SIP authentication.
                      FreeSWITCH ACL is reloaded automatically after changes.
                    </p>

                    {/* Add form */}
                    <div className="um-grid-2" style={{ marginBottom: 12 }}>
                      <div className="um-field">
                        <label>IP Address or CIDR</label>
                        <input
                          type="text"
                          value={aclForm.cidr}
                          onChange={e => setAclForm(f => ({ ...f, cidr: e.target.value }))}
                          placeholder="e.g. 199.87.144.0/24 or 203.0.113.5"
                          onKeyDown={e => { if (e.key === 'Enter') handleAclAdd() }}
                        />
                      </div>
                      <div className="um-field">
                        <label>Description</label>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <input
                            type="text"
                            value={aclForm.description}
                            onChange={e => setAclForm(f => ({ ...f, description: e.target.value }))}
                            placeholder="e.g. Callcentric SIP servers"
                            onKeyDown={e => { if (e.key === 'Enter') handleAclAdd() }}
                            style={{ flex: 1 }}
                          />
                          <button className="um-btn um-btn-primary" onClick={handleAclAdd} style={{ whiteSpace: 'nowrap' }}>
                            <i className="fa-solid fa-plus" /> Add
                          </button>
                        </div>
                      </div>
                    </div>

                    {aclMsg && (
                      <div className={`um-sync-msg ${aclMsgOk ? 'um-sync-ok' : 'um-sync-err'}`} style={{ marginBottom: 12 }}>
                        <i className={`fa-solid ${aclMsgOk ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} />
                        {aclMsg}
                      </div>
                    )}

                    {/* Whitelist table */}
                    {aclLoading ? (
                      <div className="um-empty"><i className="fa-solid fa-spinner fa-spin" /> Loading...</div>
                    ) : aclNodes.length === 0 ? (
                      <div className="um-empty">
                        <i className="fa-solid fa-shield-halved" />
                        <span>No whitelisted IPs. Add provider IPs above to allow unauthenticated inbound calls.</span>
                      </div>
                    ) : (
                      <table className="um-table">
                        <thead>
                          <tr>
                            <th>IP / CIDR</th>
                            <th>Type</th>
                            <th>Description</th>
                            <th style={{ width: 60 }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {aclNodes.map(n => (
                            <tr key={n.access_control_node_uuid}>
                              <td><code style={{ fontSize: 13 }}>{n.node_cidr}</code></td>
                              <td><span className="um-badge um-badge-green">{n.node_type || 'allow'}</span></td>
                              <td>{n.node_description || '-'}</td>
                              <td>
                                {aclDelConfirm === n.access_control_node_uuid ? (
                                  <div style={{ display: 'flex', gap: 4 }}>
                                    <button className="um-btn-icon um-btn-danger" onClick={() => handleAclDelete(n.access_control_node_uuid)} title="Confirm delete">
                                      <i className="fa-solid fa-check" />
                                    </button>
                                    <button className="um-btn-icon" onClick={() => setAclDelConfirm(null)} title="Cancel">
                                      <i className="fa-solid fa-xmark" />
                                    </button>
                                  </div>
                                ) : (
                                  <button className="um-btn-icon um-btn-danger" onClick={() => setAclDelConfirm(n.access_control_node_uuid)} title="Remove IP">
                                    <i className="fa-solid fa-trash" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    <div className="um-sip-hint" style={{ marginTop: 12 }}>
                      <i className="fa-solid fa-circle-info" />
                      These IPs are added to the FreeSWITCH <b>providers</b> ACL. The external SIP profile uses this ACL to allow inbound calls without requiring SIP digest authentication.
                    </div>
                  </div>
                </>
              )}

              {trunkMsg && (
                <div className={`um-sync-msg ${trunkMsgOk ? 'um-sync-ok' : 'um-sync-err'}`}>
                  <i className={`fa-solid ${trunkMsgOk ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} />
                  {trunkMsg}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {delConfirm && (
        <div className="um-overlay" onClick={() => setDelConfirm(null)}>
          <div className="um-modal um-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span>Delete User</span>
              <button className="um-modal-close" onClick={() => setDelConfirm(null)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="um-modal-body">
              {(() => {
                const u = users.find(x => x.id === delConfirm)
                return (
                  <>
                    <p>Delete <b>{u?.name}</b> (<span style={{ color: 'var(--text-3)', fontSize: 12 }}>{u?.email}</span>)? This cannot be undone.</p>
                    {u?.sync_fusion && (
                      <div className="um-sync-msg um-sync-err" style={{ marginTop: 12 }}>
                        <i className="fa-solid fa-triangle-exclamation" />
                        This account is synced — it will also be deleted from FusionPBX.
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

      {/* Kick user confirm */}
      {kickConfirm && (
        <div className="um-overlay" onClick={() => setKickConfirm(null)}>
          <div className="um-modal um-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span><i className="fa-solid fa-plug-circle-xmark" style={{ marginRight: 8, color: '#f97316' }} />Kick User</span>
              <button className="um-modal-close" onClick={() => setKickConfirm(null)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="um-modal-body">
              <p>Kick <b>{kickConfirm.name}</b> (<span style={{ color: 'var(--text-3)', fontSize: 12 }}>{kickConfirm.email}</span>)?</p>
              <div style={{ marginTop: 12, fontSize: 13, color: 'var(--text-2)', lineHeight: 1.6 }}>
                This will:
                <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                  <li>Flush SIP registration{kickConfirm.sip_extension ? ` (ext ${kickConfirm.sip_extension})` : ''}</li>
                  <li>Clear login session state</li>
                </ul>
              </div>
              <div className="um-sync-msg um-sync-warn" style={{ marginTop: 12 }}>
                <i className="fa-solid fa-circle-info" />
                The user will need to log in again and their browser will re-register SIP on next session.
              </div>
            </div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setKickConfirm(null)}>Cancel</button>
              <button className="um-btn-warn" onClick={() => handleKickUser(kickConfirm.id)} disabled={kicking}>
                {kicking
                  ? <><i className="fa-solid fa-circle-notch fa-spin" /> Kicking...</>
                  : <><i className="fa-solid fa-plug-circle-xmark" /> Kick User</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FusionPBX Users modal */}
      {fusionModal && (
        <div className="um-overlay" onClick={() => setFusionModal(false)}>
          <div className="um-modal um-modal-lg" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span><i className="fa-solid fa-phone-volume" style={{ marginRight: 8 }} />FusionPBX Users</span>
              <button className="um-modal-close" onClick={() => setFusionModal(false)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="um-modal-body">
              {fusionLoading ? (
                <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-3)' }}>
                  <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: 22, marginBottom: 10, display: 'block' }} />
                  Loading…
                </div>
              ) : fusionUsers.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-3)' }}>No users found.</div>
              ) : (
                <>
                  {/* Legend */}
                  <div className="um-fusion-legend">
                    <span className="um-fleg um-fleg-synced"><i className="fa-solid fa-circle-check" /> Synced</span>
                    <span className="um-fleg um-fleg-mismatch"><i className="fa-solid fa-triangle-exclamation" /> Role mismatch</span>
                    <span className="um-fleg um-fleg-orphan"><i className="fa-solid fa-circle-xmark" /> Orphan (no adhoc account)</span>
                  </div>
                  <table className="um-table">
                    <thead>
                      <tr>
                        <th>FusionPBX User</th>
                        <th>FusionPBX Role</th>
                        <th>Adhoc Role</th>
                        <th>Sync Status</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {fusionUsers.filter(fu => fu.status !== 'protected').map((fu, i) => {
                        const fri  = roleInfo(fu.role)
                        const ari  = fu.adhoc ? roleInfo(fu.adhoc.role) : null
                        const initials = fu.name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()
                        return (
                          <tr key={i} className={`um-frow-${fu.status}`}>
                            <td>
                              <div className="um-user-cell">
                                <div className="um-avatar" style={{ background: fri.color, width: 28, height: 28, fontSize: 10 }}>{initials}</div>
                                <div>
                                  <div style={{ fontWeight: 500, color: 'var(--text-1)', fontSize: 13 }}>{fu.name}</div>
                                  <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{fu.username !== fu.email ? fu.username : fu.email}</div>
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className="um-role-badge" style={{ background: fri.color + '20', color: fri.color, borderColor: fri.color + '40' }}>
                                {fri.label}
                              </span>
                            </td>
                            <td>
                              {ari
                                ? <span className="um-role-badge" style={{ background: ari.color + '20', color: ari.color, borderColor: ari.color + '40' }}>{ari.label}</span>
                                : <span className="um-dash">—</span>}
                            </td>
                            <td>
                              {fu.status === 'protected' && <span className="um-fsync um-fsync-protected"><i className="fa-solid fa-lock" /> Protected</span>}
                              {fu.status === 'synced'    && <span className="um-fsync um-fsync-synced"><i className="fa-solid fa-circle-check" /> Synced</span>}
                              {fu.status === 'mismatch'  && <span className="um-fsync um-fsync-mismatch"><i className="fa-solid fa-triangle-exclamation" /> Mismatch</span>}
                              {fu.status === 'orphan'    && <span className="um-fsync um-fsync-orphan"><i className="fa-solid fa-circle-xmark" /> Orphan</span>}
                            </td>
                            <td>
                              <div className="um-row-actions">
                                {fu.status === 'mismatch' && (
                                  <button className="um-act-btn um-act-fix" onClick={() => fusionFixSync(fu)} title="Fix — update FusionPBX role to match adhoc">
                                    <i className="fa-solid fa-rotate" />
                                  </button>
                                )}
                                {fu.status === 'orphan' && (
                                  <button className="um-act-btn um-act-del" onClick={() => fusionRemoveOrphan(fu)} title="Remove from FusionPBX">
                                    <i className="fa-solid fa-trash" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </>
              )}
            </div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setFusionModal(false)}>Close</button>
              {fusionUsers.some(fu => fu.status === 'mismatch') && (
                <button className="um-btn-save" onClick={fusionSyncAll}>
                  <i className="fa-solid fa-rotate" /> Sync All Mismatches
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Import from FusionPBX modal */}
      {importModal && (
        <div className="um-overlay" onClick={() => { setImportModal(false); setImportDone(false) }}>
          <div className="um-modal" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span><i className="fa-solid fa-file-import" style={{ marginRight: 8 }} />Import from FusionPBX</span>
              <button className="um-modal-close" onClick={() => { setImportModal(false); setImportDone(false) }}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="um-modal-body">
              {!importDone ? (
                <>
                  <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 4 }}>
                    Found <b style={{ color: 'var(--text-1)' }}>{importRows.length}</b> user(s) in FusionPBX.
                    {' '}<b style={{ color: '#22c55e' }}>{importRows.filter(r => r.status === 'new').length} new</b>,
                    {' '}<b style={{ color: 'var(--text-3)' }}>{importRows.filter(r => r.status === 'exists').length} already exist</b>.
                  </p>
                  <table className="um-table" style={{ marginTop: 8 }}>
                    <thead>
                      <tr>
                        <th>User / Email</th>
                        <th>Role</th>
                        <th>Temp Password</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importRows.map((r, i) => {
                        const ri = roleInfo(r.user.role)
                        return (
                          <tr key={i}>
                            <td>
                              <div style={{ fontWeight: 500, color: 'var(--text-1)' }}>{r.user.name}</div>
                              <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{r.user.email}</div>
                            </td>
                            <td>
                              <span className="um-role-badge" style={{ background: ri.color + '20', color: ri.color, borderColor: ri.color + '40' }}>
                                {ri.label}
                              </span>
                            </td>
                            <td style={{ fontFamily: 'monospace', fontSize: 12, color: r.tempPwd ? '#22c55e' : 'var(--text-3)' }}>
                              {r.tempPwd || '—'}
                            </td>
                            <td>
                              {r.status === 'new'
                                ? <span className="um-badge um-badge-active">New</span>
                                : <span className="um-badge um-badge-off">Exists</span>}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  {importRows.some(r => r.status === 'new') && (
                    <div className="um-sync-msg um-sync-ok" style={{ marginTop: 12 }}>
                      <i className="fa-solid fa-circle-info" />
                      Copy the temp passwords above before importing — they cannot be retrieved later.
                    </div>
                  )}
                </>
              ) : (
                <div className="um-sync-msg um-sync-ok">
                  <i className="fa-solid fa-circle-check" />
                  {importRows.filter(r => r.status === 'new').length} user(s) imported successfully.
                </div>
              )}
            </div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => { setImportModal(false); setImportDone(false) }}>
                {importDone ? 'Close' : 'Cancel'}
              </button>
              {!importDone && importRows.some(r => r.status === 'new') && (
                <button className="um-btn-save" onClick={confirmImport}>
                  <i className="fa-solid fa-file-import" /> Import {importRows.filter(r => r.status === 'new').length} New User(s)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FusionPBX data modal — read-only view of user profile + extension */}
      {fusionDataModal && fusionData && (
        <div className="um-overlay" onClick={() => setFusionDataModal(false)}>
          <div className="um-modal um-modal-lg" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span>
                <i className="fa-solid fa-cloud-arrow-down" style={{ marginRight: 8, color: '#6366f1' }} />
                FusionPBX Data — {fusionData.localUser.name}
              </span>
              <button className="um-modal-close" onClick={() => setFusionDataModal(false)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="um-modal-body">

              {/* User Profile section */}
              <div className="um-fd-section">
                <div className="um-fd-section-title"><i className="fa-solid fa-user" /> User Profile</div>
                {fusionData.user ? (
                  <div className="um-fd-grid">
                    <div className="um-fd-row"><span className="um-fd-label">Username</span><span className="um-fd-value">{fusionData.user.username}</span></div>
                    <div className="um-fd-row"><span className="um-fd-label">Email</span><span className="um-fd-value">{fusionData.user.user_email || '—'}</span></div>
                    <div className="um-fd-row"><span className="um-fd-label">Type</span><span className="um-fd-value">{fusionData.user.user_type || '—'}</span></div>
                    <div className="um-fd-row"><span className="um-fd-label">Domain</span><span className="um-fd-value">fusion.jedapps.com</span></div>
                    <div className="um-fd-row">
                      <span className="um-fd-label">Groups</span>
                      <span className="um-fd-value">
                        {fusionData.user.groups
                          ? fusionData.user.groups.split(',').map(g => (
                              <span key={g} className="um-fd-tag">{g.trim()}</span>
                            ))
                          : '—'}
                      </span>
                    </div>
                    <div className="um-fd-row">
                      <span className="um-fd-label">Enabled</span>
                      <span className={`um-fd-value ${fusionData.user.user_enabled ? 'um-fd-yes' : 'um-fd-no'}`}>
                        <i className={`fa-solid ${fusionData.user.user_enabled ? 'fa-circle-check' : 'fa-circle-xmark'}`} />
                        {' '}{fusionData.user.user_enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="um-fd-empty"><i className="fa-solid fa-circle-xmark" /> No FusionPBX user account found for this email.</div>
                )}
              </div>

              {/* Extension section */}
              <div className="um-fd-section">
                <div className="um-fd-section-title"><i className="fa-solid fa-phone-flip" /> Extension Details</div>
                {fusionData.extension ? (() => {
                  const ext = fusionData.extension
                  const isReg = regStatus.has(String(ext.extension))
                  return (
                    <div className="um-fd-grid">
                      <div className="um-fd-row">
                        <span className="um-fd-label">Extension</span>
                        <span className="um-fd-value" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <strong>{ext.extension}</strong>
                          <span className={`um-reg-dot ${isReg ? 'um-reg-online' : 'um-reg-offline'}`} />
                          <span style={{ fontSize: 11, color: isReg ? '#22c55e' : '#ef4444' }}>{isReg ? 'Registered' : 'Not registered'}</span>
                        </span>
                      </div>
                      <div className="um-fd-row"><span className="um-fd-label">SIP Password</span><FdPassword value={ext.sip_password} /></div>
                      <div className="um-fd-row"><span className="um-fd-label">Effective Caller ID Name</span><span className="um-fd-value">{ext.effective_caller_id_name || '—'}</span></div>
                      <div className="um-fd-row"><span className="um-fd-label">Effective Caller ID Number</span><span className="um-fd-value">{ext.effective_caller_id_number || '—'}</span></div>
                      <div className="um-fd-row"><span className="um-fd-label">Outbound Caller ID Name</span><span className="um-fd-value">{ext.outbound_caller_id_name || '—'}</span></div>
                      <div className="um-fd-row"><span className="um-fd-label">Outbound Caller ID Number</span><span className="um-fd-value">{ext.outbound_caller_id_number || '—'}</span></div>
                      <div className="um-fd-row">
                        <span className="um-fd-label">Directory Name</span>
                        <span className="um-fd-value">
                          {[ext.directory_first_name, ext.directory_last_name].filter(Boolean).join(' ') || '—'}
                        </span>
                      </div>
                      <div className="um-fd-row"><span className="um-fd-label">Context</span><span className="um-fd-value">{ext.user_context || '—'}</span></div>
                      <div className="um-fd-row"><span className="um-fd-label">Call Timeout</span><span className="um-fd-value">{ext.call_timeout ? `${ext.call_timeout}s` : '—'}</span></div>
                      <div className="um-fd-row"><span className="um-fd-label">Max Registrations</span><span className="um-fd-value">{ext.max_registrations || '—'}</span></div>
                      <div className="um-fd-row">
                        <span className="um-fd-label">Do Not Disturb</span>
                        <span className={`um-fd-value ${ext.do_not_disturb ? 'um-fd-no' : 'um-fd-yes'}`}>
                          <i className={`fa-solid ${ext.do_not_disturb ? 'fa-circle-check' : 'fa-circle-xmark'}`} />
                          {' '}{ext.do_not_disturb ? 'On' : 'Off'}
                        </span>
                      </div>
                      <div className="um-fd-row">
                        <span className="um-fd-label">Enabled</span>
                        <span className={`um-fd-value ${ext.enabled ? 'um-fd-yes' : 'um-fd-no'}`}>
                          <i className={`fa-solid ${ext.enabled ? 'fa-circle-check' : 'fa-circle-xmark'}`} />
                          {' '}{ext.enabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>
                    </div>
                  )
                })() : (
                  <div className="um-fd-empty"><i className="fa-solid fa-circle-xmark" /> No extension found for this user.</div>
                )}
              </div>

            </div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setFusionDataModal(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Device provisioning modal */}
      {provisionModal && (
        <div className="um-overlay" onClick={() => setProvisionModal(false)}>
          <div className="um-modal" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span><i className="fa-solid fa-desktop" style={{ marginRight: 8, color: '#14b8a6' }} />
                {provisionForm ? `Provision Device — ${provisionForm.localUser.name}` : 'Provision Device'}
              </span>
              <button className="um-modal-close" onClick={() => setProvisionModal(false)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="um-modal-body">
              {provisionLoading ? (
                <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-3)' }}>
                  <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: 22, marginBottom: 10, display: 'block' }} />
                  Loading device data…
                </div>
              ) : provisionForm ? (
                <>
                  {/* Device Identity */}
                  <div className="um-sip-section">
                    <div className="um-sip-section-title"><i className="fa-solid fa-desktop" /> Device</div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>MAC Address <span className="um-req">*</span><span className="um-hint"> (e.g. aa:bb:cc:dd:ee:ff)</span></label>
                        <input type="text" value={provisionForm.mac} onChange={e => pf('mac', e.target.value)} placeholder="aa:bb:cc:dd:ee:ff" />
                      </div>
                      <div className="um-field">
                        <label>Label</label>
                        <input type="text" value={provisionForm.label} onChange={e => pf('label', e.target.value)} placeholder="e.g. Jim's desk phone" />
                      </div>
                    </div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Vendor</label>
                        <select value={provisionForm.vendor} onChange={e => pf('vendor', e.target.value)}>
                          <option value="">— Select vendor —</option>
                          {vendors.map(v => <option key={v.device_vendor_uuid} value={v.name}>{v.name}</option>)}
                        </select>
                      </div>
                      <div className="um-field">
                        <label>Model</label>
                        <input type="text" value={provisionForm.model} onChange={e => pf('model', e.target.value)} placeholder="e.g. T46U" />
                      </div>
                    </div>
                    <div className="um-field">
                      <label>Description</label>
                      <input type="text" value={provisionForm.description} onChange={e => pf('description', e.target.value)} placeholder="Optional notes" />
                    </div>
                  </div>

                  {/* SIP Line */}
                  <div className="um-sip-section">
                    <div className="um-sip-section-title"><i className="fa-solid fa-phone-flip" /> SIP Line 1</div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>Server Address</label>
                        <input type="text" value={provisionForm.server_address} onChange={e => pf('server_address', e.target.value)} />
                      </div>
                      <div className="um-field">
                        <label>Display Name</label>
                        <input type="text" value={provisionForm.display_name} onChange={e => pf('display_name', e.target.value)} />
                      </div>
                    </div>
                    <div className="um-grid-2">
                      <div className="um-field">
                        <label>User ID (Extension)</label>
                        <input type="text" value={provisionForm.user_id} onChange={e => pf('user_id', e.target.value)} />
                      </div>
                      <div className="um-field">
                        <label>Auth ID</label>
                        <input type="text" value={provisionForm.auth_id} onChange={e => pf('auth_id', e.target.value)} />
                      </div>
                    </div>
                    <div className="um-field">
                      <label>SIP Password</label>
                      <div className="um-pwd-input-wrap">
                        <input
                          type={provisionForm.showPwd ? 'text' : 'password'}
                          value={provisionForm.password}
                          onChange={e => pf('password', e.target.value)}
                        />
                        <button type="button" className="um-pwd-eye" onClick={() => pf('showPwd', !provisionForm.showPwd)}>
                          <i className={`fa-solid ${provisionForm.showPwd ? 'fa-eye-slash' : 'fa-eye'}`} />
                        </button>
                      </div>
                    </div>
                    <div className="um-grid-2" style={{ marginTop: 8 }}>
                      <div className="um-field">
                        <label>Transport</label>
                        <select value={provisionForm.sip_transport} onChange={e => pf('sip_transport', e.target.value)}>
                          <option value="TCP">TCP</option>
                          <option value="UDP">UDP</option>
                          <option value="TLS">TLS</option>
                        </select>
                      </div>
                      <div className="um-field">
                        <label>Port</label>
                        <input type="number" value={provisionForm.sip_port} onChange={e => pf('sip_port', parseInt(e.target.value) || 5060)} />
                      </div>
                    </div>
                    <div className="um-field" style={{ marginTop: 4 }}>
                      <label>Register Expires (seconds)</label>
                      <input type="number" value={provisionForm.register_expires} onChange={e => pf('register_expires', parseInt(e.target.value) || 120)} style={{ maxWidth: 120 }} />
                    </div>
                  </div>

                  {provisionMsg && (
                    <div className={`um-sync-msg ${provisionOk ? 'um-sync-ok' : 'um-sync-err'}`}>
                      <i className={`fa-solid ${provisionOk ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} />
                      {provisionMsg}
                    </div>
                  )}
                </>
              ) : provisionMsg ? (
                <div className="um-sync-msg um-sync-err"><i className="fa-solid fa-triangle-exclamation" /> {provisionMsg}</div>
              ) : null}
            </div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setProvisionModal(false)}>
                {provisionMsg && provisionOk ? 'Close' : 'Cancel'}
              </button>
              {provisionForm && (
                <button className="um-btn-save um-btn-provision" onClick={handleProvisionSave} disabled={provisionSaving}>
                  {provisionSaving
                    ? <><i className="fa-solid fa-circle-notch fa-spin" /> Saving…</>
                    : <><i className="fa-solid fa-floppy-disk" /> {provisionForm.device_uuid ? 'Update Device' : 'Create Device'}</>}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reset password modal */}
      {resetModal && resetTarget && (
        <div className="um-overlay" onClick={() => setResetModal(false)}>
          <div className="um-modal um-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span><i className="fa-solid fa-key" style={{ marginRight: 8, color: '#f59e0b' }} />Reset Password</span>
              <button className="um-modal-close" onClick={() => setResetModal(false)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="um-modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 12 }}>
                Set a new login password for <b style={{ color: 'var(--text-1)' }}>{resetTarget.name}</b>
                <br /><span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{resetTarget.email}</span>
              </p>
              <div className="um-field">
                <label>New Password <span className="um-req">*</span></label>
                <div className="um-pwd-row">
                  <div className="um-pwd-input-wrap">
                    <input
                      type={resetShowPwd ? 'text' : 'password'}
                      value={resetNewPwd}
                      onChange={e => setResetNewPwd(e.target.value)}
                      placeholder="New password"
                      autoFocus
                    />
                    <button type="button" className="um-pwd-eye" onClick={() => setResetShowPwd(v => !v)}>
                      <i className={`fa-solid ${resetShowPwd ? 'fa-eye-slash' : 'fa-eye'}`} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="um-pwd-gen"
                    onClick={() => { setResetNewPwd(genPassword()); setResetShowPwd(true) }}
                  >
                    <i className="fa-solid fa-rotate" /> Generate
                  </button>
                </div>
              </div>
              {resetNewPwd && (
                <div className="um-sync-msg um-sync-ok" style={{ marginTop: 10 }}>
                  <i className="fa-solid fa-circle-info" />
                  Copy this password and share it with the user before saving.
                </div>
              )}
            </div>
            <div className="um-modal-footer">
              <button className="um-btn-cancel" onClick={() => setResetModal(false)}>Cancel</button>
              <button className="um-btn-save um-btn-reset-pwd" onClick={handleResetPwd} disabled={!resetNewPwd.trim()}>
                <i className="fa-solid fa-floppy-disk" /> Save Password
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit modal */}
      {showModal && (
        <div className="um-overlay" onClick={closeModal}>
          <div className="um-modal" onClick={e => e.stopPropagation()}>
            <div className="um-modal-head">
              <span>{editId ? 'Edit User' : 'Add User'}</span>
              <button className="um-modal-close" onClick={closeModal}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <div className="um-modal-body">

              {/* Row 1 */}
              <div className="um-grid-2">
                <div className="um-field">
                  <label>Full Name <span className="um-req">*</span></label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={e => f('name', e.target.value)}
                    placeholder="Jane Doe"
                    autoFocus
                  />
                </div>
                <div className="um-field">
                  <label>Email Address <span className="um-req">*</span></label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={e => f('email', e.target.value)}
                    placeholder="jane@workspace.jedapps.com"
                  />
                </div>
              </div>

              {/* Row 2 */}
              <div className="um-grid-2">
                <div className="um-field">
                  <label>
                    Mobile
                    <span className="um-hint"> E.164 format (+15551234567)</span>
                  </label>
                  <input
                    type="tel"
                    value={form.mobile}
                    onChange={e => { f('mobile', e.target.value); validateMobile(e.target.value) }}
                    placeholder="+15551234567"
                    className={mobileErr ? 'um-input-err' : ''}
                  />
                  {mobileErr && <span className="um-field-err">{mobileErr}</span>}
                </div>
                <div className="um-field">
                  <label>Role <span className="um-req">*</span></label>
                  <select value={form.role} onChange={e => f('role', e.target.value)}>
                    {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </div>
              </div>

              {/* Password */}
              <div className="um-field">
                <label>Password {!editId && <span className="um-req">*</span>}{editId && <span className="um-hint"> (blank = keep current)</span>}</label>
                <div className="um-pwd-row">
                  <div className="um-pwd-input-wrap">
                    <input
                      type={showPwd ? 'text' : 'password'}
                      value={form.password}
                      onChange={e => f('password', e.target.value)}
                      placeholder={editId ? "Leave blank to keep current" : "Min 8 chars — uppercase, lowercase, number, special"}
                    />
                    <button
                      type="button"
                      className="um-pwd-eye"
                      onClick={() => setShowPwd(v => !v)}
                      title={showPwd ? 'Hide password' : 'Show password'}
                    >
                      <i className={`fa-solid ${showPwd ? 'fa-eye-slash' : 'fa-eye'}`} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="um-pwd-gen"
                    onClick={() => { f('password', genPassword()); setShowPwd(true) }}
                  >
                    <i className="fa-solid fa-rotate" /> Generate
                  </button>
                </div>
              </div>

              {/* Toggles */}
              <div className="um-toggles">
                <ToggleRow
                  icon="fa-shield-halved"
                  label="Enable Two-Factor Authentication (2FA)"
                  value={form.twofa}
                  onChange={v => f('twofa', v)}
                />
                <ToggleRow
                  icon="fa-phone-volume"
                  label="Sync account to FusionPBX"
                  value={form.syncFusion}
                  onChange={v => f('syncFusion', v)}
                />
                <ToggleRow
                  icon="fa-voicemail"
                  label="Create Voicemail"
                  value={form.createVoicemail}
                  onChange={v => f('createVoicemail', v)}
                />
                <ToggleRow
                  icon="fa-headset"
                  label="Create as Call Center Agent"
                  value={form.createAgent}
                  onChange={v => f('createAgent', v)}
                />
                <ToggleRow
                  icon="fa-circle-check"
                  label="Account Enabled"
                  value={form.enabled}
                  onChange={v => f('enabled', v)}
                />
              </div>

              {/* SIP Configuration */}
              <div className="um-sip-section">
                <div className="um-sip-section-title">
                  <i className="fa-solid fa-phone-flip" /> SIP / Dialer
                </div>
                <div className="um-grid-2">
                  <div className="um-field">
                    <label>Extension</label>
                    <input
                      type="text"
                      value={form.sipExtension}
                      onChange={e => f('sipExtension', e.target.value)}
                      placeholder="e.g. 1001"
                    />
                  </div>
                  <div className="um-field">
                    <label>SIP Password{editId && <span className="um-hint"> (blank = keep current)</span>}</label>
                    <div className="um-pwd-input-wrap">
                      <input
                        type={showSipPwd ? 'text' : 'password'}
                        value={form.sipPassword}
                        onChange={e => f('sipPassword', e.target.value)}
                        placeholder={editId ? 'Leave blank to keep current' : 'SIP password'}
                      />
                      <button
                        type="button"
                        className="um-pwd-eye"
                        onClick={() => setShowSipPwd(v => !v)}
                        title={showSipPwd ? 'Hide' : 'Show'}
                      >
                        <i className={`fa-solid ${showSipPwd ? 'fa-eye-slash' : 'fa-eye'}`} />
                      </button>
                    </div>
                  </div>
                </div>
                <div className="um-sip-hint">
                  <i className="fa-solid fa-circle-info" />
                  {editId
                    ? 'Extension must exist in FusionPBX. Saving will update the mapping for the embedded dialer.'
                    : 'A new extension will be auto-created in FusionPBX when this user is saved.'}
                </div>
              </div>

              {/* Sync message */}
              {syncMsg && (
                <div className={`um-sync-msg ${syncOk ? 'um-sync-ok' : 'um-sync-err'}`}>
                  <i className={`fa-solid ${syncOk ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} />
                  {syncMsg}
                </div>
              )}

            </div>

            <div className="um-modal-footer">
              {syncMsg
                ? <button className="um-btn-cancel" onClick={closeModal}>Close</button>
                : <button className="um-btn-cancel" onClick={closeModal}>Cancel</button>
              }
              <button
                className="um-btn-save"
                onClick={handleSave}
                disabled={saving || !canSave}
              >
                {saving
                  ? <><i className="fa-solid fa-circle-notch fa-spin" /> Saving…</>
                  : <><i className="fa-solid fa-floppy-disk" /> {editId ? 'Update' : 'Create'} User</>
                }
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

function FdPassword({ value }) {
  const [show, setShow] = useState(false)
  if (!value) return <span className="um-fd-value">—</span>
  return (
    <span className="um-fd-value um-fd-pwd-row">
      <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{show ? value : '••••••••••••••••'}</span>
      <button className="um-fd-eye" onClick={() => setShow(v => !v)} title={show ? 'Hide' : 'Show'}>
        <i className={`fa-solid ${show ? 'fa-eye-slash' : 'fa-eye'}`} />
      </button>
    </span>
  )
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
