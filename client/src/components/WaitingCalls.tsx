import { useEffect, useState } from 'react';
import { Clock3, PhoneIncoming } from 'lucide-react';
import type { WaitingCall } from '@calling-app/contracts';
export function WaitingCalls({ calls, connected, pending, decline }: { calls: WaitingCall[]; connected: boolean; pending: boolean; decline: (callId: string) => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!calls.length) return; const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [calls.length]);
  if (!calls.length) return null;
  return <aside aria-label="Waiting calls" className="waiting-calls app-surface fixed bottom-4 right-4 z-40 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border shadow-xl">
    <div className="app-border flex items-center justify-between border-b px-4 py-3"><h4 className="flex items-center gap-2 text-sm font-semibold"><PhoneIncoming size={16} aria-hidden="true" />Waiting calls</h4><span className="app-accent rounded-full border px-2 text-xs">{calls.length}</span></div>
    <p className="app-muted px-4 pt-3 text-xs">The next eligible caller rings automatically at an available desk in this location.</p>
    <ol className="max-h-64 space-y-3 overflow-y-auto p-4">
      {calls.map((call, index) => <li key={call.callId} className="app-border rounded-xl border p-3">
        <p className="flex items-center justify-between gap-2 text-sm font-medium"><span className="truncate">{call.callerDisplayName}</span><span className="app-muted text-xs">#{index + 1}</span></p>
        <p className="app-muted mt-1 break-all text-xs">Connection IP: <span className="font-mono">{call.callerIp}</span></p>
        {call.callReference && <p className="app-muted mt-1 truncate text-xs">Reference: {call.callReference}</p>}
        <div className="mt-2 flex items-center justify-between gap-2"><span className="app-muted flex items-center gap-1 text-xs"><Clock3 size={12} aria-hidden="true" />Waiting {Math.max(0, Math.floor((now - call.enqueuedAt) / 1000))}s</span><button className="auth-button rounded-lg border px-2 py-1 text-xs" aria-label={'Decline waiting call from ' + call.callerDisplayName} disabled={!connected || pending} onClick={() => decline(call.callId)}>Decline</button></div>
      </li>)}
    </ol>
  </aside>;
}
