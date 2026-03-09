import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthProvider';
import { settingsApi } from '../api/settings';
import { sipClient } from '../lib/sipClient';

export function useSipRegistration(enabled = true) {
  const { agent } = useAuth();

  const { data: cxSettings } = useQuery({
    queryKey: ['settings', '3cx', 'phone-config'],
    queryFn: () => settingsApi.get3cxPhoneConfig(),
    staleTime: 5 * 60 * 1000,
    enabled,
  });

  const serverUrl = cxSettings?.server_url;
  const isEnabled = cxSettings?.enabled === 'true';
  const extension = agent?.sipExtension;

  useEffect(() => {
    if (!enabled || !isEnabled || !serverUrl || !extension || !agent?.id) return;

    const savedAuthId = localStorage.getItem(`sip_authid_${agent.id}`);
    const savedPassword = localStorage.getItem(`sip_pwd_${agent.id}`);
    if (!savedAuthId || !savedPassword) return;

    // Auto-register with saved credentials
    sipClient.register({ extension, authId: savedAuthId, password: savedPassword, serverUrl });

    // Cleanup on unmount (logout)
    return () => {
      sipClient.unregister();
    };
  }, [isEnabled, serverUrl, extension, agent?.id]);

  // Clean up SIP password on logout
  useEffect(() => {
    return () => {
      // This runs when AppShell unmounts (i.e., logout)
      if (agent?.id) {
        // Don't clear password here — only on explicit disconnect or logout button
      }
    };
  }, [agent?.id]);
}
