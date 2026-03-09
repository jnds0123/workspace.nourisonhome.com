import { Phone, Delete } from 'lucide-react';
import { useTelephonyStore } from '../../store/telephonyStore';
import { sipClient } from '../../lib/sipClient';

const keys = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['*', '0', '#'],
];

const subLabels = {
  '2': 'ABC', '3': 'DEF', '4': 'GHI', '5': 'JKL',
  '6': 'MNO', '7': 'PQRS', '8': 'TUV', '9': 'WXYZ',
  '0': '+',
};

export function Dialer() {
  const input = useTelephonyStore(s => s.dialerInput);
  const setInput = useTelephonyStore(s => s.setDialerInput);
  const appendDigit = useTelephonyStore(s => s.appendDialerDigit);

  const handleCall = () => {
    if (!input.trim()) return;
    sipClient.makeCall(input.trim());
  };

  return (
    <div className="p-3">
      {/* Input */}
      <div className="flex items-center gap-2 mb-3">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleCall()}
          placeholder="Enter number"
          className="flex-1 text-center text-lg font-mono tracking-widest bg-transparent border-b border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-100 focus:outline-none focus:border-blue-500 py-1"
        />
        {input && (
          <button
            onClick={() => setInput(input.slice(0, -1))}
            className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          >
            <Delete className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Keypad */}
      <div className="grid grid-cols-3 gap-1.5 mb-3">
        {keys.map(row => row.map(key => (
          <button
            key={key}
            onClick={() => appendDigit(key)}
            className="flex flex-col items-center justify-center h-12 rounded-lg bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
          >
            <span className="text-lg font-semibold text-gray-800 dark:text-gray-200 leading-none">{key}</span>
            {subLabels[key] && (
              <span className="text-[8px] text-gray-400 tracking-wider">{subLabels[key]}</span>
            )}
          </button>
        )))}
      </div>

      {/* Call button */}
      <button
        onClick={handleCall}
        disabled={!input.trim()}
        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-green-600 hover:bg-green-700 disabled:bg-gray-300 dark:disabled:bg-gray-600 text-white font-medium transition-colors"
      >
        <Phone className="w-4 h-4" />
        Call
      </button>
    </div>
  );
}
