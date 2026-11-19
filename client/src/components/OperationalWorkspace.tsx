import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Phone, PhoneOff, Monitor, Mic, MicOff, Video, VideoOff, Volume2, ScreenShare } from 'lucide-react';
import type { AuthIdentity } from '@calling-app/contracts/auth';
import { type AcceptedCall, type CallSession, type ReceiverStatus, type WaitingCall } from '@calling-app/contracts';
import { request, type Signaling } from '../services/signaling';
import { useMediaDevices } from '../hooks/useMediaDevices';
import { useWebRTC } from '../hooks/useWebRTC';
import { useScreenShare } from '../hooks/useScreenShare';
import { callOutcomeMessage, useCallAudio } from '../hooks/useCallAudio';
import { VideoWall } from './VideoWall';
import { WaitingCalls } from './WaitingCalls';
import { ConnectionDiagnostics } from './ConnectionDiagnostics';
import { FloatingIncomingCall } from './FloatingIncomingCall';
import { deviceError } from '../services/deviceError';
import { apiPath, appPath, appRoute, legacyInlineCallId, legacyInlineClientAddress, workspaceRoute } from '../services/appPath';
import { scanBagtag, submitAirlineForm, type BaggageDetails } from '../services/airlineApi';

export function OperationalWorkspace({ identity }: { identity: AuthIdentity }) {
  const [connected, setConnected] = useState(false);
  const [ownsCall, setOwnsCall] = useState(true);
  const [page, setPage] = useState(workspaceRoute());
  const navigate = (path: string) => { window.history.pushState(null, '', appPath(path)); setPage(path); };
  useEffect(() => { const update = () => setPage(workspaceRoute()); window.addEventListener('popstate', update); return () => window.removeEventListener('popstate', update); }, []);
  const [receiver, setReceiverStatus] = useState<ReceiverStatus | null>(null);
  const [tagNumber, setTagNumber] = useState('');
  const [baggage, setBaggage] = useState<BaggageDetails | null>(null);
  const [staffName, setStaffName] = useState('');
  const [aepNumber, setAepNumber] = useState('');
  const [consent, setConsent] = useState(false);
  const [tagDocument, setTagDocument] = useState<File | null>(null);
  const [boardingDocument, setBoardingDocument] = useState<File | null>(null);
  const [formSaved, setFormSaved] = useState(false);
  const [legacyCallId, setLegacyCallId] = useState('');
  const receiverCallId = legacyInlineCallId();
  const receiverClientAddress = legacyInlineClientAddress();
  const [callerStep, setCallerStep] = useState<'tag' | 'details' | 'form'>('tag');
  const [call, setCall] = useState<CallSession | null>(null);
  const [callerName, setCallerName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const [socket, setSocket] = useState<Signaling | null>(null);
  const [accepted, setAccepted] = useState<AcceptedCall | null>(null);
  const [waiting, setWaiting] = useState<WaitingCall[]>([]);
  const media = useMediaDevices();
  const rtc = useWebRTC(socket, accepted, media.prepare, media.stop);
  const share = useScreenShare(media.stream, rtc.replace);
  const audio = useCallAudio(call?.state === 'RINGING', identity.role === 'RECEIVER');
  const audioRef = useRef(audio); audioRef.current = audio;
  const stopMedia = media.stop;
  const socketRef = useRef<Signaling | null>(null);
  const callRef = useRef<CallSession | null>(null);
  const reconnectRef = useRef<string | null>(null);
  callRef.current = call;
  const clearCallerForm = () => { setStaffName(''); setAepNumber(''); setTagDocument(null); setBoardingDocument(null); setConsent(false); setFormSaved(false); setLegacyCallId(''); };
  useEffect(() => {
    if (rtc.state === 'connected' && accepted && callRef.current) setNotice('Audio/video connected.');
  }, [rtc.state, accepted]);
  useEffect(() => {
    if (!socket || ownsCall || identity.role !== 'RECEIVER') return;
    let disposed = false;
    const check = async () => {
      if (!socket.connected) return;
      try {
        const result = await request(socket, 'call:sync', { requestId: crypto.randomUUID(), freshPeer: true });
        if (result.ok && !disposed) { callRef.current = result.data; setCall(result.data); }
      } catch { /* The normal socket reconnect path restores state. */ }
    };
    const timer = window.setInterval(() => void check(), 5000);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [socket, ownsCall, identity.role]);
  useEffect(() => {
    if (identity.role === 'ADMIN') return;
    const socket: Signaling = io({ path: `${apiPath('/socket.io').replace(/\/$/, '')}/`, transports: ['websocket'], autoConnect: false, reconnection: true });
    setSocket(socket);
    socketRef.current = socket;
    let disposed = false;
    let freshPeer = true;
    let receiverRegistered = false;
    const register = async () => {
      if (identity.role === 'RECEIVER') {
        receiverRegistered = false;
        if (!disposed) setReceiverStatus(null);
        const result = await request(socket, 'receiver:register', {
          requestId: crypto.randomUUID(),
          ...(receiverCallId && receiverClientAddress ? { callId: receiverCallId, clientAddress: receiverClientAddress } : {}),
        });
        if (!result.ok) throw new Error(result.error.message);
        receiverRegistered = true;
        if (!disposed) setReceiverStatus(result.data);
        const queue = await request(socket, 'call:queue', { requestId: crypto.randomUUID() });
        if (!queue.ok) throw new Error(queue.error.message);
        if (!disposed) setWaiting(queue.data);
      }
      const result = await request(socket, 'call:sync', { requestId: crypto.randomUUID(), freshPeer });
      if (!result.ok && result.error.code !== 'CALL_ENDED') throw new Error(result.error.message);
      freshPeer = false;
      if (!disposed) {
        const restored = result.ok ? result.data : null;
        const hadCall = Boolean(callRef.current);
        callRef.current = restored; setCall(restored);
        if (restored && ['RINGING', 'QUEUED'].includes(restored.state)) { setAccepted(null); reconnectRef.current = null; }
        if (!restored) {
          setAccepted(null); reconnectRef.current = null; stopMedia();
          if (hadCall) { setError(''); setNotice('The previous call ended while signaling was disconnected. You can start a new call.'); }
        }
      }
    };
    socket.on('connect', () => {
      setConnected(true); setOwnsCall(true); setError('');
      void register().catch((failure: unknown) => { if (!disposed) setError(failure instanceof Error ? failure.message : 'Registration failed.'); });
    });
    socket.on('disconnect', () => {
      if (disposed) return;
      setConnected(false);
      receiverRegistered = false;
      if (identity.role === 'RECEIVER') setReceiverStatus(null);
      if (callRef.current && !['QUEUED', 'RINGING'].includes(callRef.current.state)) setNotice('Signaling disconnected. Restoring the connection; healthy audio/video can continue during recovery.');
    });
    socket.on('connect_error', () => { if (!disposed) { setConnected(false); setError('Signaling unavailable. Another tab may already be connected, or your session may have ended.'); } });
    socket.on('call:ownership-lost', () => { setOwnsCall(false); setAccepted(null); reconnectRef.current = null; stopMedia(); setNotice('Another receiver tab owns media. You can still accept a ringing call here.'); });
    socket.on('call:ownership-gained', () => setOwnsCall(true));
    socket.on('receiver:status', (status) => {
      if (identity.role === 'RECEIVER') setReceiverStatus(status);

    });
    socket.on('call:incoming', (incoming) => { if (callRef.current && !['QUEUED', 'RINGING'].includes(callRef.current.state)) stopMedia(); setAccepted(null); reconnectRef.current = null; callRef.current = incoming; setCall(incoming); setCallerName(incoming.callerDisplayName); setNotice('Incoming call'); });
      socket.on('call:queue', (queue) => { if (identity.role === 'RECEIVER' && queue.receiverEndpointId === identity.assignedReceiverId) setWaiting(queue.calls); });
    socket.on('call:accepted', (accepted) => { setOwnsCall(true); reconnectRef.current = accepted.reconnectToken; callRef.current = accepted.call; setCall(accepted.call); setAccepted(accepted); audioRef.current.stopTone(); if (identity.role === 'RECEIVER') { const inlineRoute = appRoute() === '/inline' || new URLSearchParams(window.location.search).get('mode') === 'inline'; const receiverRoute = appRoute() === '/receiver'; window.history.replaceState(null, '', appPath(inlineRoute ? '/inline' : receiverRoute ? '/receiver' : '/')); setPage('/'); } setNotice('Call accepted. Connecting audio and video.'); });
    socket.on('call:updated', (updated) => { if (updated.callId === callRef.current?.callId) { const promoted = callRef.current.state === 'QUEUED' && updated.state === 'RINGING'; callRef.current = updated; setCall(updated); if (promoted) { audioRef.current.stopAnnouncement(); setNotice('It is your turn. Calling the receiver now.'); } } });
    socket.on('call:ended', (ended) => {
      if (ended.callId !== callRef.current?.callId) return;
      callRef.current = null; setCall(null); setAccepted(null); reconnectRef.current = null; stopMedia();
      const message = callOutcomeMessage(ended.reason); setNotice(message); audioRef.current.announce(message);
    });
    socket.on('call:error', (failure) => setError(failure.message));
    const heartbeat = window.setInterval(() => {
      if (socket.connected) void request(socket, 'session:heartbeat', { requestId: crypto.randomUUID() }).then(result => { if (!result.ok && !disposed) setError('Your session is unavailable. Sign in again.'); }).catch(() => { /* Socket recovery handles temporary transport loss. */ });
      if (socket.connected && identity.role === 'RECEIVER' && receiverRegistered) void request(socket, 'receiver:heartbeat', { requestId: crypto.randomUUID() }).then((result) => { if (!result.ok && !disposed) { receiverRegistered = false; setReceiverStatus(null); setError(result.error.message); } }).catch(() => { if (!disposed) setError('Receiver connection check failed.'); });
    }, 20000);
    socket.connect();
    return () => { disposed = true; window.clearInterval(heartbeat); socket.removeAllListeners(); socket.disconnect(); socketRef.current = null; setSocket(null); };
  }, [identity.userId, identity.role, stopMedia]);
  async function perform(action: (socket: Signaling) => Promise<void>) {
    if (pending || !socketRef.current?.connected) return;
    setPending(true); setError(''); setNotice('');
    try { await action(socketRef.current); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Call request failed.'); if (!callRef.current) media.stop(); }
    finally { setPending(false); }
  }
  async function performAirlineRequest(action: () => Promise<void>) {
    if (pending) return;
    setPending(true); setError(''); setNotice('');
    try { await action(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Call request failed.'); }
    finally { setPending(false); }
  }
  async function initiateAirlineCall() {
    const activeSocket = socketRef.current;
    if (!activeSocket?.connected) throw new Error('Request saved to Admin, but Calling App signaling is reconnecting. Retry the call when it reconnects.');
    const result = await request(activeSocket, 'call:initiate', {
      requestId: crypto.randomUUID(),
      bagTag: tagNumber,
      callReference: baggage?.tagNumber ?? tagNumber,
    });
    if (!result.ok) throw new Error(result.error.message);
    callRef.current = result.data;
    setCall(result.data);
    setNotice(result.data.state === 'QUEUED'
      ? 'Request saved. You are queued for an Inline receiver.'
      : 'Request saved. Calling the Inline receiver.');
  }
  const mutate = (event: 'call:accept' | 'call:reject' | 'call:cancel' | 'call:end') => {
    if (!call) return;
    void perform(async (socket) => {
      if (event === 'call:accept') { audio.stopTone(); await audio.enable(); await media.prepare(); }
      const result = await request(socket, event, { requestId: crypto.randomUUID(), callId: call.callId });
      if (!result.ok) throw new Error(result.error.message);
    });
  };
  if (identity.role === 'ADMIN') return <p className="app-muted mt-4 text-sm">Administrator identity verified. Operational metadata review will be added separately.</p>;
  return (
    <div className="operational-frame">
      {(identity.role === 'RECEIVER' || Boolean(call)) && <ConnectionDiagnostics socket={socket} mediaState={rtc.state} mediaError={rtc.error} />}
      {!ownsCall && <p className="app-muted text-sm">Media is owned by another receiver tab.</p>}
      {identity.role === 'RECEIVER' && call?.state === 'RINGING' && <FloatingIncomingCall call={call} caller={callerName} pending={pending} connected={connected} soundsEnabled={audio.enabled} accept={() => mutate('call:accept')} reject={() => mutate('call:reject')} enableSounds={() => void audio.enable()} />}
      <nav hidden className="workspace-nav mb-4 flex gap-4 text-sm"><button type="button" className="underline" onClick={() => navigate('/')}>Calling page</button><button type="button" className="underline" onClick={() => navigate('/test/dummy-user')}>Dummy user page</button><button type="button" className="underline" onClick={() => navigate('/test/another-page')}>Another application page</button></nav>
      {page !== '/' && <section aria-label="Authenticated test page" className="app-surface rounded-xl border p-4">
        <h3 className="font-semibold">{page === '/test/dummy-user' ? 'Dummy user page' : 'Another application page'}</h3>
        <p>This page uses your real authenticated Calling App account.</p><p>User: {identity.displayName}</p><p>Role: {identity.role}</p><p>Socket.IO: {connected ? 'Connected' : 'Disconnected'}</p><p>Call status: {call?.state ?? 'IDLE'}</p><p>Current callId: <span data-testid="current-call-id">{call?.callId ?? 'None'}</span></p>
        <button type="button" className="auth-button mt-3 rounded border px-3 py-2" onClick={() => window.location.reload()}>Refresh page</button>
        <p className="app-muted mt-3 text-sm">Recent signaling events appear in the Connection status panel.</p>
      </section>}
      <div hidden={page !== '/'}>
      {(identity.role === 'RECEIVER' || Boolean(call)) && <div className="workspace-titlebar">
        <div><p className="workspace-eyebrow">Calling App / Operations</p><h3>{identity.role === 'RECEIVER' ? 'Receiver workspace' : 'Caller workspace'}</h3><p className="workspace-subtitle">{identity.role === 'RECEIVER' ? 'Manage incoming calls and your service queue.' : 'Choose a location and connect to an available receiver.'}</p></div>
        <span className="workspace-live" role="status">{connected ? 'Live connection' : 'Reconnecting'}</span>
      </div>}
      {(identity.role === 'RECEIVER' || Boolean(call)) && <div className="workspace-status-row">
        <button className="auth-button flex items-center gap-2 rounded-lg border px-3 py-2 text-sm" onClick={() => void audio.enable()} disabled={audio.enabled}><Volume2 size={16} />{audio.enabled ? 'Call sounds enabled' : 'Enable call sounds'}</button>
        {!audio.enabled && <span className="app-muted text-xs">Enable sounds to hear ringing and call alerts.</span>}
        {audio.enabled && <span className="app-muted text-xs">Ringing and spoken decline/unavailable alerts are on.</span>}
      </div>}
      {(identity.role === 'RECEIVER' || Boolean(call)) && <VideoWall call={call} local={media.stream} remote={rtc.remote} state={rtc.state} receiver={identity.role === 'RECEIVER'} callerName={callerName} muted={media.muted} cameraOff={media.cameraOff} />}
      {identity.role === 'CALLER' && !call && <section className="caller-flow-card">
        <div className="caller-flow-heading"><p className="airline-eyebrow">In-Line Baggage Screening Portal</p><h3>{callerStep === 'tag' ? 'Find a bag' : callerStep === 'details' ? 'Bag details' : 'VR call initiation'}</h3><p>{callerStep === 'tag' ? 'Scan the baggage label or enter the 10-digit bag tag to begin.' : callerStep === 'details' ? 'Check the baggage record before starting a video call.' : 'Confirm your details and consent, then send the VR call request to Inline.'}</p></div>
        <ol className="caller-flow-steps" aria-label="VR call request steps">{[['tag', 'Bag tag'], ['details', 'Bag details'], ['form', 'VR call initiation']].map(([key, label], index) => <li key={key} className={callerStep === key ? 'is-current' : ['tag', 'details', 'form'].indexOf(callerStep) > index ? 'is-complete' : ''}><span>{index + 1}</span>{label}</li>)}</ol>
        {callerStep === 'tag' && <div className="caller-flow-panel caller-flow-panel-tag"><img className="caller-flow-art" src={appPath('/airline/airport-checking.png')} alt="Airport baggage screening" /><h4>Scan The Bag Tag / Enter 10 Digits Bagtag</h4><form className="bagtag-entry" onSubmit={(event) => { event.preventDefault(); if (pending || !tagNumber.trim()) return; setPending(true); setError(''); void scanBagtag(tagNumber.trim()).then((data) => { setBaggage(data); clearCallerForm(); setCallerStep('details'); }).catch((failure: unknown) => setError(failure instanceof Error ? failure.message : 'Bag tag lookup failed.')).finally(() => setPending(false)); }}><input autoFocus aria-label="Bag tag number" name="tagNumber" autoComplete="off" className="auth-input" maxLength={10} inputMode="numeric" value={tagNumber} onChange={(event) => { setTagNumber(event.target.value.replace(/\D/g, '').slice(0, 10)); setBaggage(null); clearCallerForm(); }} disabled={pending} placeholder="Scan / enter bag tag" /><button type="submit" className="auth-primary" disabled={pending || tagNumber.length !== 10}><span aria-hidden="true">⌕</span>{pending ? 'Searching…' : 'Search'}</button></form></div>}
        {callerStep === 'details' && baggage && <div className="caller-flow-panel"><h4>Bag scan details</h4><div className="baggage-details-grid"><div><small>PASSENGER NAME</small><strong>{baggage.passengerName ?? '—'}</strong></div><div><small>BAG TAG</small><strong>{baggage.tagNumber ?? tagNumber}</strong></div><div><small>TIME / DEPARTURE</small><strong>{baggage.departure ?? '—'}</strong></div><div><small>FLIGHT INFO</small><strong>{baggage.flightInfo ?? '—'}</strong></div><div><small>DESTINATION</small><strong>{baggage.destination ?? '—'}</strong></div><div><small>SEQUENCE NO.</small><strong>{baggage.sequenceNo ?? '—'}</strong></div><div><small>FLIGHT TYPE</small><strong>{baggage.flightType ?? '—'}</strong></div><div><small>TERMINAL</small><strong>{baggage.terminal ?? '—'}</strong></div></div><div className="caller-flow-actions"><button className="auth-button" type="button" onClick={() => setCallerStep('tag')}>Back to bag tag</button><button className="auth-primary" type="button" onClick={() => setCallerStep('form')}>Continue to VR call initiation</button></div></div>}
        {callerStep === 'form' && baggage && <div className="caller-flow-panel"><h4>Start your VR call</h4><p>Complete the required details and attach both images to continue.</p><div className="airline-form-grid"><label>Airline staff name<input name="airlineStaffName" className="auth-input" maxLength={100} value={staffName} onChange={(event) => setStaffName(event.target.value)} disabled={pending} required /></label><label>AEP number<input name="aepNumber" className="auth-input" maxLength={64} value={aepNumber} onChange={(event) => setAepNumber(event.target.value)} disabled={pending} required /></label><label>Bag tag / authorization letter<input name="bagTagDocument" type="file" accept="image/jpeg,image/png" className="auth-input" disabled={pending} onChange={(event) => setTagDocument(event.target.files?.[0] ?? null)} /></label><label>Boarding pass<input name="boardingPassDocument" type="file" accept="image/jpeg,image/png" className="auth-input" disabled={pending} onChange={(event) => setBoardingDocument(event.target.files?.[0] ?? null)} /></label></div>
          <label className="airline-consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} disabled={pending} /><span>I confirm the passenger has consented to proceed with the VR call.</span></label>
          <p className="app-muted mt-2 text-sm">Physical-check location: <strong>{(baggage.physicalCheckLocationId ?? baggage.vrLocationId) == null ? 'No physical-check location is mapped to this bag' : String(baggage.physicalCheckLocationId ?? baggage.vrLocationId)}</strong>. Submitting creates the Admin VR record and Inline notification.</p>
          <div className="caller-flow-actions"><button className="auth-button" type="button" disabled={pending} onClick={() => setCallerStep('details')}>Back</button><button className="auth-primary flex items-center gap-2" type="button" disabled={pending || formSaved || baggage.vrLocationId == null || !staffName.trim() || !aepNumber.trim() || !tagDocument || !boardingDocument || !consent} onClick={() => void performAirlineRequest(async () => {
            const form = new FormData(); form.append('bagtag', String(baggage.uniqid ?? '')); form.append('pubairstf', staffName.trim()); form.append('pubairaep', aepNumber.trim()); form.append('pubbagtag', tagDocument as File); form.append('pubbordng', boardingDocument as File); form.append('consent', '1');
            const result = await submitAirlineForm(form);
            setLegacyCallId(result.callId == null ? '' : String(result.callId)); setFormSaved(true);
            setNotice(result.notificationCreated === true
              ? 'VR call notification sent to Inline.'
              : result.notificationCreated === false
                ? 'An active VR request for this bag is already present in Inline.'
                : 'Admin accepted the request. Check Inline for its notification; this response did not include a call ID.');
            await initiateAirlineCall();
          })}><Phone size={16} aria-hidden="true" />{pending ? 'Sending to Inline…' : formSaved ? 'Sent to Inline' : 'Initiate VR call'}</button></div>
          {formSaved && !call && <button className="auth-primary mt-3 flex items-center gap-2" type="button" disabled={pending || !connected} onClick={() => void performAirlineRequest(initiateAirlineCall)}><Phone size={16} aria-hidden="true" />{connected ? 'Retry video call' : 'Reconnecting to call service…'}</button>}
          {formSaved && <p className="app-accent mt-3 text-sm" role="status">{notice || (legacyCallId ? `VR call ${legacyCallId} was sent to Inline.` : 'VR call request sent to Inline.')}</p>}{baggage.vrLocationId == null && <p className="auth-error mt-3 text-sm">No VR location is mapped to this bag tag in ILHBS.</p>}
        </div>}
      </section>}
      {identity.role === 'RECEIVER' && <div className="workspace-card call-summary"><Monitor size={18} className="app-accent" aria-hidden="true" /><span className="call-summary-item">Receiver status: <strong>{receiver?.state ?? 'OFFLINE'}</strong></span><span className="call-summary-item">Account: <strong>{identity.displayName}</strong></span>{receiver?.locationId && <span className="call-summary-item">System location: <strong>{receiver.locationName ?? receiver.locationId}</strong> ({receiver.locationId})</span>}</div>}
      {call && <div className="workspace-card call-summary">
        <p className="font-medium">{call.state === 'QUEUED' ? 'You are in the queue. Position ' + call.queuePosition + '. Please wait.' : call.state === 'RINGING' ? identity.role === 'RECEIVER' ? 'Incoming call from ' + callerName : 'Calling receiver' : 'Call ' + call.state.toLowerCase()}</p>
        {call.locationName && <p className="app-muted mt-2 text-sm">Location: {call.locationName}{call.deskName ? ' ? ' + call.deskName : ''}</p>}
        {call.callReference && <p className="app-muted mt-2 text-sm">Call reference: {call.callReference}</p>}
        <p className="app-muted mt-2 text-xs">Call ID: {call.callId}</p>
        <div className="mt-4 flex gap-3">
          {call.state === 'RINGING' && identity.role === 'RECEIVER' ? <>
            <button className="auth-primary rounded-lg px-4 py-2" disabled={!connected || pending} onClick={() => mutate('call:accept')}>Accept</button>
            <button className="auth-button rounded-lg border px-4 py-2" disabled={!connected || pending} onClick={() => mutate('call:reject')}>Reject</button>
          </> : <button className="auth-button flex items-center gap-2 rounded-lg border px-4 py-2" disabled={!connected || pending} onClick={() => mutate(['RINGING', 'QUEUED'].includes(call.state) ? 'call:cancel' : 'call:end')}><PhoneOff size={16} aria-hidden="true" />{call.state === 'QUEUED' ? 'Leave queue' : call.state === 'RINGING' ? 'Cancel' : 'End call'}</button>}
        </div>
      </div>}
      {accepted && media.stream && <div className="workspace-card media-controls mt-4 flex flex-wrap gap-3">
        <button className="auth-button flex items-center gap-2 rounded-lg border px-4 py-2" onClick={media.toggleMic}>{media.muted ? <MicOff size={18} /> : <Mic size={18} />}{media.muted ? 'Unmute microphone' : 'Mute microphone'}</button>
        <button className="auth-button flex items-center gap-2 rounded-lg border px-4 py-2" disabled={share.sharing || !media.stream.getVideoTracks().length} onClick={media.toggleCamera}>{media.cameraOff ? <VideoOff size={18} /> : <Video size={18} />}{media.cameraOff ? 'Turn camera on' : 'Turn camera off'}</button>
        <button className="auth-button flex items-center gap-2 rounded-lg border px-4 py-2" disabled={!media.stream.getVideoTracks().length || rtc.state !== 'connected'} onClick={() => { void (share.sharing ? share.stop() : share.start()).catch((failure: unknown) => setError(failure instanceof Error ? failure.message : 'Screen sharing failed.')); }}><ScreenShare size={18} />{share.sharing ? 'Stop sharing' : 'Share screen'}</button>
        {(['audio', 'video'] as const).map((kind) => <label key={kind} className="app-muted text-sm">{kind === 'audio' ? 'Microphone' : 'Camera'}<select name={kind + "Device"} className="auth-input ml-2 rounded-lg border p-2" aria-label={kind === 'audio' ? 'Microphone device' : 'Camera device'} disabled={share.sharing || rtc.state !== 'connected'} value={media.stream?.getTracks().find(track => track.kind === kind)?.getSettings().deviceId ?? ""} onChange={(event) => { setError(''); void media.replaceDevice(kind, event.target.value, rtc.replace).catch(failure => setError(deviceError(failure))); }}><option value="" disabled>Select device</option>{media.devices.filter((item) => item.kind === (kind === 'audio' ? 'audioinput' : 'videoinput')).map((item, index) => <option key={item.deviceId} value={item.deviceId}>{item.label || 'Device ' + (index + 1)}</option>)}</select></label>)}
      </div>}
      {rtc.error && <p className="auth-error mt-4 text-sm" role="alert">{rtc.error}</p>}
      {error && <p className="auth-error mt-4 text-sm" role="alert">{error}</p>}
      {notice && <p className="app-muted mt-4 text-sm" role="status">{notice}</p>}
      {identity.role === 'RECEIVER' && <WaitingCalls calls={waiting} connected={connected} pending={pending} decline={(callId) => { void perform(async (socket) => { const result = await request(socket, 'call:reject', { requestId: crypto.randomUUID(), callId }); if (!result.ok) throw new Error(result.error.message); }); }} />}
      </div>
    </div>
  );
}
