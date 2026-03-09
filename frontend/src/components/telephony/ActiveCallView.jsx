import { useState, useEffect } from 'react';
import { PhoneOff, Mic, MicOff, Pause, Play, Grid3X3 } from 'lucide-react';
import { useTelephonyStore } from '../../store/telephonyStore';
import { sipClient } from '../../lib/sipClient';

const dtmfKeys = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['*', '0', '#'],
];

function CallDuration({ startedAt }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!startedAt) return;
    const update = () => setElapsed(Math.max(0, Math.round((Date.now() - startedAt) / 1000)));
    update();
    const iv = setInterval(update, 1000);
    return () => clearInterval(iv);
  }, [startedAt]);
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  return <span className="font-mono text-sm text-gray-400">{m}:{s.toString().padStart(2, '0')}</span>;
}

export function ActiveCallView() {
  const callState = useTelephonyStore(s => s.callState);
  const remoteNumber = useTelephonyStore(s => s.remoteNumber);
  const remoteDisplayName = useTelephonyStore(s => s.remoteDisplayName);
  const callStartedAt = useTelephonyStore(s => s.callStartedAt);
  const isMuted = useTelephonyStore(s => s.isMuted);
  const isOnHold = useTelephonyStore(s => s.isOnHold);
  const showDtmfPad = useTelephonyStore(s => s.showDtmfPad);
  const setShowDtmfPad = useTelephonyStore(s => s.setShowDtmfPad);

  const isRinging = callState === 'ringing_out';

  return (
    <div className="p-4 text-center">
      {/* Status */}
      <div className="mb-4">
        {isRinging ? (
          <div className="flex items-center justify-center gap-2 text-blue-500">
            <span className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
            <span className="text-sm font-medium">Calling...</span>
          </div>
        ) : isOnHold ? (
          <div className="flex items-center justify-center gap-2 text-orange-500">
            <Pause className="w-4 h-4" />
            <span className="text-sm font-medium">On Hold</span>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 text-green-500">
            <span className="w-2 h-2 bg-green-500 rounded-full" />
            <span className="text-sm font-medium">Connected</span>
          </div>
        )}
      </div>

      {/* Remote party */}
      <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        {remoteDisplayName || remoteNumber || 'Unknown'}
      </p>
      {remoteDisplayName && remoteNumber && (
        <p className="text-sm text-gray-400 font-mono">{remoteNumber}</p>
      )}

      {/* Duration */}
      <div className="mt-2">
        {callStartedAt ? <CallDuration startedAt={callStartedAt} /> : <span className="text-sm text-gray-400">0:00</span>}
      </div>

      {/* DTMF Pad (toggle) */}
      {showDtmfPad && (
        <div className="grid grid-cols-3 gap-1 mt-4 mb-2">
          {dtmfKeys.flat().map(key => (
            <button
              key={key}
              onClick={() => sipClient.sendDtmf(key)}
              className="h-10 rounded bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-sm font-semibold text-gray-800 dark:text-gray-200"
            >
              {key}
            </button>
          ))}
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center justify-center gap-4 mt-5">
        <button
          onClick={() => sipClient.toggleMute()}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
            isMuted ? 'bg-red-100 dark:bg-red-900/40 text-red-600' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
          }`}
          title={isMuted ? 'Unmute' : 'Mute'}
          disabled={isRinging}
        >
          {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <button
          onClick={() => sipClient.toggleHold()}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
            isOnHold ? 'bg-orange-100 dark:bg-orange-900/40 text-orange-600' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
          }`}
          title={isOnHold ? 'Resume' : 'Hold'}
          disabled={isRinging}
        >
          {isOnHold ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
        </button>

        <button
          onClick={() => setShowDtmfPad(!showDtmfPad)}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
            showDtmfPad ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-600' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
          }`}
          title="Keypad"
          disabled={isRinging}
        >
          <Grid3X3 className="w-5 h-5" />
        </button>

        <button
          onClick={() => sipClient.hangup()}
          className="w-11 h-11 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition-colors shadow-lg"
          title="Hang up"
        >
          <PhoneOff className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
