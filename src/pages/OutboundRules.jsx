import { useState, useEffect, useCallback, useRef } from 'react'
import './OutboundRules.css'

const API_URL  = '/pbx/app/workspace/user_api.php'
const API_TOKEN = 'ws-fusion-2026-token'

const EXPRESSION_PRESETS = [
  { label: 'Select a preset...', value: '' },
  { label: '7 Digit',                   value: '^(\\d{7})$' },
  { label: '10 Digit',                  value: '^(\\d{10})$' },
  { label: '11 Digit',                  value: '^\\+?(\\d{11})$' },
  { label: 'North America (NANP)',       value: '^(?:\\+1|1)?([2-9]\\d{2}[2-9]\\d{2}\\d{4})$' },
  { label: 'International (011+)',       value: '^(011\\d{9,17})$' },
  { label: 'Emergency (911)',            value: '(^911$|^933$)' },
  { label: 'International Direct',       value: '^(\\d{12,20})$' },
  { label: 'Toll Free (800)',            value: '^(?:\\+1|1)?(8(00|33|44|55|66|77|88)[2-9]\\d{6})$' },
]

const BLANK_FORM = {
  dialplan_uuid: '',
  name: '',
  expression: '',
  prefix: '',
  call_from_ext: [],
  gateways: ['', '', '', '', ''],
  order: 900,
  enabled: true,
  continue: false,
  description: '',
}

// Parse regex like ^(1002|1007|1008)$ back to array of extensions
function parseExtList(str) {
  if (!str) return []
  const m = str.match(/^\^\(?([\d|]+)\)?\$$/)
  if (m) return m[1].split('|').filter(Boolean)
  // Fallback: try splitting by | or comma
  return str.replace(/[^0-9,|]/g, '').split(/[,|]/).filter(Boolean)
}

function api(action, extra = {}) {
  return fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: API_TOKEN, action, ...extra }),
  }).then(r => r.json())
}

