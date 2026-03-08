import { useState } from 'react'
import { useGoogleLogin } from '@react-oauth/google'
import { useAuth } from '../auth/AuthContext'
import './Login.css'

const ENV = import.meta.env
const configured = {
  msal:   !!ENV.VITE_MSAL_CLIENT_ID   && !ENV.VITE_MSAL_CLIENT_ID.startsWith('YOUR_'),
  google: !!ENV.VITE_GOOGLE_CLIENT_ID && !ENV.VITE_GOOGLE_CLIENT_ID.startsWith('YOUR_'),
  yahoo:  !!ENV.VITE_YAHOO_CLIENT_ID  && !ENV.VITE_YAHOO_CLIENT_ID.startsWith('YOUR_'),
  apple:  !!ENV.VITE_APPLE_CLIENT_ID  && !ENV.VITE_APPLE_CLIENT_ID.startsWith('YOUR_'),
}

const PROVIDERS = [
  {
    key:    'google',
    label:  'Google',
    icon:   'fa-brands fa-google',
    color:  '#ea4335',
  },
  {
    key:    'hotmail',
    label:  'Hotmail',
    icon:   'fa-brands fa-microsoft',
    color:  '#0078d4',
  },
  {
    key:    'yahoo',
    label:  'Yahoo Mail',
    icon:   'fa-brands fa-yahoo',
    color:  '#6001d2',
  },
  {
    key:    'apple',
    label:  'iCloud',
    icon:   'fa-brands fa-apple',
    color:  '#999',
  },
]

export default function Login() {
  const auth = useAuth()
  const [loading, setLoading] = useState(null)
  const [error,   setError]   = useState('')
  const [localEmail,    setLocalEmail]    = useState('')
  const [localPassword, setLocalPassword] = useState('')
  const [showPassword,  setShowPassword]  = useState(false)

  const withLoading = (key, fn) => async () => {
    setError('')
    setLoading(key)
    try { await fn() } catch { /* errors handled in AuthContext */ }
    setLoading(null)
  }

  const googleLogin = useGoogleLogin({
    onSuccess: (tokenRes) => auth.loginGoogle(tokenRes),
    onError:   ()         => setError('Google sign-in failed. Please try again.'),
  })

  async function handleLocalLogin(e) {
    e.preventDefault()
    setError('')
    const ok = await auth.loginLocal(localEmail, localPassword)
    if (!ok) {
      setError('Invalid email or password.')
    }
  }

  async function handleProvider(key) {
    setError('')
    // Show setup message if provider not yet configured
    const notReady = {
      google:  !configured.google && 'Google — add VITE_GOOGLE_CLIENT_ID to .env',
      hotmail: !configured.msal   && 'Hotmail — add VITE_MSAL_CLIENT_ID to .env',
      yahoo:   !configured.yahoo  && 'Yahoo Mail — add VITE_YAHOO_CLIENT_ID to .env',
      apple:   !configured.apple  && 'iCloud — add VITE_APPLE_CLIENT_ID to .env',
    }
    if (notReady[key]) { setError(`Not configured: ${notReady[key]}`); return }

    setLoading(key)
    try {
      switch (key) {
        case 'google':  await googleLogin(); break
        case 'hotmail': await auth.loginHotmail(); break
        case 'yahoo':   auth.loginYahoo(); break   // redirect — no await
        case 'apple':   setError('iCloud sign-in requires Apple Developer configuration.'); break
        default: break
      }
    } catch { /* handled in context */ }
    setLoading(null)
  }

  return (
    <div className="login-shell">
      {/* Left panel — owl image */}
      <div className="login-brand" />

      {/* Right panel — login form */}
      <div className="login-panel">
        <div className="login-card">
          <div className="login-header">
            <p>Access your Workspace Hub account</p>
          </div>

          {/* Primary — M365 */}
          <button
            className="btn-m365"
            onClick={configured.msal
              ? withLoading('m365', auth.loginM365)
              : () => setError('Microsoft 365 — add VITE_MSAL_CLIENT_ID to .env')}
            disabled={!!loading}
          >
            {loading === 'm365'
              ? <i className="fa-solid fa-circle-notch fa-spin" />
              : <i className="fa-brands fa-microsoft" />
            }
            <span>Continue with Microsoft 365</span>
          </button>

          {/* Divider */}
          <div className="login-divider">
            <span>or sign in with email</span>
          </div>

          {/* Local superuser login */}
          <form className="local-login-form" onSubmit={handleLocalLogin}>
            <div className="local-field">
              <i className="fa-solid fa-envelope" />
              <input
                type="email"
                placeholder="Email address"
                value={localEmail}
                onChange={e => setLocalEmail(e.target.value)}
                disabled={!!loading}
                autoComplete="email"
                required
              />
            </div>
            <div className="local-field">
              <i className="fa-solid fa-lock" />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Password"
                value={localPassword}
                onChange={e => setLocalPassword(e.target.value)}
                disabled={!!loading}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="local-toggle-pw"
                onClick={() => setShowPassword(v => !v)}
                tabIndex={-1}
              >
                <i className={showPassword ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'} />
              </button>
            </div>
            <button type="submit" className="btn-local-signin" disabled={!!loading}>
              {loading === 'local'
                ? <i className="fa-solid fa-circle-notch fa-spin" />
                : <i className="fa-solid fa-right-to-bracket" />
              }
              <span>Sign In</span>
            </button>
          </form>

          {/* Divider */}
          <div className="login-divider">
            <span>or continue with</span>
          </div>

          {/* Secondary providers grid */}
          <div className="providers-grid">
            {PROVIDERS.map(p => (
              <button
                key={p.key}
                className="btn-provider"
                onClick={() => handleProvider(p.key)}
                disabled={!!loading}
                title={`Sign in with ${p.label}`}
              >
                {loading === p.key
                  ? <i className="fa-solid fa-circle-notch fa-spin" />
                  : <i className={p.icon} style={{ color: p.color }} />
                }
                <span>{p.label}</span>
              </button>
            ))}
          </div>

          {/* Error */}
          {error && (
            <div className="login-error">
              <i className="fa-solid fa-triangle-exclamation" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer */}
          <p className="login-footer">
            By signing in you agree to our{' '}
            <a href="#">Terms of Service</a> and{' '}
            <a href="#">Privacy Policy</a>
          </p>
        </div>
      </div>
    </div>
  )
}
