import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { useMsal } from '@azure/msal-react';
import { loginRequest } from './msalConfig';
import { apiClient } from '../api/client';
import { isNativePlatform } from '../utils/platform';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { instance: msalInstance, accounts } = useMsal();
  const [agent, setAgent] = useState(null);
  const [accessToken, setAccessToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const refreshTimerRef = useRef(null);

  const scheduleRefresh = useCallback((token) => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    // Refresh 10 minutes before expiry (tokens are 8h = 28800s)
    const delay = (8 * 60 - 10) * 60 * 1000;
    refreshTimerRef.current = setTimeout(async () => {
      try {
        const res = await apiClient.post('/auth/refresh');
        setAccessToken(res.data.accessToken);
        scheduleRefresh(res.data.accessToken);
      } catch {
        logout();
      }
    }, delay);
  }, []);

  const exchangeToken = useCallback(async (idToken) => {
    const res = await apiClient.post('/auth/msal-callback', { idToken });
    const { accessToken: at, agent: agentData } = res.data;
    setAccessToken(at);
    setAgent(agentData);
    scheduleRefresh(at);
    return agentData;
  }, [scheduleRefresh]);

  const login = useCallback(async () => {
    if (isNativePlatform()) {
      // Redirect flow for Capacitor WebView (popups are blocked)
      await msalInstance.loginRedirect(loginRequest);
    } else {
      const result = await msalInstance.loginPopup({
        ...loginRequest,
        redirectUri: window.location.origin + '/redirect.html',
      });
      return exchangeToken(result.idToken);
    }
  }, [msalInstance, exchangeToken]);

  const logout = useCallback(async () => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    try {
      if (accessToken) {
        await apiClient.post('/auth/logout', {}, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
      }
    } catch { /* ignore */ }
    setAccessToken(null);
    setAgent(null);
    if (accounts.length > 0) {
      await msalInstance.clearCache().catch(() => {});
    }
  }, [accessToken, accounts, msalInstance]);

  // Try silent token refresh on mount
  useEffect(() => {
    const tryRefresh = async () => {
      try {
        const res = await apiClient.post('/auth/refresh');
        setAccessToken(res.data.accessToken);
        // Fetch agent info
        const meRes = await apiClient.get('/auth/me', {
          headers: { Authorization: `Bearer ${res.data.accessToken}` },
        });
        setAgent(meRes.data);
        scheduleRefresh(res.data.accessToken);
      } catch {
        // Not authenticated — that's fine
      } finally {
        setLoading(false);
      }
    };
    tryRefresh();
    return () => { if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current); };
  }, [scheduleRefresh]);

  const value = { agent, accessToken, loading, login, logout, isAdmin: ['super_admin', 'admin', 'supervisor'].includes(agent?.role), isSuperAdmin: agent?.role === 'super_admin' };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