export default function OutboundRules() {
  const [routes, setRoutes] = useState([])
  const [gateways, setGateways] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [showModal, setShowModal] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const [form, setForm] = useState({ ...BLANK_FORM })
  const [saving, setSaving] = useState(false)
  const [extensions, setExtensions] = useState([])
  const [extSearch, setExtSearch] = useState('')
  const [extSearchOpen, setExtSearchOpen] = useState(false)
  const extSearchRef = useRef(null)

  const fetchExtensions = useCallback(() => {
    api('extensions_list').then(d => {
      if (d.ok) setExtensions(d.extensions || [])
    })
  }, [])

  const fetchRoutes = useCallback(() => {
    setLoading(true)
    api('outbound_list').then(d => {
      if (d.ok) setRoutes(d.routes || [])
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  const fetchGateways = useCallback(() => {
    api('gateway_list').then(d => {
      if (d.ok) setGateways(d.gateways || [])
    })
  }, [])

  useEffect(() => { fetchRoutes(); fetchGateways(); fetchExtensions() }, [fetchRoutes, fetchGateways, fetchExtensions])

  const filtered = routes.filter(r =>
    (r.dialplan_name || '').toLowerCase().includes(search.toLowerCase())
  )

  // Open add modal
  function handleAdd() {
    setForm({ ...BLANK_FORM, order: (routes.length + 1) * 10 })
    setSelected(null)
    setShowModal(true)
  }

  // Open edit modal
  function handleEdit() {
    if (!selected) return
    const r = routes.find(x => x.dialplan_uuid === selected)
    if (!r) return
    const gwArr = (r.gateways || []).map(g => g.value)
    while (gwArr.length < 5) gwArr.push('')
    setForm({
      dialplan_uuid: r.dialplan_uuid,
      name: r.dialplan_name || '',
      expression: r.expression || '',
      prefix: r.prefix || '',
      call_from_ext: Array.isArray(r.call_from_ext) ? r.call_from_ext : parseExtList(r.call_from_ext),
      gateways: gwArr,
      order: r.dialplan_order || 100,
      enabled: r.dialplan_enabled !== false,
      continue: r.dialplan_continue === true,
      description: r.dialplan_description || '',
    })
    setShowModal(true)
  }

  // Save
  async function handleSave() {
    setSaving(true)
    const res = await api('outbound_save', {
      dialplan_uuid: form.dialplan_uuid || undefined,
      name: form.name,
      expression: form.expression,
      prefix: form.prefix,
      call_from_ext: form.call_from_ext,
      gateways: form.gateways.filter(g => g),
      order: form.order,
      enabled: form.enabled,
      continue: form.continue,
      description: form.description,
    })
    setSaving(false)
    if (res.ok) {
      setShowModal(false)
      fetchRoutes()
    } else {
      alert(res.message || 'Save failed')
    }
  }

  // Delete
  async function handleDelete() {
    if (!selected) return
    const res = await api('outbound_delete', { dialplan_uuid: selected })
    if (res.ok) {
      setSelected(null)
      setShowDelete(false)
      fetchRoutes()
    }
  }

  // Move up/down
  async function handleMove(direction) {
    if (!selected) return
    const idx = filtered.findIndex(r => r.dialplan_uuid === selected)
    if (idx < 0) return
    if (direction === 'up' && idx === 0) return
    if (direction === 'down' && idx === filtered.length - 1) return

    const swapIdx = direction === 'up' ? idx - 1 : idx + 1
    const items = filtered.map((r, i) => ({
      dialplan_uuid: r.dialplan_uuid,
      dialplan_order: i === idx ? filtered[swapIdx].dialplan_order : i === swapIdx ? filtered[idx].dialplan_order : r.dialplan_order,
    }))
    await api('outbound_reorder', { items })
    fetchRoutes()
  }

  // Update form field
  function setField(key, val) {
    setForm(f => ({ ...f, [key]: val }))
  }

  // Update gateway at index
  function setGateway(idx, val) {
    setForm(f => {
      const gw = [...f.gateways]
      gw[idx] = val
      return { ...f, gateways: gw }
    })
  }

  // Get gateway name by uuid
  function gwName(uuid) {
    if (!uuid) return ''
    if (uuid === 'blocked') return 'Blocked'
    const gw = gateways.find(g => g.gateway_uuid === uuid)
    return gw ? gw.gateway : uuid.substring(0, 8)
  }

  return (
    <div className="or-page">
      {/* Header */}
      <div className="or-header">
        <div>
          <div className="or-title">
            <i className="fa-solid fa-route" />
            Outbound Rules
            <span className="or-count">{routes.length}</span>
          </div>
          <div className="or-sub">Manage outbound dialing rules and gateway routing</div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="or-actions" style={{ marginBottom: 16 }}>
        <div className="or-search-wrap">
          <i className="fa-solid fa-magnifying-glass" />
          <input
            className="or-search-input"
            type="text"
            placeholder="Search rules..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <button className="or-btn or-btn-primary" onClick={handleAdd}>
          <i className="fa-solid fa-plus" /> Add
        </button>
        <button className="or-btn" disabled={!selected} onClick={handleEdit}>
          <i className="fa-solid fa-pen" /> Edit
        </button>
        <button className="or-btn or-btn-danger" disabled={!selected} onClick={() => setShowDelete(true)}>
          <i className="fa-solid fa-trash" /> Delete
        </button>
        <button className="or-btn" disabled={!selected} onClick={() => handleMove('up')}>
          <i className="fa-solid fa-arrow-up" /> Move Up
        </button>
        <button className="or-btn" disabled={!selected} onClick={() => handleMove('down')}>
          <i className="fa-solid fa-arrow-down" /> Move Down
        </button>
      </div>

      {/* Table */}
      <div className="or-card">
        {loading ? (
          <div className="or-loading">
            <i className="fa-solid fa-spinner" /> Loading outbound rules...
          </div>
        ) : filtered.length === 0 ? (
          <div className="or-empty">
            <i className="fa-solid fa-route" />
            <span>{search ? 'No rules match your search' : 'No outbound rules configured'}</span>
            {!search && (
              <button className="or-btn or-btn-primary" onClick={handleAdd}>
                <i className="fa-solid fa-plus" /> Add First Rule
              </button>
            )}
          </div>
        ) : (
          <table className="or-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Rule Name</th>
                <th>Expression</th>
                <th>Prefix</th>
                <th>Call From Ext</th>
                <th>Length</th>
                <th>Route 1</th>
                <th>Route 2</th>
                <th>Route 3</th>
                <th>Route 4</th>
                <th>Route 5</th>
                <th>Enabled</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(r => {
                const gwSlots = (r.gateways || []).slice(0, 5)
                while (gwSlots.length < 5) gwSlots.push(null)
                return (
                  <tr
                    key={r.dialplan_uuid}
                    className={selected === r.dialplan_uuid ? 'selected' : ''}
                    onClick={() => setSelected(r.dialplan_uuid === selected ? null : r.dialplan_uuid)}
                    onDoubleClick={() => { setSelected(r.dialplan_uuid); setTimeout(handleEdit, 0) }}
                  >
                    <td><span className="or-order">{r.dialplan_order}</span></td>
                    <td className="or-name">{r.dialplan_name}</td>
                    <td className="or-expression">{r.expression}</td>
                    <td>{r.prefix || '-'}</td>
                    <td>{(() => {
                      const exts = Array.isArray(r.call_from_ext) ? r.call_from_ext : parseExtList(r.call_from_ext)
                      if (!exts.length) return <span className="or-all-ext">All</span>
                      return <div className="or-ext-chips">{exts.map(e => <span key={e} className="or-ext-chip">{e}</span>)}</div>
                    })()}</td>
                    <td>
                      <div className="or-length-wrap">
                        {r.length || '-'}
                        <div className="or-length-tip">
                          <div className="or-length-tip-row"><span className="or-length-tip-label">Rule Name</span><span className="or-length-tip-value">{r.dialplan_name}</span></div>
                          <div className="or-length-tip-row"><span className="or-length-tip-label">Expression</span><span className="or-length-tip-value">{r.expression || '-'}</span></div>
                          <div className="or-length-tip-row"><span className="or-length-tip-label">Digit Length</span><span className="or-length-tip-value">{r.length || 'Variable'}</span></div>
                          <div className="or-length-tip-row"><span className="or-length-tip-label">Prefix</span><span className="or-length-tip-value">{r.prefix || 'None'}</span></div>
                          <div className="or-length-tip-row"><span className="or-length-tip-label">Gateways</span><span className="or-length-tip-value">{(r.gateways || []).length}</span></div>
                          <div className="or-length-tip-row"><span className="or-length-tip-label">Order</span><span className="or-length-tip-value">{r.dialplan_order}</span></div>
                          <div className="or-length-tip-row"><span className="or-length-tip-label">Enabled</span><span className="or-length-tip-value">{r.dialplan_enabled ? 'Yes' : 'No'}</span></div>
                        </div>
                      </div>
                    </td>
                    {gwSlots.map((gw, gi) => (
                      <td key={gi}>
                        {gw ? (
                          <span className={`or-gw-badge ${gw.value === 'blocked' ? 'gw-blocked' : 'gw-active'}`}>
                            {gw.value === 'blocked' && <i className="fa-solid fa-ban" />}
                            {gw.label}
                          </span>
                        ) : (
                          <span className="or-gw-badge gw-empty">-</span>
                        )}
                      </td>
                    ))}
                    <td>
                      <span className={`or-enabled ${r.dialplan_enabled ? 'yes' : 'no'}`}>
                        <i className={`fa-solid ${r.dialplan_enabled ? 'fa-check' : 'fa-xmark'}`} />
                        {r.dialplan_enabled ? 'Yes' : 'No'}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="or-overlay" onClick={() => setShowModal(false)}>
          <div className="or-modal" onClick={e => e.stopPropagation()}>
            <div className="or-modal-head">
              <div className="or-modal-title">
                <i className={`fa-solid ${form.dialplan_uuid ? 'fa-pen' : 'fa-plus'}`} />
                {form.dialplan_uuid ? 'Edit Outbound Rule' : 'Add Outbound Rule'}
              </div>
              <button className="or-modal-close" onClick={() => setShowModal(false)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="or-modal-body">
              <div className="or-form-group">
                <label>Rule Name</label>
                <input type="text" value={form.name} onChange={e => setField('name', e.target.value)} placeholder="e.g. US Domestic" />
              </div>

              <div className="or-preset-row">
                <div className="or-form-group">
                  <label>Expression (Regex Pattern)</label>
                  <input type="text" value={form.expression} onChange={e => setField('expression', e.target.value)} placeholder="e.g. ^(\d{10})$" />
                </div>
                <div className="or-form-group">
                  <label>Preset</label>
                  <select value="" onChange={e => { if (e.target.value) setField('expression', e.target.value) }}>
                    {EXPRESSION_PRESETS.map(p => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="or-form-row-2">
                <div className="or-form-group">
                  <label>Prefix</label>
                  <input type="text" value={form.prefix} onChange={e => setField('prefix', e.target.value)} placeholder="e.g. 1" />
                </div>
                <div className="or-form-group">
                  <label>Order</label>
                  <input type="number" value={form.order} onChange={e => setField('order', parseInt(e.target.value) || 0)} />
                </div>
              </div>

              <div className="or-ext-section">
                <div className="or-ext-section-title">
                  Allowed Extensions
                  <span className="or-ext-hint">{form.call_from_ext.length === 0 ? '(All extensions can use this route)' : `(${form.call_from_ext.length} selected)`}</span>
                </div>
                <div className="or-ext-tags">
                  {form.call_from_ext.map(ext => {
                    const info = extensions.find(e => e.extension === ext)
                    const name = info?.effective_caller_id_name || info?.directory_first_name || ''
                    return (
                      <span key={ext} className="or-ext-tag">
                        <span className="or-ext-tag-num">{ext}</span>
                        {name && <span className="or-ext-tag-name">{name}</span>}
                        <button type="button" onClick={() => setField('call_from_ext', form.call_from_ext.filter(e => e !== ext))}><i className="fa-solid fa-xmark" /></button>
                      </span>
                    )
                  })}
                </div>
                <div className="or-ext-search-wrap" ref={extSearchRef}>
                  <input
                    type="text"
                    placeholder="Search extension or name to add..."
                    value={extSearch}
                    onChange={e => { setExtSearch(e.target.value); setExtSearchOpen(true) }}
                    onFocus={() => setExtSearchOpen(true)}
                    onBlur={() => setTimeout(() => setExtSearchOpen(false), 150)}
                  />
                  {extSearchOpen && (() => {
                    const q = extSearch.toLowerCase()
                    const filtered = extensions
                      .filter(e => !form.call_from_ext.includes(e.extension))
                      .filter(e => {
                        if (!q) return true
                        const name = (e.effective_caller_id_name || e.directory_first_name || '').toLowerCase()
                        return e.extension.includes(q) || name.includes(q)
                      })
                      .slice(0, 8)
                    return filtered.length > 0 ? (
                      <div className="or-ext-dropdown">
                        {filtered.map(e => (
                          <div key={e.extension} className="or-ext-dropdown-item" onMouseDown={() => {
                            setField('call_from_ext', [...form.call_from_ext, e.extension])
                            setExtSearch('')
                            setExtSearchOpen(false)
                          }}>
                            <span className="or-ext-dropdown-num">{e.extension}</span>
                            <span className="or-ext-dropdown-name">{e.effective_caller_id_name || e.directory_first_name || ''}</span>
                          </div>
                        ))}
                      </div>
                    ) : null
                  })()}
                </div>
              </div>

              <div className="or-gw-section">
                <div className="or-gw-section-title">
                  Gateway Routes
                </div>
                {[0, 1, 2, 3, 4].map(i => (
                  <div className="or-gw-row" key={i}>
                    <label>Route {i + 1}</label>
                    <select value={form.gateways[i] || ''} onChange={e => setGateway(i, e.target.value)}>
                      <option value="">-- None --</option>
                      <option value="blocked">Blocked</option>
                      {gateways.map(gw => (
                        <option key={gw.gateway_uuid} value={gw.gateway_uuid}>{gw.gateway}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 14 }}>
                <div className="or-toggle-row">
                  <button className={`or-toggle ${form.enabled ? 'on' : ''}`} onClick={() => setField('enabled', !form.enabled)} type="button" />
                  <span className="or-toggle-label">Enabled</span>
                </div>
                <div className="or-toggle-row">
                  <button className={`or-toggle ${form.continue ? 'on' : ''}`} onClick={() => setField('continue', !form.continue)} type="button" />
                  <span className="or-toggle-label">Continue (try next rule if no match)</span>
                </div>
              </div>

              <div className="or-form-group">
                <label>Description</label>
                <textarea value={form.description} onChange={e => setField('description', e.target.value)} placeholder="Optional description" />
              </div>
            </div>
            <div className="or-modal-footer">
              <button className="or-btn" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="or-btn or-btn-primary" onClick={handleSave} disabled={saving || !form.name || !form.expression}>
                <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-check'}`} />
                {saving ? 'Saving...' : form.dialplan_uuid ? 'Update Rule' : 'Create Rule'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {showDelete && selected && (
        <div className="or-overlay" onClick={() => setShowDelete(false)}>
          <div className="or-modal" style={{ width: 440 }} onClick={e => e.stopPropagation()}>
            <div className="or-confirm-body">
              <div className="or-confirm-icon">
                <i className="fa-solid fa-triangle-exclamation" />
              </div>
              <div className="or-confirm-text">Delete Outbound Rule?</div>
              <div className="or-confirm-sub">
                This will permanently remove &quot;{routes.find(r => r.dialplan_uuid === selected)?.dialplan_name}&quot; and reload the dialplan.
              </div>
              <div className="or-confirm-btns">
                <button className="or-btn" onClick={() => setShowDelete(false)}>Cancel</button>
                <button className="or-btn or-btn-primary" style={{ background: '#ef4444', borderColor: '#ef4444' }} onClick={handleDelete}>
                  <i className="fa-solid fa-trash" /> Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
