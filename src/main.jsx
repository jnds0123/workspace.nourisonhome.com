import { createRoot } from 'react-dom/client'
import { MsalProvider } from '@azure/msal-react'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { msalInstance, msalEnabled } from './auth/msalConfig'
import { AuthProvider } from './auth/AuthContext'
import './index.css'
import App from './App.jsx'

function mount() {
  const app = (
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID || ''}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </GoogleOAuthProvider>
  )

  createRoot(document.getElementById('root')).render(
    msalEnabled
      ? <MsalProvider instance={msalInstance}>{app}</MsalProvider>
      : app,
  )
}

if (msalEnabled) {
  msalInstance.initialize()
    .then(mount)
    .catch((err) => {
      console.warn('[msal] Initialization failed:', err.message)
      mount()
    })
} else {
  console.info('[msal] No VITE_MSAL_CLIENT_ID configured — MSAL disabled')
  mount()
}
