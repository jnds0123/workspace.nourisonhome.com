import { PublicClientApplication, LogLevel } from '@azure/msal-browser'

const clientId = import.meta.env.VITE_MSAL_CLIENT_ID || ''
export const msalEnabled = Boolean(clientId)

export const msalConfig = {
  auth: {
    clientId: clientId || 'placeholder',
    // 'common' supports both work/school (M365) and personal (Hotmail/Outlook) accounts
    authority: 'https://login.microsoftonline.com/common',
    redirectUri: window.location.origin,
    postLogoutRedirectUri: window.location.origin,
    navigateToLoginRequestUrl: false,
  },
  cache: {
    cacheLocation: 'sessionStorage',
    storeAuthStateInCookie: false,
  },
  system: {
    loggerOptions: {
      logLevel: LogLevel.Warning,
    },
  },
}

export const msalInstance = msalEnabled ? new PublicClientApplication(msalConfig) : null

// M365 work/school accounts
export const M365_REQUEST = {
  scopes: ['openid', 'profile', 'email', 'User.Read'],
  domainHint: 'organizations',
  prompt: 'select_account',
}

// Hotmail / Outlook / Live personal accounts
export const HOTMAIL_REQUEST = {
  scopes: ['openid', 'profile', 'email'],
  domainHint: 'consumers',
  prompt: 'select_account',
}
