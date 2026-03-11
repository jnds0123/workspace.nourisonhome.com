import { useState, useEffect, useCallback } from 'react'
import './CallHistory.css'

const API_URL  = '/pbx/app/workspace/user_api.php'
const API_TOKEN = 'ws-fusion-2026-token'

function formatDuration(sec) {
  const s = parseInt(sec) || 0
  if (s === 0) return '0s'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = s % 60
  if (h > 0) return `${h}h ${m}m ${ss}s`
  if (m > 0) return `${m}m ${ss}s`
  return `${ss}s`
}

function formatDate(stamp) {
  if (!stamp) return '-'
  const d = new Date(stamp)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatTime(stamp) {
  if (!stamp) return '-'
  const d = new Date(stamp)
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function formatDateTime(stamp) {
  if (!stamp) return '-'
  return `${formatDate(stamp)} ${formatTime(stamp)}`
}

const DIR_ICONS = {
  inbound:  'fa-arrow-down',
  outbound: 'fa-arrow-up',
  local:    'fa-arrows-left-right',
}

const STATUS_ICONS = {
  answered:  'fa-phone',
  missed:    'fa-phone-slash',
  failed:    'fa-circle-xmark',
  no_answer: 'fa-phone-slash',
  cancelled: 'fa-ban',
  voicemail: 'fa-voicemail',
}

const BLANK_FILTERS = {
  direction: '',
  status: '',
  caller: '',
  destination: '',
  date_from: '',
  date_to: '',
  extension: '',
}

export default function CallHistory() {
  const [records, setRecords] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [perPage, setPerPage] = useState(25)
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState({ ...BLANK_FILTERS })
  const [applied, setApplied] = useState({ ...BLANK_FILTERS })
  const [stats, setStats] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const api = useCallback(async (action, extra = {}) => {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: API_TOKEN, action, ...extra }),
    })
    return res.json()
  }, [])

  // Fetch CDR records
  const fetchRecords = useCallback(async (pg = page, pp = perPage, f = applied) => {
    setLoading(true)
    const payload = { page: pg, per_page: pp }
    if (f.direction) payload.direction = f.direction
    if (f.status) payload.status = f.status
    if (f.caller) payload.caller = f.caller
    if (f.destination) payload.destination = f.destination
    if (f.date_from) payload.date_from = f.date_from
    if (f.date_to) payload.date_to = f.date_to
    if (f.extension) payload.extension = f.extension
    const data = await api('cdr_list', payload)
    if (data.ok) {
      setRecords(data.records || [])
      setTotal(data.total || 0)
      setPages(data.pages || 1)
    }
    setLoading(false)
  }, [api, page, perPage, applied])

  // Fetch stats
  const fetchStats = useCallback(async () => {
    const data = await api('cdr_stats', { days: 30 })
    if (data.ok) setStats(data)
  }, [api])

  useEffect(() => { fetchStats() }, [fetchStats])
  useEffect(() => { fetchRecords(page, perPage, applied) }, [page, perPage, applied])

  // Search
  function doSearch() {
    setPage(1)
    setApplied({ ...filters })
  }

  function doClear() {
    setFilters({ ...BLANK_FILTERS })
    setPage(1)
    setApplied({ ...BLANK_FILTERS })
  }

  // Detail modal
  async function openDetail(uuid) {
    setDetailLoading(true)
    setDetail({})
    const data = await api('cdr_detail', { xml_cdr_uuid: uuid })
    if (data.ok) setDetail(data.record)
    else setDetail(null)
    setDetailLoading(false)
  }

  // Stats summary
  const totalCalls = stats?.summary?.reduce((a, s) => a + parseInt(s.count || 0), 0) || 0
  const answeredRow = stats?.summary?.find(s => s.direction === 'local') || {}
  const inboundRow = stats?.summary?.find(s => s.direction === 'inbound') || {}
  const missedTotal = stats?.summary?.reduce((a, s) => a + parseInt(s.missed || 0), 0) || 0
  const avgDur = stats?.summary?.reduce((a, s) => {
    const c = parseInt(s.count || 0)
    const d = parseFloat(s.avg_duration || 0)
    return { sum: a.sum + d * c, cnt: a.cnt + c }
  }, { sum: 0, cnt: 0 }) || { sum: 0, cnt: 0 }
  const avgDurSec = avgDur.cnt > 0 ? Math.round(avgDur.sum / avgDur.cnt) : 0

  // Pagination range
  const pageNums = []
  const start = Math.max(1, page - 2)
  const end = Math.min(pages, page + 2)
  for (let i = start; i <= end; i++) pageNums.push(i)

  return (
    <div className="ch-page">
      {/* Header */}
      <div className="ch-header">
        <div>
          <div className="ch-title">
            <i className="fa-solid fa-clock-rotate-left" />
            Call Detail Records
            <span className="ch-count">{total}</span>
          </div>
          <div className="ch-sub">View and search call history across all extensions</div>
        </div>
      </div>

      {/* Stats */}
      <div className="ch-stats">
        <div className="ch-stat-card">
          <div className="ch-stat-icon total"><i className="fa-solid fa-phone" /></div>
          <div className="ch-stat-info">
            <span className="ch-stat-value">{totalCalls}</span>
            <span className="ch-stat-label">Total Calls (30d)</span>
          </div>
        </div>
        <div className="ch-stat-card">
          <div className="ch-stat-icon answered"><i className="fa-solid fa-phone-volume" /></div>
          <div className="ch-stat-info">
            <span className="ch-stat-value">{parseInt(answeredRow.count || 0) + parseInt(inboundRow.count || 0)}</span>
            <span className="ch-stat-label">Answered</span>
          </div>
        </div>
        <div className="ch-stat-card">
          <div className="ch-stat-icon missed"><i className="fa-solid fa-phone-slash" /></div>
          <div className="ch-stat-info">
            <span className="ch-stat-value">{missedTotal}</span>
            <span className="ch-stat-label">Missed</span>
          </div>
        </div>
        <div className="ch-stat-card">
          <div className="ch-stat-icon avg"><i className="fa-solid fa-stopwatch" /></div>
          <div className="ch-stat-info">
            <span className="ch-stat-value">{formatDuration(avgDurSec)}</span>
            <span className="ch-stat-label">Avg Duration</span>
          </div>
        </div>
        <div className="ch-stat-card">
          <div className="ch-stat-icon inbound"><i className="fa-solid fa-arrow-down" /></div>
          <div className="ch-stat-info">
            <span className="ch-stat-value">{parseInt(inboundRow.count || 0)}</span>
            <span className="ch-stat-label">Inbound</span>
          </div>
        </div>
        <div className="ch-stat-card">
          <div className="ch-stat-icon outbound"><i className="fa-solid fa-arrows-left-right" /></div>
          <div className="ch-stat-info">
            <span className="ch-stat-value">{parseInt(answeredRow.count || 0)}</span>
            <span className="ch-stat-label">Local/Internal</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="ch-filters">
        <div className="ch-filter-group">
          <label>Direction</label>
          <select value={filters.direction} onChange={e => setFilters(f => ({ ...f, direction: e.target.value }))}>
            <option value="">All</option>
            <option value="inbound">Inbound</option>
            <option value="outbound">Outbound</option>
            <option value="local">Local</option>
          </select>
        </div>
        <div className="ch-filter-group">
          <label>Status</label>
          <select value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}>
            <option value="">All</option>
            <option value="answered">Answered</option>
            <option value="missed">Missed</option>
            <option value="no_answer">No Answer</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="voicemail">Voicemail</option>
          </select>
        </div>
        <div className="ch-filter-group">
          <label>Extension</label>
          <input type="text" placeholder="e.g. 1002" value={filters.extension}
            onChange={e => setFilters(f => ({ ...f, extension: e.target.value }))} />
        </div>
        <div className="ch-filter-group">
          <label>Caller</label>
          <input type="text" placeholder="Name or number" value={filters.caller}
            onChange={e => setFilters(f => ({ ...f, caller: e.target.value }))} />
        </div>
        <div className="ch-filter-group">
          <label>Destination</label>
          <input type="text" placeholder="Number" value={filters.destination}
            onChange={e => setFilters(f => ({ ...f, destination: e.target.value }))} />
        </div>
        <div className="ch-filter-group">
          <label>From</label>
          <input type="date" value={filters.date_from}
            onChange={e => setFilters(f => ({ ...f, date_from: e.target.value }))} />
        </div>
        <div className="ch-filter-group">
          <label>To</label>
          <input type="date" value={filters.date_to}
            onChange={e => setFilters(f => ({ ...f, date_to: e.target.value }))} />
        </div>
        <button className="ch-btn-search" onClick={doSearch}>
          <i className="fa-solid fa-magnifying-glass" /> Search
        </button>
        <button className="ch-btn-clear" onClick={doClear}>
          <i className="fa-solid fa-rotate-left" /> Clear
        </button>
      </div>

      {/* Table */}
      <div className="ch-card">
        {loading ? (
          <div className="ch-loading">
            <i className="fa-solid fa-spinner" /> Loading records...
          </div>
        ) : records.length === 0 ? (
          <div className="ch-empty">
            <i className="fa-solid fa-phone-slash" />
            <span>No call records found</span>
          </div>
        ) : (
          <>
            <table className="ch-table">
              <thead>
                <tr>
                  <th>Direction</th>
                  <th>Caller</th>
                  <th>Destination</th>
                  <th>Date / Time</th>
                  <th>Duration</th>
                  <th>Status</th>
                  <th>Hangup</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {records.map(r => (
                  <tr key={r.xml_cdr_uuid} onClick={() => openDetail(r.xml_cdr_uuid)}>
                    <td>
                      <span className={`ch-dir ${r.direction || 'local'}`}>
                        <i className={`fa-solid ${DIR_ICONS[r.direction] || 'fa-arrows-left-right'}`} />
                        {r.direction || 'local'}
                      </span>
                    </td>
                    <td>
                      <div className="ch-caller">
                        <span className="ch-caller-name">{r.caller_id_name || r.caller_id_number || '-'}</span>
                        {r.caller_id_name && r.caller_id_number && r.caller_id_name !== r.caller_id_number && (
                          <span className="ch-caller-num">{r.caller_id_number}</span>
                        )}
                      </div>
                    </td>
                    <td>{r.destination_number || '-'}</td>
                    <td>
                      <div className="ch-caller">
                        <span className="ch-caller-name">{formatDate(r.start_stamp)}</span>
                        <span className="ch-caller-num">{formatTime(r.start_stamp)}</span>
                      </div>
                    </td>
                    <td>
                      <span className="ch-duration">
                        <i className="fa-regular fa-clock" />
                        {formatDuration(r.duration)}
                      </span>
                    </td>
                    <td>
                      <span className={`ch-status ${(r.status || r.hangup_cause === 'NORMAL_CLEARING' ? 'answered' : 'failed').replace(/ /g, '_')}`}>
                        {r.status ? (
                          <>
                            <i className={`fa-solid ${STATUS_ICONS[r.status] || 'fa-circle-question'}`} />
                            {r.status.replace(/_/g, ' ')}
                          </>
                        ) : (
                          <>
                            <i className={`fa-solid ${r.hangup_cause === 'NORMAL_CLEARING' ? 'fa-phone' : 'fa-circle-xmark'}`} />
                            {r.hangup_cause === 'NORMAL_CLEARING' ? 'answered' : 'failed'}
                          </>
                        )}
                      </span>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-2)' }}>
                      {(r.hangup_cause || '').replace(/_/g, ' ').toLowerCase()}
                    </td>
                    <td>
                      {r.record_name && (
                        <span className="ch-play-btn" onClick={e => { e.stopPropagation() }} title="Recording available">
                          <i className="fa-solid fa-play" />
                        </span>
                      )}
                      {r.voicemail_message && (
                        <i className="fa-solid fa-voicemail" style={{ color: '#8b5cf6', fontSize: 13 }} title="Voicemail" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Pagination */}
            <div className="ch-pagination">
              <div className="ch-page-info">
                <span>Showing {((page - 1) * perPage) + 1}–{Math.min(page * perPage, total)} of {total}</span>
                <div className="ch-per-page">
                  <select value={perPage} onChange={e => { setPerPage(parseInt(e.target.value)); setPage(1) }}>
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                  <span>per page</span>
                </div>
              </div>
              <div className="ch-page-btns">
                <button className="ch-page-btn" disabled={page <= 1} onClick={() => setPage(1)} title="First">
                  <i className="fa-solid fa-angles-left" />
                </button>
                <button className="ch-page-btn" disabled={page <= 1} onClick={() => setPage(p => p - 1)} title="Previous">
                  <i className="fa-solid fa-chevron-left" />
                </button>
                {pageNums.map(n => (
                  <button key={n} className={`ch-page-btn${n === page ? ' active' : ''}`} onClick={() => setPage(n)}>
                    {n}
                  </button>
                ))}
                <button className="ch-page-btn" disabled={page >= pages} onClick={() => setPage(p => p + 1)} title="Next">
                  <i className="fa-solid fa-chevron-right" />
                </button>
                <button className="ch-page-btn" disabled={page >= pages} onClick={() => setPage(pages)} title="Last">
                  <i className="fa-solid fa-angles-right" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Detail Modal */}
      {detail !== null && (
        <div className="ch-overlay" onClick={() => setDetail(null)}>
          <div className="ch-modal" onClick={e => e.stopPropagation()}>
            <div className="ch-modal-head">
              <span className="ch-modal-title">
                <i className="fa-solid fa-phone" /> Call Detail Record
              </span>
              <button className="ch-modal-close" onClick={() => setDetail(null)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="ch-modal-body">
              {detailLoading ? (
                <div className="ch-loading">
                  <i className="fa-solid fa-spinner" /> Loading details...
                </div>
              ) : detail && detail.xml_cdr_uuid ? (
                <>
                  {/* Call Info */}
                  <div className="ch-detail-section">
                    <div className="ch-detail-section-title">
                      <i className="fa-solid fa-phone" /> Call Information
                    </div>
                    <div className="ch-detail-grid">
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Direction</span>
                        <span className="ch-detail-value">
                          <span className={`ch-dir ${detail.direction || 'local'}`}>
                            <i className={`fa-solid ${DIR_ICONS[detail.direction] || 'fa-arrows-left-right'}`} />
                            {detail.direction || 'local'}
                          </span>
                        </span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Status</span>
                        <span className="ch-detail-value">
                          <span className={`ch-status ${detail.status || 'unknown'}`}>
                            <i className={`fa-solid ${STATUS_ICONS[detail.status] || 'fa-circle-question'}`} />
                            {(detail.status || 'unknown').replace(/_/g, ' ')}
                          </span>
                        </span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Caller ID</span>
                        <span className="ch-detail-value">{detail.caller_id_name || '-'} ({detail.caller_id_number || '-'})</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Destination</span>
                        <span className="ch-detail-value">{detail.destination_number || '-'}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Caller Destination</span>
                        <span className="ch-detail-value">{detail.caller_destination || '-'}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Last Application</span>
                        <span className="ch-detail-value">{detail.last_app || '-'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Timing */}
                  <div className="ch-detail-section">
                    <div className="ch-detail-section-title">
                      <i className="fa-solid fa-clock" /> Timing
                    </div>
                    <div className="ch-detail-grid">
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Start</span>
                        <span className="ch-detail-value">{formatDateTime(detail.start_stamp)}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Answer</span>
                        <span className="ch-detail-value">{formatDateTime(detail.answer_stamp)}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">End</span>
                        <span className="ch-detail-value">{formatDateTime(detail.end_stamp)}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Duration</span>
                        <span className="ch-detail-value">{formatDuration(detail.duration)}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Billable Seconds</span>
                        <span className="ch-detail-value">{formatDuration(detail.billsec)}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">PDD (ms)</span>
                        <span className="ch-detail-value">{detail.pdd_ms || '0'}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Hold Time</span>
                        <span className="ch-detail-value">{formatDuration(detail.hold_accum_seconds)}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Wait (Queue)</span>
                        <span className="ch-detail-value">{formatDuration(detail.waitsec)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Technical */}
                  <div className="ch-detail-section">
                    <div className="ch-detail-section-title">
                      <i className="fa-solid fa-gear" /> Technical Details
                    </div>
                    <div className="ch-detail-grid">
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Hangup Cause</span>
                        <span className="ch-detail-value">{(detail.hangup_cause || '-').replace(/_/g, ' ')}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Q.850 Code</span>
                        <span className="ch-detail-value">{detail.hangup_cause_q850 || '-'}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">SIP Disposition</span>
                        <span className="ch-detail-value">{detail.sip_hangup_disposition || '-'}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Leg</span>
                        <span className="ch-detail-value">{detail.leg === 'a' ? 'A-Leg (originator)' : detail.leg === 'b' ? 'B-Leg (terminator)' : '-'}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Read Codec</span>
                        <span className="ch-detail-value mono">{detail.read_codec || '-'} {detail.read_rate ? `(${detail.read_rate}Hz)` : ''}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Write Codec</span>
                        <span className="ch-detail-value mono">{detail.write_codec || '-'} {detail.write_rate ? `(${detail.write_rate}Hz)` : ''}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">MOS Score</span>
                        <span className="ch-detail-value">{detail.rtp_audio_in_mos ? parseFloat(detail.rtp_audio_in_mos).toFixed(2) : '-'}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Network Address</span>
                        <span className="ch-detail-value mono">{detail.network_addr || '-'}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Remote Media IP</span>
                        <span className="ch-detail-value mono">{detail.remote_media_ip || '-'}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">SIP Call ID</span>
                        <span className="ch-detail-value mono">{detail.sip_call_id || '-'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Queue Info (if applicable) */}
                  {(detail.cc_queue || detail.cc_agent) && (
                    <div className="ch-detail-section">
                      <div className="ch-detail-section-title">
                        <i className="fa-solid fa-headset" /> Queue Information
                      </div>
                      <div className="ch-detail-grid">
                        <div className="ch-detail-item">
                          <span className="ch-detail-label">Queue</span>
                          <span className="ch-detail-value">{(detail.cc_queue || '-').replace(/@.*$/, '')}</span>
                        </div>
                        <div className="ch-detail-item">
                          <span className="ch-detail-label">Agent</span>
                          <span className="ch-detail-value">{(detail.cc_agent || '-').replace(/@.*$/, '')}</span>
                        </div>
                        <div className="ch-detail-item">
                          <span className="ch-detail-label">CC Side</span>
                          <span className="ch-detail-value">{detail.cc_side || '-'}</span>
                        </div>
                        <div className="ch-detail-item">
                          <span className="ch-detail-label">Cancel Reason</span>
                          <span className="ch-detail-value">{detail.cc_cancel_reason || '-'}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* UUID Reference */}
                  <div className="ch-detail-section">
                    <div className="ch-detail-section-title">
                      <i className="fa-solid fa-fingerprint" /> Identifiers
                    </div>
                    <div className="ch-detail-grid">
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">CDR UUID</span>
                        <span className="ch-detail-value mono" style={{ fontSize: 11 }}>{detail.xml_cdr_uuid}</span>
                      </div>
                      <div className="ch-detail-item">
                        <span className="ch-detail-label">Bridge UUID</span>
                        <span className="ch-detail-value mono" style={{ fontSize: 11 }}>{detail.bridge_uuid || '-'}</span>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="ch-empty">
                  <i className="fa-solid fa-circle-exclamation" />
                  <span>Could not load call details</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
