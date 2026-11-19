import { useCallback, useEffect, useRef, useState } from 'react';
import type { AcceptedCall } from '@calling-app/contracts';
import type { Signaling } from '../services/signaling';
import { WebRTCSession } from '../services/webRTCSession';
export function useWebRTC(socket: Signaling | null, accepted: AcceptedCall | null, prepare: () => Promise<MediaStream>, stop: () => void) {
  const engine = useRef<WebRTCSession | null>(null);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');
  const id = accepted?.call.callId; const polite = accepted?.polite;
  const latest = useRef(accepted); latest.current = accepted;
  useEffect(() => {
    const session = latest.current;
    if (!socket || !id || !session) return;
    let disposed = false;
    setError(''); setState('connecting'); setRemote(null);
    const instance = new WebRTCSession(socket, session.call, session.polite, (media) => { if (!disposed) setRemote(media); }, (status) => { if (!disposed) setState(status); }, (message) => { if (!disposed) { setError(message); stop(); } });
    engine.current = instance;
    void prepare().then((media) => { if (!disposed) return instance.start(media); }).catch((failure: unknown) => { if (!disposed) instance.fail(failure, 'device capture'); });
    return () => { disposed = true; instance.close(); engine.current = null; stop(); setRemote(null); setState('idle'); };
  }, [socket, id, polite, prepare, stop]);
  useEffect(() => { if (accepted) engine.current?.resume(); }, [accepted]);
  const replace = useCallback(async (kind: 'audio' | 'video', track: MediaStreamTrack) => { if (!engine.current) throw new Error('Call is not connected.'); await engine.current.replace(kind, track); }, []);
  return { remote, state, error, replace };
}
