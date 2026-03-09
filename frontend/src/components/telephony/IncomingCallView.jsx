import { Phone, PhoneOff } from 'lucide-react';
import { useTelephonyStore } from '../../store/telephonyStore';
import { sipClient } from '../../lib/sipClient';

export function IncomingCallView() {
  const remoteNumber = useTelephonyStore(s => s.remoteNumber);
  const remoteDisplayName = useTelephonyStore(s => s.remoteDisplayName);

  return (
    <div className="p-4 text-center">
      {/* Pulse ring animation */}
      <div className="relative w-16 h-16 mx-auto mb-4">
        <div className="absolute inset-0 bg-green-500/20 rounded-full animate-ping" />
        <div className="relative w-16 h-16 bg-green-100 dark:bg-green-900/40 rounded-full flex items-center justify-center">
          <Phone className="w-7 h-7 text-green-600 dark:text-green-400" />
        </div>
      </div>

      <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Incoming Call</p>
      <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        {remoteDisplayName || remoteNumber || 'Unknown'}
      </p>
      {remoteDisplayName && remoteNumber && (
        <p className="text-sm text-gray-400 font-mono">{remoteNumber}</p>
      )}

      {/* Answer / Reject */}
      <div className="flex items-center justify-center gap-6 mt-6">
        <button
          onClick={() => sipClient.reject()}
          className="w-14 h-14 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition-colors shadow-lg"
          title="Reject"
        >
          <PhoneOff className="w-6 h-6" />
        </button>
        <button
          onClick={() => sipClient.answer()}
          className="w-14 h-14 rounded-full bg-green-500 hover:bg-green-600 text-white flex items-center justify-center transition-colors shadow-lg animate-pulse"
          title="Answer"
        >
          <Phone className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
