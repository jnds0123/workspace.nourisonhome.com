import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { useAuth } from '../auth/AuthProvider';
import '@xterm/xterm/css/xterm.css';

export function CAMSPage() {
  const { accessToken } = useAuth();
  const termRef = useRef(null);
  const termInstance = useRef(null);
  const wsRef = useRef(null);
  const fitAddonRef = useRef(null);
  const [status, setStatus] = useState('connecting');

  useEffect(() => {
    if (!termRef.current || !accessToken) return;

    // Calculate font size to ensure at least 80 cols fit the window width
    const containerWidth = termRef.current.clientWidth;
    // Approximate char width ratio for monospace: fontSize * 0.6
    const idealFontSize = Math.floor(containerWidth / (80 * 0.602));
    const fontSize = Math.max(12, Math.min(idealFontSize, 20));

    const term = new Terminal({
      cursorBlink: true,
      fontSize,
      fontFamily: '"Courier New", "Lucida Console", monospace',
      theme: {
        background: '#000000',
        foreground: '#00ff00',
        cursor: '#00ff00',
        cursorAccent: '#000000',
        selectionBackground: '#00ff0040',
      },
      scrollback: 1000,
      convertEol: true,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(termRef.current);

    // Fit after a brief delay to ensure container is laid out
    setTimeout(() => {
      fitAddon.fit();
    }, 50);

    termInstance.current = term;
    fitAddonRef.current = fitAddon;

    term.writeln('Connecting to CAMS (camspri.nourison.com)...');
    term.writeln('');

    // Build WebSocket URL
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/api/cams/terminal?token=${encodeURIComponent(accessToken)}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.binaryType = 'arraybuffer';

    ws.onopen = () => {
      setStatus('connected');
      term.clear();
      term.focus();
      // Send initial size to server
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(`\x1b[RESIZE:${term.cols}:${term.rows}`);
        // Send two Enter keys after a short delay to get past initial prompt
        setTimeout(() => {
          ws.send('\r');
          setTimeout(() => ws.send('\r'), 300);
        }, 500);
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
      setStatus('disconnected');
      term.writeln('\r\n*** Disconnected from CAMS ***');
      term.writeln('Close this window or refresh to reconnect.');
    };

    // Send keystrokes to telnet
    term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    });

    // Handle window resize
    const handleResize = () => {
      fitAddon.fit();
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(`\x1b[RESIZE:${term.cols}:${term.rows}`);
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      ws.close();
      term.dispose();
    };
  }, [accessToken]);

  const reconnect = () => {
    window.location.reload();
  };

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: '#000' }}>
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
            color: status === 'connected' ? '#4ade80' : status === 'connecting' ? '#facc15' : status === 'error' ? '#f87171' : '#6b7280',
          }}>
            <span style={{
              width: '8px', height: '8px', borderRadius: '50%', display: 'inline-block',
              background: status === 'connected' ? '#4ade80' : status === 'connecting' ? '#facc15' : status === 'error' ? '#f87171' : '#6b7280',
            }} />
            {status}
          </span>
        </div>
        <div>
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

      {/* Terminal — fills remaining space */}
      <div
        ref={termRef}
        style={{ flex: 1, overflow: 'hidden', cursor: 'text' }}
        onClick={() => termInstance.current?.focus()}
      />
    </div>
  );
}
