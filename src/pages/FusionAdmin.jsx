import { useEffect, useRef, useState } from 'react'
import './FusionAdmin.css'

const AUTO_LOGIN_URL = '/pbx/autologin.php?token=ws-fusion-2026-token'

const FUSION_DARK = `
  a.menu_brand_image, #menu_side_state_hidden_button, div#body_header { display: none !important; }
  #ws-admin-brand { display: flex !important; align-items: center; height: 60px; padding: 0 16px; text-decoration: none; color: #818cf8 !important; overflow: hidden; cursor: pointer; }
  #ws-admin-brand:hover { color: #a5b4fc !important; }
  #background-color { background: #0f1117 !important; }
  div#body_header { background-color: #1a1b2e !important; box-shadow: 0 2px 7px #000 !important; }
  div#body_header a { color: #818cf8 !important; }
  div#body_header a:hover { color: #a5b4fc !important; }
  div#body_header_user_menu { background-color: #1a1b2e !important; border-color: #2a2b45 !important; box-shadow: 0 2px 7px #000 !important; }
  div#body_header_user_menu a { color: #ffffff !important; }
  div.widget div.hud_box:first-of-type { background: #1a1b2e !important; box-shadow: 0 2px 7px rgba(0,0,0,0.5) !important; }
  div.hud_box { border-color: #2a2b45 !important; }
  div.hud_box:hover { border-color: #3a3b5a !important; }
  div.hud_details { background: #1a1b2e !important; }
  span.hud_title { color: #ffffff !important; }
  span.hud_stat  { color: #818cf8 !important; }
  span.hud_stat_title { color: #9090b8 !important; }
  th.hud_heading { color: #818cf8 !important; }
  div.action_bar.scroll { background: rgba(15,17,23,0.92) !important; }
  div.action_bar > div.heading b, .title, b { color: #a5b4fc !important; }
  pre { color: #9090b8 !important; }
  #domains_block, #domains_list { background: #1a1b2e !important; border-color: #2a2b45 !important; }
  .list-header > th { color: #818cf8 !important; border-bottom-color: #2a2b45 !important; background: #1a1b2e !important; }
  .list-row:nth-child(odd)  > :not(.action-button) { background: #1a1b2e !important; }
  .list-row:nth-child(even) > :not(.action-button) { background: #15162a !important; }
  .list-row > td:not(.action-button) { color: #ffffff !important; border-bottom-color: #2a2b45 !important; }
  .list-row:hover > td,
  .list-row:nth-child(odd):hover  > :not(.action-button),
  .list-row:nth-child(even):hover > :not(.action-button) { background: #22244a !important; }
  .list tr td a, .list tr td button.btn.btn-link { color: #818cf8 !important; }
  .list tr:hover td:not(.no-link), .list tr:hover td:not(.no-link) a { color: #a5b4fc !important; }
  table.tr_hover tr td { background: #1a1b2e !important; color: #ffffff !important; }
  table.tr_hover tr:hover td { background: #22244a !important; }
  .vtable, .vtablerow { background: #1a1d24 !important; color: #ffffff !important; border-color: #2a2f3a !important; }
  .vncell, .vncellreq { background: #252a32 !important; color: #ffffff !important; border-color: #2a2f3a !important; }
  .vncellcol, .vncellcolreq { background: #252a32 !important; color: #a5b4fc !important; border-color: #2a2f3a !important; }
  div.card { background-color: #1e2128 !important; border: 1px solid #2a2f3a !important; box-shadow: 0 2px 7px rgba(0,0,0,0.5) !important; }
  .list-header > th { color: #ffffff !important; border-bottom-color: #2a2f3a !important; background: #1e2128 !important; }
  .row_style0, .row_style1 { background: #1a1d24 !important; color: #ffffff !important; border-color: #2a2f3a !important; }
  .row_style_slim, .row_stylebg { background: #252a32 !important; color: #ffffff !important; border-color: #2a2f3a !important; }
  body, #main_content { background: #0f1117 !important; color: #ffffff !important; }
  p, td, th, label, span:not(.badge):not([class*="fa-"]) { color: inherit; }
  a:not([class*="btn"]):not([class*="menu_side"]):not(#ws-admin-brand) { color: #818cf8; }
  table:not(.hud_table) { background: #1a1d24 !important; color: #ffffff !important; }
  table:not(.hud_table) td, table:not(.hud_table) th { background: inherit; color: #ffffff !important; border-color: #2a2f3a !important; }
  .action_bar { background: #1e2128 !important; border-color: #2a2f3a !important; }
  div.alert, .alert { background: #1e2128 !important; color: #ffffff !important; border-color: #2a2f3a !important; }
  .modal-content, .modal-header, .modal-body, .modal-footer { background: #1e2128 !important; color: #ffffff !important; border-color: #2a2f3a !important; }
  .dropdown-menu { background: #1e2128 !important; border-color: #2a2f3a !important; }
  .dropdown-menu a, .dropdown-item { color: #ffffff !important; background: transparent !important; }
  .dropdown-menu a:hover, .dropdown-item:hover { background: #252a32 !important; }
  .pagination .page-link { background: #1e2128 !important; color: #818cf8 !important; border-color: #2a2f3a !important; }
  .pagination .page-item.active .page-link { background: #252a32 !important; }
  footer, .footer { background: #0f1117 !important; color: #9090b8 !important; border-color: #2a2f3a !important; }
  input[type=text], input[type=password], input[type=email], select, textarea {
    background: #0f1117 !important; color: #ffffff !important; border-color: #2a2f3a !important;
  }
  input[type=file] { color: #ffffff !important; }
  input[type=submit], input[type=button] { background: #252a32 !important; color: #ffffff !important; border-color: #3a424f !important; }
  hr { border-color: #2a2f3a !important; }
`

