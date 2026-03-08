import { PublicClientApplication, LogLevel } from '@azure/msal-browser'

export const msalConfig = {
  auth: {
    clientId: import.meta.env.VITE_MSAL_CLIENT_ID || '',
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

export const msalInstance = new PublicClientApplication(msalConfig)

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
