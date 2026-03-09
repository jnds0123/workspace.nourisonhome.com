import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, PhoneOff, X, UserPlus } from 'lucide-react';
import { useCallStore } from '../../store/callStore';
import { useTelephonyStore } from '../../store/telephonyStore';
import { useQuery } from '@tanstack/react-query';
import { settingsApi } from '../../api/settings';

export function IncomingCallToast() {
  const { activeCall, clearCall } = useCallStore();
  const sipCallState = useTelephonyStore(s => s.callState);
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);

  const { data: cx3Settings } = useQuery({
    queryKey: ['settings', '3cx'],
    queryFn: () => settingsApi.getGroup('3cx'),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    if (activeCall?.status === 'ringing') {
      setVisible(true);
    } else if (!activeCall) {
      // Small delay so "answered" state is visible briefly
      const t = setTimeout(() => setVisible(false), 1500);
      return () => clearTimeout(t);
    }
  }, [activeCall]);

  // Suppress toast if softphone is handling the inbound call
  if (sipCallState === 'ringing_in' || sipCallState === 'active') return null;

  if (!visible || !activeCall) return null;

  const serverUrl = cx3Settings?.server_url;
  const answerUrl = serverUrl
    ? `${serverUrl}/webclient/#/call?phone=${encodeURIComponent(activeCall.callerNumber)}`
    : null;

  function handleCreateTicket() {
    navigate('/tickets/new', {
      state: {
        prefill: {
          requester_name: activeCall.callerName || '',
          subject: `Call from ${activeCall.callerNumber}`,
          description: activeCall.customerAccount
            ? `Incoming call from ${activeCall.callerName || activeCall.callerNumber} (Account: ${activeCall.customerAccount})`
            : `Incoming call from ${activeCall.callerNumber}`,
        },
      },
    });
    clearCall();
  }

  const isAnswered = activeCall.status === 'answered';

  return (
    <div className="fixed bottom-6 right-6 z-50 w-80 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl overflow-hidden">
      {/* Header bar */}
      <div
        className={`flex items-center gap-2 px-4 py-2 ${
          isAnswered
            ? 'bg-green-600'
            : 'bg-blue-600 animate-pulse'
        }`}
      >
        <Phone className="w-4 h-4 text-white" />
        <span className="text-sm font-medium text-white flex-1">
          {isAnswered ? 'Call in progress' : 'Incoming call'}
        </span>
        <button onClick={clearCall} className="text-white/70 hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="px-4 py-3 space-y-1">
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          {activeCall.callerName || 'Unknown caller'}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400 font-mono">
          {activeCall.callerNumber}
        </p>
        {activeCall.customerAccount && (
          <p className="text-xs text-blue-600 dark:text-blue-400">
            Account: {activeCall.customerAccount}
          </p>
        )}
        {activeCall.customerEmail && (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {activeCall.customerEmail}
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="px-4 pb-4 flex gap-2">
        {answerUrl && (
          <a
            href={answerUrl}
            target="_blank"
            rel="noreferrer"
            className="flex-1 flex items-center justify-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-medium py-1.5 rounded-lg"
          >
            <Phone className="w-3.5 h-3.5" />
            Answer in 3CX
          </a>
        )}
        <button
          onClick={handleCreateTicket}
          className="flex-1 flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium py-1.5 rounded-lg"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Create Ticket
        </button>
        <button
          onClick={clearCall}
          className="flex items-center justify-center bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300 p-1.5 rounded-lg"
          title="Dismiss"
        >
          <PhoneOff className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