const FUSION_LIGHT = `
  a.menu_brand_image, #menu_side_state_hidden_button, div#body_header { display: none !important; }
  #ws-admin-brand { display: flex !important; align-items: center; height: 60px; padding: 0 16px; text-decoration: none; color: #004083 !important; overflow: hidden; cursor: pointer; }
  #ws-admin-brand:hover { color: #3164ad !important; }
  #background-color { background: #f2f4f5 !important; }
  div#body_header { background-color: #ffffff !important; box-shadow: 0 2px 7px #d0d8e5 !important; }
  div#body_header a { color: #004083 !important; }
  div#body_header_user_menu { background-color: #ffffff !important; border-color: #e1e6ee !important; }
  div.widget div.hud_box:first-of-type { background: #ffffff !important; }
  div.hud_box { border-color: #ffffff !important; }
  div.hud_details { background: #ffffff !important; }
  span.hud_title { color: #444 !important; }
  span.hud_stat  { color: #444 !important; }
  th.hud_heading { color: #3164ad !important; }
  .list-header > th { color: #000000 !important; border-bottom-color: #a4aebf !important; background: none !important; }
  div.card { border: 1px solid #d0d8e5 !important; }
  .list-row:nth-child(odd)  > :not(.action-button) { background: #ffffff !important; }
  .list-row:nth-child(even) > :not(.action-button) { background: #f2f4f6 !important; }
  body, #main_content { background: #f2f4f5 !important; color: #000000 !important; }
  td, th, p, label { color: #000000 !important; }
  table:not(.hud_table) { background: #ffffff !important; color: #000000 !important; }
  table:not(.hud_table) td, table:not(.hud_table) th { background: inherit; color: #000000 !important; border-color: #e5e9f0 !important; }
  div.card { background-color: #ffffff !important; }
  .vtable, .vtablerow { background: #ffffff !important; color: #000000 !important; border-color: #e5e9f0 !important; }
  .vncell, .vncellreq { background: #f2f4f7 !important; color: #000000 !important; border-color: #e5e9f0 !important; }
  .vncellcol, .vncellcolreq { background: #f2f4f7 !important; color: #000000 !important; border-color: #e5e9f0 !important; }
  .row_style0, .row_style1 { background: #f2f4f6 !important; color: #000000 !important; border-color: #e5e9f0 !important; }
  .row_style_slim, .row_stylebg { background: #f2f4f7 !important; color: #000000 !important; border-color: #e5e9f0 !important; }
  .action_bar { background: #ffffff !important; border-color: #e5e9f0 !important; }
  .list-row > td:not(.action-button) { color: #000000 !important; border-bottom-color: #e5e9f0 !important; }
  .list-row:hover > td,
  .list-row:nth-child(odd):hover  > :not(.action-button),
  .list-row:nth-child(even):hover > :not(.action-button) { background: #edeff2 !important; }
  .list tr td a { color: #004083 !important; }
  footer, .footer { background: #f2f4f5 !important; color: #666 !important; }
  input[type=text], input[type=password], input[type=email], select, textarea {
    background: #fff !important; color: #333 !important; border-color: #ccc !important;
  }
`

