import { createRoot } from 'react-dom/client'
import { MsalProvider } from '@azure/msal-react'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { msalInstance } from './auth/msalConfig'
import { AuthProvider } from './auth/AuthContext'
import './index.css'
import App from './App.jsx'

function mount() {
  createRoot(document.getElementById('root')).render(
    <MsalProvider instance={msalInstance}>
      <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID || ''}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </GoogleOAuthProvider>
    </MsalProvider>,
  )
}

// MSAL requires initialize() before use, but if the client ID is not yet
// configured (placeholder value) we still mount the app so the UI is visible.
msalInstance.initialize()
  .then(mount)
  .catch((err) => {
    console.warn('[msal] Initialization skipped — configure VITE_MSAL_CLIENT_ID in .env:', err.message)
    mount()
  })
