import { useEffect, useRef } from 'react';
import { useCallStore } from '../store/callStore';

/**
 * Opens an SSE connection to /api/calls/events.
 * Manages active call state in callStore.
 * Must be mounted while the user is authenticated.
 */
export function useCallEvents(accessToken) {
  const { setActiveCall, clearCall, addRecentCall } = useCallStore();
  const esRef = useRef(null);
  const retryRef = useRef(null);

  useEffect(() => {
    if (!accessToken) return;

    function connect() {
      // EventSource doesn't support custom headers, so we pass token as query param.
      // The backend authenticate middleware must accept ?token= as fallback.
      const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
      const url = `${apiBase}/calls/events?token=${encodeURIComponent(accessToken)}`;
      const es = new EventSource(url);
      esRef.current = es;

      es.addEventListener('call_ringing', (e) => {
        const data = JSON.parse(e.data);
        setActiveCall({ ...data, status: 'ringing' });
      });

      es.addEventListener('call_answered', (e) => {
        const data = JSON.parse(e.data);
        setActiveCall((prev) =>
          prev?.callId === data.callId ? { ...prev, status: 'answered' } : prev
        );
      });

      es.addEventListener('call_ended', (e) => {
        const data = JSON.parse(e.data);
        // Move active call to recent
        const current = useCallStore.getState().activeCall;
        if (current?.callId === data.callId) {
          addRecentCall({ ...current, status: 'ended', durationSecs: data.durationSecs });
          clearCall();
        }
      });

      es.onerror = () => {
        es.close();
        esRef.current = null;
        // Reconnect after 5s
        retryRef.current = setTimeout(connect, 5000);
      };
    }

    connect();

    return () => {
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
      if (retryRef.current) {
        clearTimeout(retryRef.current);
      }
    };
  }, [accessToken]); // eslint-disable-line react-hooks/exhaustive-deps
}
