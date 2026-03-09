import { useState } from 'react';
import { Phone, Key, AlertCircle } from 'lucide-react';
import { useAuth } from '../../auth/AuthProvider';
import { sipClient } from '../../lib/sipClient';
import { useTelephonyStore } from '../../store/telephonyStore';

export function SipCredentialsForm({ serverUrl }) {
  const { agent } = useAuth();
  const registrationState = useTelephonyStore(s => s.registrationState);
  const registrationError = useTelephonyStore(s => s.registrationError);
  const [authId, setAuthId] = useState(() => localStorage.getItem(`sip_authid_${agent?.id}`) || '');
  const [password, setPassword] = useState('');
  const [connecting, setConnecting] = useState(false);

  const extension = agent?.sipExtension;

  if (!extension) {
    return (
      <div className="p-4 text-center">
        <AlertCircle className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
        <p className="text-sm text-gray-500 dark:text-gray-400">No SIP extension assigned.</p>
        <p className="text-xs text-gray-400 mt-1">Ask your admin to set your extension in Agent settings.</p>
      </div>
    );
  }

  const handleConnect = async () => {
    if (!authId.trim() || !password.trim()) return;
    setConnecting(true);

    // Save credentials to localStorage (never sent to server)
    localStorage.setItem(`sip_authid_${agent.id}`, authId);
    localStorage.setItem(`sip_pwd_${agent.id}`, password);

    await sipClient.register({
      extension,
      authId,
      password,
      serverUrl,
    });

    setConnecting(false);
  };

  return (
    <div className="p-4">
      <div className="text-center mb-4">
        <Phone className="w-8 h-8 text-blue-500 mx-auto mb-2" />
        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Connect Softphone</p>
        <p className="text-xs text-gray-400 mt-0.5">Ext. {extension}</p>
      </div>

      <div className="space-y-3">
        <div>
          <label className="text-xs text-gray-500 mb-1 block">Authentication ID</label>
          <div className="relative">
            <Key className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={authId}
              onChange={(e) => setAuthId(e.target.value)}
              placeholder="From 3CX IP Phone config"
              className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="text-xs text-gray-500 mb-1 block">Password</label>
          <div className="relative">
            <Key className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleConnect()}
              placeholder="Authentication password"
              className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {registrationState === 'error' && (
          <p className="text-xs text-red-500 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" />
            {registrationError || 'Connection failed'}
          </p>
        )}

        <button
          onClick={handleConnect}
          disabled={!authId.trim() || !password.trim() || connecting}
          className="w-full py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 dark:disabled:bg-gray-600 rounded-lg transition-colors"
        >
          {connecting ? 'Connecting...' : 'Connect'}
        </button>
      </div>
    </div>
  );
}
