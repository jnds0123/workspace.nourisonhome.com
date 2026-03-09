import { Phone } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { settingsApi } from '../../api/settings';

/**
 * Renders a phone number as a clickable link to the 3CX web client.
 * Falls back to a plain tel: link if no 3CX server URL is configured.
 */
export function PhoneButton({ number, className = '' }) {
  const { data: settings } = useQuery({
    queryKey: ['settings', '3cx'],
    queryFn: () => settingsApi.getGroup('3cx'),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  if (!number) return null;

  const serverUrl = settings?.server_url;
  const href = serverUrl
    ? `${serverUrl}/webclient/#/call?phone=${encodeURIComponent(number)}`
    : `tel:${number}`;

  return (
    <a
      href={href}
      target={serverUrl ? '_blank' : '_self'}
      rel="noreferrer"
      className={`inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 ${className}`}
      title={serverUrl ? `Call ${number} via 3CX` : `Call ${number}`}
    >
      <Phone className="w-3.5 h-3.5" />
      <span className="font-mono text-sm">{number}</span>
    </a>
  );
}
