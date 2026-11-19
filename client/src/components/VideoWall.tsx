import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Phone, Video, MicOff } from 'lucide-react';
import type { CallSession } from '@calling-app/contracts';
function StreamVideo({ stream, local }: { stream: MediaStream | null; local: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const element = video.current; if (!element) return;
    element.srcObject = stream;
    if (stream) void element.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
    return () => { element.pause(); element.srcObject = null; };
  }, [stream]);
  return <><video ref={video} aria-label={local ? 'Your camera preview' : 'Remote participant video'} autoPlay playsInline muted={local} className="h-full w-full object-cover" />{blocked && !local && <button className="auth-primary absolute bottom-4 left-4 rounded-lg px-4 py-2" onClick={() => { void video.current?.play().then(() => setBlocked(false)); }}>Play remote audio/video</button>}</>;
}
export function VideoWall({ call, local, remote, state, receiver, callerName, muted, cameraOff }: { call: CallSession | null; local: MediaStream | null; remote: MediaStream | null; state: string; receiver: boolean; callerName: string; muted: boolean; cameraOff: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!call) return; setNow(Date.now()); const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [call?.callId]);
  const ringing = call?.state === 'RINGING';
  const queued = call?.state === 'QUEUED';
  const ready = Boolean(remote) && state === 'connected';
  const seconds = call?.ringDeadline === undefined ? null : Math.max(0, Math.ceil((call.ringDeadline - now) / 1000));
  return <div className="video-wall relative mt-5 overflow-hidden rounded-2xl border" data-media-state={state}>
    <div className="aspect-video min-h-64">
      {remote && <StreamVideo stream={remote} local={false} />}
      {!ready && <div className="video-placeholder absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
        <div className={ringing ? 'call-orbit flex h-20 w-20 items-center justify-center rounded-full' : 'flex h-20 w-20 items-center justify-center rounded-full border'}>{ringing ? <Phone size={30} className="ring-phone" aria-hidden="true" /> : call ? <LoaderCircle size={30} className="call-spinner" aria-hidden="true" /> : <Video size={30} aria-hidden="true" />}</div>
        <p className="text-xl font-semibold" role="status">{queued ? 'Receiver busy — you are in the queue' : ringing ? receiver ? 'Incoming call from ' + callerName : 'Calling receiver' : call ? state === 'disconnected' ? 'Restoring media connection…' : 'Connecting audio and video…' : 'Ready for a call'}</p>
        <p className="text-sm opacity-75">{queued ? 'Please wait. Your call will ring automatically when the receiver is available.' : ringing ? receiver ? 'Accept to start the secure audio/video connection' : 'Waiting for the receiver to answer' : call ? 'Allow camera and microphone access when prompted' : 'Your camera preview appears when you request or accept a call'}</p>
        {queued && <span className="rounded-full border px-4 py-1 text-sm">Queue position: {call.queuePosition}</span>}
        {ringing && <><span className="rounded-full border px-4 py-1 text-sm">{seconds === null ? 'Waiting for ringing deadline' : seconds + 's remaining'}</span><div className="calling-dots flex gap-2" aria-hidden="true"><i /><i /><i /></div></>}
      </div>}
    </div>
    {local && <div className="local-preview absolute right-3 top-3 aspect-video w-1/4 min-w-28 overflow-hidden rounded-xl border bg-slate-950">
      <StreamVideo stream={local} local />
      {cameraOff && <span className="absolute inset-0 flex items-center justify-center bg-slate-950 text-xs text-white">Camera off</span>}
      <span className="absolute bottom-1 left-2 flex items-center gap-1 text-xs text-white">You {muted && <MicOff size={12} aria-label="Microphone muted" />}</span>
    </div>}
    {ready && <span className="absolute bottom-3 left-3 rounded-full bg-emerald-950 px-3 py-1 text-xs text-emerald-200">Audio/video connected</span>}
  </div>;
}
