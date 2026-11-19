import { useEffect, useState } from 'react';
import { apiPath } from '../services/appPath';

let permissionRequest: Promise<void> | null = null;
function requestDevices() {
  if (!permissionRequest) {
    permissionRequest = (async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Secure context required');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      // Permission check only: do not hold devices open on the login page.
      stream.getTracks().forEach(track => track.stop());
    })().finally(() => { permissionRequest = null; });
  }
  return permissionRequest;
}

export function LoginDeviceStatus() {
  const [hidden, setHidden] = useState(false);
  const [devices, setDevices] = useState('Requesting camera and microphone permission…');
  const [server, setServer] = useState('Checking');
  const [retrying, setRetrying] = useState(false);
  const [deviceState, setDeviceState] = useState<'requesting' | 'granted' | 'failed'>('requesting');
  useEffect(() => {
    let disposed = false;
    void requestDevices().then(() => { if (!disposed) { setDeviceState('granted'); setDevices('Camera and microphone access granted'); } }).catch((error: unknown) => {
      if (!disposed) { setDeviceState('failed'); setDevices(deviceFailure(error)); }
    });
    let controller: AbortController | undefined;
    const check = async () => {
      controller?.abort(); controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 4000);
      try {
        const response = await fetch(apiPath('/health/ready'), { cache: 'no-store', signal: controller.signal });
        if (!disposed) setServer(response.ok ? 'Ready' : 'Not ready');
      } catch { if (!disposed) setServer('Unreachable'); }
      finally { window.clearTimeout(timeout); }
    };
    void check(); const timer = window.setInterval(() => void check(), 15000);
    return () => { disposed = true; controller?.abort(); window.clearInterval(timer); };
  }, []);
  async function retry() {
    setRetrying(true);
    try { await requestDevices(); setDeviceState('granted'); setDevices('Camera and microphone access granted'); }
    catch (error) { setDeviceState('failed'); setDevices(deviceFailure(error)); }
    finally { setRetrying(false); }
  }
  if (hidden) return <button type="button" className="app-surface fixed right-3 top-24 z-40 rounded-lg border px-3 py-2 text-xs shadow" onClick={() => setHidden(false)}>Show connection status</button>;
  return <aside aria-label="Login connection status" className="app-surface fixed right-3 top-24 z-40 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border p-3 text-xs shadow-lg">
    <button type="button" className="app-muted mb-2 block ml-auto underline" aria-label="Hide connection status" onClick={() => setHidden(true)}>Hide</button>
    <p className="font-semibold">Connection status</p>
    <p className="mt-2">Signaling server: {server}</p>
    <p className="app-muted mt-1">Authenticated WebSocket connects after sign-in.</p>
    <p className="mt-3" aria-live="polite">{devices}</p>
    {deviceState === 'failed' && <button type="button" className="auth-button mt-2 rounded border px-2 py-1" disabled={retrying} onClick={() => void retry()}>{retrying ? 'Requesting…' : 'Retry device access'}</button>}
  </aside>;
}

function deviceFailure(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Camera or microphone access was denied. Check site and Windows permissions.';
    if (error.name === 'NotReadableError' || error.name === 'AbortError') return 'Camera or microphone could not start. Close other apps using the devices, then retry.';
    if (error.name === 'NotFoundError') return 'Camera or microphone was not found. Connect both devices, then retry.';
  }
  return 'Camera or microphone is unavailable. Check devices and use localhost or trusted HTTPS.';
}
