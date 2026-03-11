import { createContext, useContext, useState, useEffect } from 'react'
import { useMsal } from '@azure/msal-react'
import { M365_REQUEST, HOTMAIL_REQUEST, msalEnabled } from './msalConfig'

const AuthContext = createContext(null)
const STORAGE_KEY = 'ws_auth_user'

function parseJwt(token) {
  try {
    return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const msal = msalEnabled ? useMsal() : { instance: null, accounts: [] }
  const { instance, accounts } = msal

  const [user, setUser] = useState(() => {
    try {
      const stored = sessionStorage.getItem(STORAGE_KEY)
      return stored ? JSON.parse(stored) : null
    } catch {
      return null
    }
  })

  // Sync MSAL accounts (handles page reload after popup redirect)
  useEffect(() => {
    if (accounts.length > 0 && !user) {
      const acct = accounts[0]
      saveUser({
        name:     acct.name || acct.username,
        email:    acct.username,
        avatar:   null,
        provider: acct.tenantId === '9188040d-6c67-4c5b-b112-36a304b66dad' ? 'hotmail' : 'm365',
      })
    }
  }, [accounts])

  function saveUser(userData) {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(userData))
    setUser(userData)
  }

  function updateUser(partial) {
    setUser(prev => {
      const updated = { ...prev, ...partial }
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
      return updated
    })
  }

  const msalReady = !!import.meta.env.VITE_MSAL_CLIENT_ID &&
    !import.meta.env.VITE_MSAL_CLIENT_ID.startsWith('YOUR_')

  // ── Microsoft M365 (work/school accounts) ──
  async function loginM365() {
    if (!msalReady) { console.warn('[auth] Set VITE_MSAL_CLIENT_ID in .env to enable M365 login'); return }
    try {
      const result = await instance.loginPopup(M365_REQUEST)
      saveUser({
        name:     result.account.name || result.account.username,
        email:    result.account.username,
        avatar:   null,
        provider: 'm365',
      })
    } catch (e) {
      if (e.errorCode !== 'user_cancelled') console.error('[auth] M365 failed:', e.message)
    }
  }

  // ── Microsoft Hotmail / Outlook personal accounts ──
  async function loginHotmail() {
    if (!msalReady) { console.warn('[auth] Set VITE_MSAL_CLIENT_ID in .env to enable Hotmail login'); return }
    try {
      const result = await instance.loginPopup(HOTMAIL_REQUEST)
      saveUser({
        name:     result.account.name || result.account.username,
        email:    result.account.username,
        avatar:   null,
        provider: 'hotmail',
      })
    } catch (e) {
      if (e.errorCode !== 'user_cancelled') console.error('[auth] Hotmail failed:', e.message)
    }
  }

  // ── Google (called with access_token from useGoogleLogin hook) ──
  async function loginGoogle(tokenResponse) {
    try {
      const res  = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
      })
      const info = await res.json()
      saveUser({
        name:     info.name,
        email:    info.email,
        avatar:   info.picture,
        provider: 'google',
      })
    } catch (e) {
      console.error('[auth] Google userinfo failed:', e.message)
    }
  }

  // ── Yahoo OAuth 2.0 redirect ──
  // After redirect back, server/backend must exchange the code.
  // The user is set via setUserFromCallback() on the callback page.
  function loginYahoo() {
    const clientId   = import.meta.env.VITE_YAHOO_CLIENT_ID
    const redirectUri = encodeURIComponent(window.location.origin)
    const state       = crypto.randomUUID()
    sessionStorage.setItem('oauth_state',    state)
    sessionStorage.setItem('oauth_provider', 'yahoo')
    window.location.href =
      `https://api.login.yahoo.com/oauth2/request_auth` +
      `?client_id=${clientId}&redirect_uri=${redirectUri}` +
      `&response_type=code&scope=openid%20profile%20email&state=${state}&nonce=${crypto.randomUUID()}`
  }

  // ── Apple / iCloud ──
  // Called with the parsed ID token payload from react-apple-signin-auth
  function loginApple(response) {
    if (!response?.authorization?.id_token) return
    const payload = parseJwt(response.authorization.id_token)
    if (!payload) return
    const name = response.user
      ? `${response.user.name?.firstName ?? ''} ${response.user.name?.lastName ?? ''}`.trim()
      : payload.email
    saveUser({ name, email: payload.email, avatar: null, provider: 'apple' })
  }

  // ── Handle OAuth callback code (Yahoo) ──
  function setUserFromCallback(userData) {
    saveUser(userData)
  }

  // ── Local accounts — authenticated via PostgreSQL ws_users table ──
  const API_URL = '/pbx/app/workspace/user_api.php'
  const API_TOKEN = 'ws-fusion-2026-token'

  async function loginLocal(email, password) {
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: API_TOKEN, action: 'ws_users_auth', email, password }),
      })
      const data = await res.json()
      if (!data.ok) return false
      saveUser({ name: data.user.name, email: data.user.email, avatar: null, provider: 'local', role: data.user.role })
      return true
    } catch (e) {
      console.error('[auth] Login failed:', e.message)
      return false
    }
  }

  // ── Logout ──
  async function logout() {
    if (user?.email) {
      fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: API_TOKEN, action: 'ws_users_logout', email: user.email }),
      }).catch(() => {})
    }
    sessionStorage.removeItem(STORAGE_KEY)
    if (user?.provider === 'm365' || user?.provider === 'hotmail') {
      try { await instance.logoutPopup() } catch { /* ignore */ }
    }
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{
      user,
      loginM365,
      loginHotmail,
      loginGoogle,
      loginYahoo,
      loginApple,
      loginLocal,
      setUserFromCallback,
      updateUser,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
