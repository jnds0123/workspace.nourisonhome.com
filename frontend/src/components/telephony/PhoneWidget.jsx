import { Phone, X, PhoneCall, Clock, ChevronDown } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useTelephonyStore } from '../../store/telephonyStore';
import { useAuth } from '../../auth/AuthProvider';
import { settingsApi } from '../../api/settings';
import { Dialer } from './Dialer';
import { IncomingCallView } from './IncomingCallView';
import { ActiveCallView } from './ActiveCallView';
import { SipCredentialsForm } from './SipCredentialsForm';
import { sipClient } from '../../lib/sipClient';

function RecentCallsTab() {
  const recentCalls = useTelephonyStore(s => s.recentCalls);
  const setDialerInput = useTelephonyStore(s => s.setDialerInput);
  const setActiveTab = useTelephonyStore(s => s.setActiveTab);

  if (recentCalls.length === 0) {
    return (
      <div className="p-4 text-center">
        <Clock className="w-6 h-6 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
        <p className="text-xs text-gray-400">No recent calls</p>
      </div>
    );
  }

  return (
    <div className="max-h-64 overflow-y-auto">
      {recentCalls.map((call, i) => (
        <button
          key={i}
          onClick={() => { setDialerInput(call.number); setActiveTab('dialer'); }}
          className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-700/50 text-left border-b border-gray-100 dark:border-gray-700/50 last:border-0"
        >
          <PhoneCall className={`w-4 h-4 flex-shrink-0 ${
            call.direction === 'inbound' ? 'text-green-500' : 'text-blue-500'
          }`} />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-gray-900 dark:text-gray-100 truncate">{call.name || call.number}</p>
            <p className="text-[10px] text-gray-400">
              {call.direction === 'inbound' ? 'Incoming' : 'Outgoing'}
              {call.duration > 0 && ` · ${Math.floor(call.duration / 60)}:${(call.duration % 60).toString().padStart(2, '0')}`}
            </p>
          </div>
          <span className="text-[10px] text-gray-400 flex-shrink-0">
            {new Date(call.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </button>
      ))}
    </div>
  );
}

export function PhoneWidget() {
  const { agent } = useAuth();
  const widgetExpanded = useTelephonyStore(s => s.widgetExpanded);
  const setWidgetExpanded = useTelephonyStore(s => s.setWidgetExpanded);
  const registrationState = useTelephonyStore(s => s.registrationState);
  const callState = useTelephonyStore(s => s.callState);
  const activeTab = useTelephonyStore(s => s.activeTab);
  const setActiveTab = useTelephonyStore(s => s.setActiveTab);

  const { data: cxSettings } = useQuery({
    queryKey: ['settings', '3cx', 'phone-config'],
    queryFn: () => settingsApi.get3cxPhoneConfig(),
    staleTime: 5 * 60 * 1000,
  });

  const serverUrl = cxSettings?.server_url;
  const isEnabled = cxSettings?.enabled === 'true' && serverUrl;

  // Don't render if 3CX is not enabled
  if (!isEnabled) return null;

  const isRegistered = registrationState === 'registered';
  const isInCall = callState !== 'idle';
  const needsCredentials = registrationState === 'unregistered' || registrationState === 'error';

  const statusDotColor =
    registrationState === 'registered' ? 'bg-green-500' :
    registrationState === 'registering' ? 'bg-yellow-500 animate-pulse' :
    registrationState === 'error' ? 'bg-red-500' :
    'bg-gray-400';

  // Collapsed: floating phone button
  if (!widgetExpanded) {
    return (
      <button
        onClick={() => setWidgetExpanded(true)}
        className="fixed bottom-6 right-6 z-50 w-12 h-12 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-xl flex items-center justify-center transition-all hover:scale-105"
        title={isRegistered ? 'Phone (Connected)' : 'Phone'}
      >
        <Phone className="w-5 h-5" />
        <span className={`absolute top-0 right-0 w-3 h-3 rounded-full border-2 border-white dark:border-gray-900 ${statusDotColor}`} />
        {callState === 'ringing_in' && (
          <span className="absolute inset-0 rounded-full bg-green-500/30 animate-ping" />
        )}
      </button>
    );
  }

  // Expanded card
  return (
    <div className="fixed bottom-6 right-6 z-50 w-80 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2.5 bg-gray-50 dark:bg-gray-750 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <Phone className="w-4 h-4 text-blue-600" />
          <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Softphone</span>
          <span className={`w-2 h-2 rounded-full ${statusDotColor}`} />
          {isRegistered && agent?.sipExtension && (
            <span className="text-[10px] text-gray-400">Ext. {agent.sipExtension}</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {isRegistered && (
            <button
              onClick={() => sipClient.unregister()}
              className="text-[10px] text-gray-400 hover:text-red-500 px-1.5 py-0.5 rounded"
              title="Disconnect"
            >
              Disconnect
            </button>
          )}
          <button
            onClick={() => setWidgetExpanded(false)}
            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      {isInCall ? (
        // In-call views
        callState === 'ringing_in' ? <IncomingCallView /> : <ActiveCallView />
      ) : needsCredentials ? (
        // Needs login
        <SipCredentialsForm serverUrl={serverUrl} />
      ) : (
        // Normal idle state — tabs
        <>
          <div className="flex border-b border-gray-200 dark:border-gray-700">
            <button
              onClick={() => setActiveTab('dialer')}
              className={`flex-1 py-2 text-xs font-medium transition-colors ${
                activeTab === 'dialer' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
              }`}
            >
              Dialer
            </button>
            <button
              onClick={() => setActiveTab('recent')}
              className={`flex-1 py-2 text-xs font-medium transition-colors ${
                activeTab === 'recent' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
              }`}
            >
              Recent
            </button>
          </div>
          {activeTab === 'dialer' ? <Dialer /> : <RecentCallsTab />}
        </>
      )}
    </div>
  );
}
