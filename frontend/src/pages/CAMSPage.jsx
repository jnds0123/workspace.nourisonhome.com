import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { useAuth } from '../auth/AuthProvider';
import '@xterm/xterm/css/xterm.css';

// IBM 5250 standard: 80x24, wide: 132x27
const TERM_COLS = 80;
const TERM_ROWS = 24;
const CHAR_WIDTH_RATIO = 0.6015; // monospace char width / fontSize
const LINE_HEIGHT_RATIO = 1.2;   // line-height multiplier

const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_DELAY_MS = 2000;

export function CAMSPage() {
  const { accessToken } = useAuth();
  const termRef = useRef(null);
  const termInstance = useRef(null);
  const wsRef = useRef(null);
  const reconnectAttempts = useRef(0);
  const reconnectTimer = useRef(null);
  const intentionalClose = useRef(false);
  const [status, setStatus] = useState('connecting');

  useEffect(() => {
    if (!termRef.current || !accessToken) return;

    const container = termRef.current;

    // Calculate the largest font size that fits 80x24 in the container
    function calcFontSize() {
      const w = container.clientWidth - 20; // small padding
      const h = container.clientHeight - 10;
      const byWidth = Math.floor(w / (TERM_COLS * CHAR_WIDTH_RATIO));
      const byHeight = Math.floor(h / (TERM_ROWS * LINE_HEIGHT_RATIO));
      return Math.max(10, Math.min(byWidth, byHeight, 28));
    }

    const fontSize = calcFontSize();

    const term = new Terminal({
      cursorBlink: true,
      cols: TERM_COLS,
      rows: TERM_ROWS,
      fontSize,
      lineHeight: LINE_HEIGHT_RATIO,
      fontFamily: '"IBM Plex Mono", "Courier New", "Lucida Console", monospace',
      theme: {
        background: '#111827',
        foreground: '#4ade80',
        cursor: '#4ade80',
        cursorAccent: '#111827',
        selectionBackground: '#4ade8040',
        black: '#111827',
        brightBlack: '#374151',
        white: '#e5e7eb',
        brightWhite: '#f9fafb',
        cyan: '#22d3ee',
        brightCyan: '#67e8f9',
        red: '#f87171',
        brightRed: '#fca5a5',
        green: '#4ade80',
        brightGreen: '#86efac',
        yellow: '#fbbf24',
        brightYellow: '#fde68a',
        blue: '#60a5fa',
        brightBlue: '#93c5fd',
        magenta: '#c084fc',
        brightMagenta: '#d8b4fe',
      },
      scrollback: 0,
      convertEol: true,
    });

    term.open(container);
    termInstance.current = term;

    // Center the terminal canvas inside the container
    const termEl = container.querySelector('.xterm');
    if (termEl) {
      termEl.style.margin = '0 auto';
    }

    // Build WebSocket URL
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/api/cams/terminal?token=${encodeURIComponent(accessToken)}`;

    function connect() {
      setStatus('connecting');
      term.writeln('Connecting to CAMS (camspri.nourison.com)...');
      term.writeln('');

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      ws.binaryType = 'arraybuffer';

      ws.onopen = () => {
        reconnectAttempts.current = 0;
        setStatus('connected');
        term.clear();
        term.focus();
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(`\x1b[RESIZE:${TERM_COLS}:${TERM_ROWS}`);
        }
      };

      ws.onmessage = (event) => {
        const data = event.data instanceof ArrayBuffer
          ? new TextDecoder('utf-8').decode(new Uint8Array(event.data))
          : event.data;
        term.write(data);
      };

      ws.onerror = () => {
        setStatus('error');
        term.writeln('\r\n*** WebSocket error ***');
      };

      ws.onclose = () => {
        if (intentionalClose.current) return;

        if (reconnectAttempts.current < MAX_RECONNECT_ATTEMPTS) {
          reconnectAttempts.current += 1;
          const attempt = reconnectAttempts.current;
          setStatus('reconnecting');
          term.writeln(`\r\n*** Disconnected — reconnecting (${attempt}/${MAX_RECONNECT_ATTEMPTS}) in ${RECONNECT_DELAY_MS / 1000}s... ***`);
          reconnectTimer.current = setTimeout(connect, RECONNECT_DELAY_MS);
        } else {
          setStatus('disconnected');
          term.writeln('\r\n*** Disconnected from CAMS ***');
          term.writeln('Reconnect attempts exhausted. Click Reconnect or refresh.');
        }
      };

      term.onData((data) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(data);
        }
      });
    }

    connect();

    // On window resize, recalculate font size to fill screen
    const handleResize = () => {
      const newSize = calcFontSize();
      term.options.fontSize = newSize;
      // Re-center
      const el = container.querySelector('.xterm');
      if (el) el.style.margin = '0 auto';
    };
    window.addEventListener('resize', handleResize);

    return () => {
      intentionalClose.current = true;
      clearTimeout(reconnectTimer.current);
      window.removeEventListener('resize', handleResize);
      wsRef.current?.close();
      term.dispose();
    };
  }, [accessToken]);

  const reconnect = () => {
    reconnectAttempts.current = 0;
    intentionalClose.current = false;
    wsRef.current?.close();
    // Small delay to let close complete, then reload
    window.location.reload();
  };

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: '#111827' }}>
      {/* Toolbar */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '6px 16px', background: '#111827', borderBottom: '1px solid #374151',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ color: '#4ade80', fontWeight: 'bold', fontSize: '14px', fontFamily: 'monospace' }}>CAMS</span>
          <span style={{ color: '#6b7280', fontSize: '12px', fontFamily: 'monospace' }}>camspri.nourison.com</span>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontFamily: 'monospace',
            color: status === 'connected' ? '#4ade80' : (status === 'connecting' || status === 'reconnecting') ? '#facc15' : status === 'error' ? '#f87171' : '#6b7280',
          }}>
            <span style={{
              width: '8px', height: '8px', borderRadius: '50%', display: 'inline-block',
              background: status === 'connected' ? '#4ade80' : (status === 'connecting' || status === 'reconnecting') ? '#facc15' : status === 'error' ? '#f87171' : '#6b7280',
            }} />
            {status}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ color: '#6b7280', fontSize: '11px', fontFamily: 'monospace' }}>{TERM_COLS}x{TERM_ROWS}</span>
          {(status === 'disconnected' || status === 'error') && (
            <button
              onClick={reconnect}
              style={{
                padding: '4px 12px', fontSize: '12px', fontFamily: 'monospace',
                background: '#15803d', color: '#dcfce7', border: 'none', borderRadius: '4px', cursor: 'pointer',
              }}
            >
              Reconnect
            </button>
          )}
        </div>
      </div>

      {/* Terminal — fixed 80x24 grid, font scaled to fill, centered */}
      <div
        ref={termRef}
        style={{
          flex: 1,
          overflow: 'hidden',
          cursor: 'text',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        onClick={() => termInstance.current?.focus()}
      />
    </div>
  );
}
