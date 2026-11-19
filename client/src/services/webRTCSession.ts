import { z } from 'zod';
import type { CallSession, ServerToClientEvents } from '@calling-app/contracts';
import { request, type Signaling } from './signaling';
import { apiPath } from './appPath';
const iceSchema = z.object({ iceServers: z.array(z.object({ urls: z.array(z.string()), username: z.string().optional(), credential: z.string().optional() })), iceTransportPolicy: z.enum(['all', 'relay']), expiresAt: z.number().nullable() });
const safeFailures = ['InvalidStateError', 'OperationError', 'NotAllowedError', 'NotReadableError', 'NotFoundError', 'NOT_ACCEPTED', 'STALE_SIGNAL', 'INVALID_STATE', 'OTHER_TAB'];
type Description = Parameters<ServerToClientEvents['call:offer']>[0];
type Candidate = Parameters<ServerToClientEvents['call:ice-candidate']>[0];
export class WebRTCSession {
  private pc: RTCPeerConnection | null = null;
  private disposed = false;
  private makingOffer = false;
  private ignoreOffer = false;
  private settingAnswer = false;
  private queue: Candidate[] = [];
  private chain = Promise.resolve();
  private early: (() => Promise<void>)[] = [];
  private ready = false;
  private restarts = 0;
  private recovery: ReturnType<typeof setTimeout> | undefined;
  private deadline: ReturnType<typeof setTimeout> | undefined;
  private credentialRefresh: ReturnType<typeof setTimeout> | undefined;
  private generation: number;
  private remoteGeneration = -1;
  private reported = false;
  private stage = 'media setup';
  constructor(private socket: Signaling, private call: CallSession, private polite: boolean,
    private remote: (stream: MediaStream) => void, private status: (state: string) => void, private failure: (message: string) => void) {
    this.generation = call.generation;
    socket.on('call:offer', this.offer); socket.on('call:answer', this.answer); socket.on('call:ice-candidate', this.candidate);
    socket.on('call:updated', this.updated); socket.on('connect', this.reconnected);
  }
  private enqueue(action: () => Promise<void>) {
    if (this.disposed) return;
    if (!this.ready) { if (this.early.length >= 256) return this.fail(); this.early.push(action); return; }
    this.chain = this.chain.then(async () => { if (!this.disposed) await action(); }).catch((error: unknown) => { if (!this.disposed) this.fail(error); });
  }
  fail(error?: unknown, stage?: 'device capture') {
    if (this.disposed) return;
    if (stage) this.stage = stage;
    const name = error instanceof Error && safeFailures.includes(error.name) ? ` (${error.name})` : '';
    this.status('failed'); this.failure(`Audio/video failed during ${this.stage}${name}.`);
    if (this.socket.connected) void request(this.socket, 'call:connection-state', { requestId: crypto.randomUUID(), callId: this.call.callId, generation: this.generation, state: 'failed' }).catch(() => {});
    this.close();
  }
  private config = async () => {
    this.stage = 'media authorization';
    const response = await fetch(apiPath('/api/calls/' + this.call.callId + '/ice'), { credentials: 'same-origin' });
    if (!response.ok) throw new Error('Call media authorization failed.');
    const parsed = iceSchema.parse(await response.json());
    clearTimeout(this.credentialRefresh);
    if (!this.disposed && parsed.expiresAt !== null && !this.polite && parsed.iceServers.some(server => server.urls.some(url => /^turns?:/i.test(url)))) {
      this.credentialRefresh = setTimeout(this.refreshCredentials, Math.max(1000, parsed.expiresAt - Date.now() - 60000));
    }
    const iceServers: RTCIceServer[] = parsed.iceServers.map((item) => ({ urls: item.urls, ...(item.username ? { username: item.username } : {}), ...(item.credential ? { credential: item.credential } : {}) }));
    return { iceServers, iceTransportPolicy: parsed.iceTransportPolicy, bundlePolicy: 'max-bundle' as const };
  };
  async start(stream: MediaStream) {
    try {
      const config = await this.config(); if (this.disposed) return;
      this.stage = 'peer connection setup';
      const pc = new RTCPeerConnection(config); this.pc = pc;
      const remoteStream = new MediaStream();
      pc.ontrack = (event) => { if (!remoteStream.getTracks().includes(event.track)) remoteStream.addTrack(event.track); this.remote(remoteStream); };
      pc.onicecandidate = (event) => {
        if (!this.socket.connected || this.disposed) return;
        const item = event.candidate?.toJSON();
        void this.send('call:ice-candidate', { generation: this.generation, candidate: item ? { candidate: item.candidate ?? '', sdpMid: item.sdpMid ?? null, sdpMLineIndex: item.sdpMLineIndex ?? null, ...(item.usernameFragment ? { usernameFragment: item.usernameFragment } : {}) } : null }).catch(() => {});
      };
      pc.onnegotiationneeded = () => this.enqueue(async () => {
        if (!this.socket.connected || pc.signalingState !== 'stable') return;
        const version = this.generation;
        try { this.stage = 'local offer'; this.makingOffer = true; await pc.setLocalDescription(); if (version === this.generation) await this.sendDescription(); }
        finally { this.makingOffer = false; }
      });
      pc.onconnectionstatechange = () => {
        this.status(pc.connectionState);
        if (pc.connectionState === 'connected') {
          this.restarts = 0;
          clearTimeout(this.recovery); clearTimeout(this.deadline);
          this.reportConnected();
        } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') this.scheduleRecovery();
      };
      for (const track of stream.getTracks()) pc.addTrack(track, stream);
      this.status('connecting'); this.ready = true;
      for (const action of this.early.splice(0)) this.enqueue(action);
      this.deadline = setTimeout(() => this.scheduleRecovery(), 25000);
    } catch (error) { if (!this.disposed) this.fail(error); }
  }
  private async send<K extends 'call:offer' | 'call:answer' | 'call:ice-candidate'>(event: K, data: Omit<Parameters<import('@calling-app/contracts').ClientToServerEvents[K]>[0], 'requestId' | 'callId'>) {
    if (this.disposed) return;
    const payload = { ...data, requestId: crypto.randomUUID(), callId: this.call.callId } as Parameters<import('@calling-app/contracts').ClientToServerEvents[K]>[0];
    const result = await request(this.socket, event, payload);
    if (!result.ok) {
      const failure = new Error('Signaling operation refused');
      if (safeFailures.includes(result.error.code)) failure.name = result.error.code;
      this.stage = event === 'call:offer' ? 'signaling offer' : event === 'call:answer' ? 'signaling answer' : 'signaling candidate';
      throw failure;
    }
  }
  private sendDescription = async () => {
    const description = this.pc?.localDescription; if (!description?.sdp) return;
    await this.send(description.type === 'offer' ? 'call:offer' : 'call:answer', { generation: this.generation, sdp: description.sdp });
  };
  private description(data: Description, type: 'offer' | 'answer') {
    if (data.callId !== this.call.callId) return;
    this.enqueue(async () => {
      const pc = this.pc; if (!pc || data.generation !== this.generation) return;
      const readyForOffer = !this.makingOffer && (pc.signalingState === 'stable' || this.settingAnswer);
      this.ignoreOffer = type === 'offer' && !this.polite && !readyForOffer;
      if (this.ignoreOffer) return;
      this.settingAnswer = type === 'answer';
      this.stage = type === 'offer' ? 'remote offer' : 'remote answer';
      try { await pc.setRemoteDescription({ type, sdp: data.sdp }); } finally { this.settingAnswer = false; }
      this.remoteGeneration = data.generation;
      for (const item of this.queue.splice(0)) await this.addCandidate(item);
      if (type === 'offer') { this.stage = 'local answer'; await pc.setLocalDescription(); await this.sendDescription(); }
    });
  }
  private offer = (data: Description) => this.description(data, 'offer');
  private answer = (data: Description) => this.description(data, 'answer');
  private async addCandidate(data: Candidate) {
    if (!data.candidate || data.generation !== this.generation || this.ignoreOffer) return;
    // Ignore candidates from a rolled-back offer in the same generation.
    const ufrag = data.candidate.usernameFragment;
    if (ufrag && !this.pc?.remoteDescription?.sdp.includes('a=ice-ufrag:' + ufrag)) return;
    this.stage = 'remote ICE candidate';
    await this.pc?.addIceCandidate({ candidate: data.candidate.candidate, sdpMid: data.candidate.sdpMid, sdpMLineIndex: data.candidate.sdpMLineIndex, ...(ufrag ? { usernameFragment: ufrag } : {}) });
  }
  private candidate = (data: Candidate) => {
    if (data.callId !== this.call.callId) return;
    this.enqueue(async () => {
      if (data.generation !== this.generation) return;
      // An answer's ICE can arrive while a colliding offer is still ignored.
      // Keep it until the answer establishes the valid ufrag, then filter on flush.
      if (this.ignoreOffer || !this.pc?.remoteDescription || this.remoteGeneration !== this.generation) { if (this.queue.length >= 256) throw new Error('Candidate queue full'); this.queue.push(data); }
      else await this.addCandidate(data);
    });
  };
  private updated = (call: CallSession) => {
    if (call.callId !== this.call.callId) return;
    if (call.generation === this.generation && call.state === 'CONNECTING' && this.pc?.connectionState === 'connected') { this.reported = false; this.reportConnected(); }
    if (call.generation <= this.generation) return;
    this.generation = call.generation; this.queue = []; this.ignoreOffer = false; this.reported = false;
    this.enqueue(async () => {
      if (!this.pc) return;
      if (this.pc.signalingState !== 'stable') await this.pc.setLocalDescription({ type: 'rollback' });
      // A surviving peer needs fresh generation-bound TURN credentials even
      // before expiry: old allocations can occupy the username's quota.
      this.pc.setConfiguration(await this.config());
      if (!this.polite) this.pc.restartIce();
    });
  };
  private reportConnected() {
    if (!this.socket.connected || this.reported || this.disposed) return;
    void request(this.socket, 'call:connection-state', { requestId: crypto.randomUUID(), callId: this.call.callId, generation: this.generation, state: 'connected' }).then((ack) => { if (ack.ok) this.reported = true; }).catch(() => {});
  }
  private refreshCredentials = () => {
    if (this.disposed) return;
    if (!this.socket.connected || this.pc?.connectionState !== 'connected' || this.pc.signalingState !== 'stable') {
      this.credentialRefresh = setTimeout(this.refreshCredentials, 10000); return;
    }
    // One participant advances the shared generation. Both retrieve fresh
    // authenticated, generation-bound credentials through call:updated.
    void request(this.socket, 'call:restart', { requestId: crypto.randomUUID(), callId: this.call.callId }).then(result => {
      if (!result.ok && !this.disposed) this.credentialRefresh = setTimeout(this.refreshCredentials, 10000);
    }).catch(() => { if (!this.disposed) this.credentialRefresh = setTimeout(this.refreshCredentials, 10000); });
  };
  private reconnected = () => {
    // Registration/reconnect in the UI happens first; wait for call:accepted before reporting.
    this.reported = false;
  };
  resume() {
    const state = this.pc?.connectionState;
    if (state === 'connected') this.reportConnected();
    else if (state === 'disconnected' || state === 'failed') this.scheduleRecovery();
    // Initial new/connecting peers use the setup deadline; acceptance is not a failure.
  }
  private scheduleRecovery() {
    clearTimeout(this.recovery);
    this.recovery = setTimeout(() => {
      if (this.disposed || this.pc?.connectionState === 'connected') return;
      if (!this.socket.connected) { this.scheduleRecovery(); return; }
      if (this.restarts >= 2) { this.fail(); return; }
      this.restarts++;
      // Exactly one participant advances the generation; both restart through call:updated.
      if (!this.polite) void request(this.socket, 'call:restart', { requestId: crypto.randomUUID(), callId: this.call.callId }).then((ack) => { if (!ack.ok) this.fail(); }).catch(() => this.fail());
      clearTimeout(this.deadline); this.deadline = setTimeout(() => this.scheduleRecovery(), 12000);
    }, 3000);
  }
  async replace(kind: 'audio' | 'video', track: MediaStreamTrack) {
    const sender = this.pc?.getSenders().find((item) => item.track?.kind === kind);
    if (!sender) throw new Error('No active ' + kind + ' sender.');
    await sender.replaceTrack(track);
  }
  close() {
    if (this.disposed) return;
    this.disposed = true; clearTimeout(this.recovery); clearTimeout(this.deadline); clearTimeout(this.credentialRefresh); this.queue = []; this.early = [];
    this.socket.off('call:offer', this.offer); this.socket.off('call:answer', this.answer); this.socket.off('call:ice-candidate', this.candidate); this.socket.off('call:updated', this.updated); this.socket.off('connect', this.reconnected);
    if (this.pc) { this.pc.ontrack = null; this.pc.onicecandidate = null; this.pc.onnegotiationneeded = null; this.pc.onconnectionstatechange = null; this.pc.getReceivers().forEach((receiver) => receiver.track?.stop()); this.pc.close(); }
    this.pc = null;
  }
}
