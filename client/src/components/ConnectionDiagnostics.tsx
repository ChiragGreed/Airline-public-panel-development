import { useEffect, useState } from 'react';
import type { Signaling } from '../services/signaling';
import { apiPath } from '../services/appPath';

export function ConnectionDiagnostics({ socket, mediaState, mediaError }: { socket: Signaling | null; mediaState: string; mediaError: string }) {
  const [open, setOpen] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [signaling, setSignaling] = useState('Connecting');
  const [health, setHealth] = useState('Checking');
  const [events, setEvents] = useState<{ time: string; message: string }[]>([]);
  useEffect(() => {
    if (!socket) return;
    let disposed = false;
    const log = (message: string) => {
      if (!disposed) setEvents(current => [...current.slice(-19), { time: new Date().toLocaleTimeString(), message }]);
    };
    const connected = () => { setSignaling('Connected'); log('Authenticated WebSocket connected'); };
    const disconnected = (reason: string) => {
      setSignaling('Disconnected');
      const safe = ['transport close', 'transport error', 'ping timeout', 'io server disconnect', 'io client disconnect'].includes(reason) ? ` (${reason})` : '';
      log(`WebSocket disconnected${safe}`);
    };
    const failed = () => { setSignaling('Connection failed'); log('Connection failed: check session, duplicate tabs or network'); };
    const retry = () => { setSignaling('Reconnecting'); log('Reconnection attempt'); };
    // Only fixed event labels are retained. Never inspect signaling payloads.
    const offer = () => log('Remote offer received');
    const answer = () => log('Remote answer received');
    const accepted = () => log('Call accepted');
    const ended = () => log('Call ended');
    if (socket.connected) connected();
    socket.on('connect', connected); socket.on('disconnect', disconnected); socket.on('connect_error', failed);
    socket.on('call:offer', offer); socket.on('call:answer', answer); socket.on('call:accepted', accepted); socket.on('call:ended', ended);
    socket.io.on('reconnect_attempt', retry);
    let controller: AbortController | undefined;
    const check = async () => {
      controller?.abort(); controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 4000);
      try {
        const response = await fetch(apiPath('/health/ready'), { signal: controller.signal, cache: 'no-store' });
        if (!disposed) setHealth(response.ok ? 'Ready' : 'Not ready');
      } catch { if (!disposed) setHealth('Unreachable'); }
      finally { window.clearTimeout(timeout); }
    };
    void check();
    const timer = window.setInterval(() => void check(), 15000);
    return () => {
      disposed = true; controller?.abort(); window.clearInterval(timer);
      socket.off('connect', connected); socket.off('disconnect', disconnected); socket.off('connect_error', failed);
      socket.off('call:offer', offer); socket.off('call:answer', answer); socket.off('call:accepted', accepted); socket.off('call:ended', ended);
      socket.io.off('reconnect_attempt', retry);
    };
  }, [socket]);
  useEffect(() => {
    // Only accept the fixed stage diagnostics emitted by our media engine.
    const safeError = /^Audio\/video failed during [a-zA-Z ]+( \((InvalidStateError|OperationError|NotAllowedError|NotReadableError|NotFoundError|NOT_ACCEPTED|STALE_SIGNAL|INVALID_STATE|OTHER_TAB)\))?\.$/.test(mediaError) ? mediaError : 'Media capture failed: check device access';
    const message = mediaError ? safeError : `Media state: ${mediaState}`;
    if (mediaState === 'idle' && mediaError) return;
    setEvents(current => [...current.slice(-19), { time: new Date().toLocaleTimeString(), message }]);
  }, [mediaState, mediaError]);
  if (hidden) return <button type="button" className="app-surface fixed right-3 top-24 z-40 rounded-lg border px-3 py-2 text-xs shadow" onClick={() => setHidden(false)}>Show connection status</button>;
  return <aside aria-label="Connection diagnostics" className="app-surface fixed right-3 top-24 z-40 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border p-3 text-xs shadow-lg">
    <button type="button" className="app-muted mb-2 block ml-auto underline" aria-label="Hide connection status" onClick={() => setHidden(true)}>Hide</button>
    <button type="button" className="flex w-full items-center justify-between font-semibold" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      Connection status <span>{open ? '−' : '+'}</span>
    </button>
    {open && <>
      <dl className="my-3 grid grid-cols-2 gap-1"><dt>Signaling server</dt><dd>{health}</dd><dt>WebSocket</dt><dd>{signaling}</dd><dt>Media</dt><dd>{mediaState}</dd></dl>
      <p className="app-muted mb-2">Local diagnostic events</p>
      <ol aria-label="Recent connection events" className="max-h-44 overflow-y-auto space-y-1">{events.map((event, index) => <li key={index}><span className="app-muted">{event.time}</span> {event.message}</li>)}</ol>
      <button type="button" className="mt-2 underline" onClick={() => setEvents([])}>Clear events</button>
    </>}
  </aside>;
}
