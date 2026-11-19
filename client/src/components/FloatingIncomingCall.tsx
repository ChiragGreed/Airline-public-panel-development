import { useEffect, useState } from 'react';
import type { CallSession } from '@calling-app/contracts';

export function FloatingIncomingCall({ call, caller, pending, connected, soundsEnabled, accept, reject, enableSounds }: {
  call: CallSession; caller: string; pending: boolean; connected: boolean; soundsEnabled: boolean;
  accept: () => void; reject: () => void; enableSounds: () => void;
}) {
  const [notifications, setNotifications] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'denied');
  useEffect(() => {
    let notification: Notification | undefined;
    const show = () => {
      if (document.visibilityState === 'hidden' && typeof Notification !== 'undefined' && Notification.permission === 'granted' && !notification) {
        try {
          notification = new Notification('Incoming Calling App call', { body: `Incoming call from ${caller}`, tag: call.callId });
          notification.onclick = () => { window.focus(); notification?.close(); };
        } catch { /* Desktop delivery may be unavailable; the in-app alert remains. */ }
      }
    };
    const close = () => notification?.close();
    show(); document.addEventListener('visibilitychange', show); window.addEventListener('pagehide', close);
    return () => { document.removeEventListener('visibilitychange', show); window.removeEventListener('pagehide', close); close(); };
  }, [call.callId, caller, notifications]);
  return <aside aria-label="Incoming call notification" className="app-surface fixed bottom-4 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border p-4 shadow-xl">
    <p className="font-semibold">Incoming call from {caller}</p>
    <p className="app-muted mt-1 text-sm">Ringing{call.callReference ? ` · ${call.callReference}` : ''}</p>
    <p className="app-muted mt-1 text-xs">Call ID: {call.callId}</p>
    <div className="mt-3 flex gap-2"><button type="button" className="auth-primary rounded px-3 py-2" disabled={pending || !connected} onClick={accept}>Accept call</button><button type="button" className="auth-button rounded border px-3 py-2" disabled={pending || !connected} onClick={reject}>Reject call</button></div>
    {!soundsEnabled && <button type="button" className="mt-3 text-sm underline" onClick={enableSounds}>Enable incoming ringtone</button>}
    {notifications === 'default' && <button type="button" className="mt-3 block text-sm underline" onClick={() => { void Notification.requestPermission().then(setNotifications); }}>Enable desktop notifications</button>}
  </aside>;
}