export default function FusionAdmin({ theme = 'dark' }) {
  const iframeRef = useRef(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(false)
  const retryRef  = useRef(false)

  function injectTheme() {
    try {
      const doc = iframeRef.current?.contentDocument
      if (!doc || !doc.head) return
      let style = doc.getElementById('ws-fusion-theme')
      if (!style) {
        style = doc.createElement('style')
        style.id = 'ws-fusion-theme'
        doc.head.appendChild(style)
      }
      style.textContent = theme === 'dark' ? FUSION_DARK : FUSION_LIGHT
    } catch { /* cross-origin guard */ }
  }

  function injectDOM() {
    try {
      const doc = iframeRef.current?.contentDocument
      if (!doc || !doc.body) return
      if (doc.getElementById('ws-admin-brand')) return
      const adminLink = doc.querySelector('#body_header a[title="admin"]')
      const brandSlot = doc.querySelector('a.menu_brand_image')
      if (!adminLink || !brandSlot) return
      const el = doc.createElement('a')
      el.id = 'ws-admin-brand'
      el.href = '/core/users/user_profile.php'
      el.title = 'admin'
      el.innerHTML = adminLink.innerHTML
      // Show/hide text based on side menu collapsed state
      const textSpan = el.querySelector('span')
      const container = doc.getElementById('menu_side_container')
      const syncText = () => {
        if (!textSpan || !container) return
        textSpan.style.display = parseInt(container.style.width) < 100 ? 'none' : ''
      }
      if (textSpan) textSpan.className = 'menu_side_item_title'
      syncText()
      if (container) {
        const observer = new doc.defaultView.MutationObserver(syncText)
        observer.observe(container, { attributes: true, attributeFilter: ['style'] })
      }
      brandSlot.parentNode.insertBefore(el, brandSlot)

      // Remove Home menu item and its sub-menu (contains Account Profile + Dashboard)
      doc.querySelectorAll('a.menu_side_item_main').forEach(item => {
        const span = item.querySelector('.menu_side_item_title')
        if (span && span.textContent.trim() === 'Home') {
          const m = (item.getAttribute('onclick') || '').match(/menu_side_item_toggle\('([^']+)'\)/)
          if (m) { const sub = doc.getElementById('sub_' + m[1]); if (sub) sub.remove() }
          item.remove()
        }
      })

      // Move Accounts to first position below admin brand
      doc.querySelectorAll('a.menu_side_item_main').forEach(item => {
        const span = item.querySelector('.menu_side_item_title')
        if (span && span.textContent.trim() === 'Accounts') {
          const m = (item.getAttribute('onclick') || '').match(/menu_side_item_toggle\('([^']+)'\)/)
          const subDiv = m ? doc.getElementById('sub_' + m[1]) : null
          el.after(item)
          if (subDiv) item.after(subDiv)
        }
      })

      // Remove the user menu dropdown and all logout links entirely
      const userMenu = doc.getElementById('body_header_user_menu')
      if (userMenu) userMenu.remove()
      doc.querySelectorAll('a[href="/logout.php"]').forEach(a => a.remove())

      // Remove header from DOM entirely so it leaves no gap
      const header = doc.getElementById('body_header')
      if (header) header.remove()
    } catch { /* cross-origin guard */ }
  }

  useEffect(() => {
    if (!loading) injectTheme()
  }, [theme, loading])

  useEffect(() => {
    setLoading(true)
    setError(false)
  }, [])

  return (
    <div className="fusion-shell">
      {loading && (
        <div className="fusion-loading">
          <i className="fa-solid fa-circle-notch fa-spin" />
          <span>Loading Telephony Services…</span>
        </div>
      )}
      {error && (
        <div className="fusion-error">
          <i className="fa-solid fa-triangle-exclamation" />
          <span>Could not load Telephony Services. <a href="https://fusion.jedapps.com" target="_blank" rel="noreferrer">Open directly</a></span>
        </div>
      )}
      <iframe
        ref={iframeRef}
        className={`fusion-iframe${loading ? ' fusion-hidden' : ''}`}
        src={AUTO_LOGIN_URL}
        title="Telephony Services"
        onLoad={() => {
          try {
            const doc = iframeRef.current?.contentDocument
            const onLoginPage = doc && !doc.querySelector('a.menu_brand_image') && !doc.getElementById('ws-admin-brand')
            if (onLoginPage && !retryRef.current) {
              retryRef.current = true
              iframeRef.current.src = AUTO_LOGIN_URL
              return
            }
          } catch { /* cross-origin guard */ }
          retryRef.current = false
          setLoading(false)
          injectDOM()
          injectTheme()
        }}
        onError={() => { setLoading(false); setError(true) }}
      />
    </div>
  )
}
