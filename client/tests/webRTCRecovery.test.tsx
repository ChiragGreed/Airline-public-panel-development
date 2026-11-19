import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import { WebRTCSession } from '../src/services/webRTCSession';
import type { Signaling } from '../src/services/signaling';
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it('does not restart negotiation when acceptance resumes a peer still initializing', async () => {
  vi.useFakeTimers();
  const socket = Object.assign(new EventEmitter(), { connected: true });
  const emitted = vi.spyOn(socket, 'emit');
  const engine = new WebRTCSession(socket as unknown as Signaling, { callId: 'initializing', callerId: 'caller', receiverId: 'receiver', receiverEndpointId: 'receiver', state: 'ACCEPTED', generation: 0, createdAt: Date.now() }, false, () => {}, () => {}, () => {});
  engine.resume(); await vi.advanceTimersByTimeAsync(5000);
  expect(emitted).not.toHaveBeenCalled(); engine.close();
  expect(socket.eventNames()).toEqual([]);
});
it('buffers answer candidates while ignoring a colliding offer and filters the rejected ICE generation', async () => {
  vi.useFakeTimers();
  class Stream { getTracks() { return []; } addTrack() {} }
  class Peer {
    signalingState = 'stable'; connectionState = 'new';
    localDescription: { type: 'offer' | 'answer'; sdp: string } | null = null;
    remoteDescription: RTCSessionDescriptionInit | null = null;
    onnegotiationneeded: (() => void) | null = null;
    ontrack = null; onicecandidate = null; onconnectionstatechange = null;
    async setLocalDescription() { this.localDescription = { type: 'offer', sdp: 'local-test-description' }; this.signalingState = 'have-local-offer'; }
    async setRemoteDescription(description: RTCSessionDescriptionInit) { this.remoteDescription = description; this.signalingState = 'stable'; }
    addIceCandidate = vi.fn(async () => {});
    addTrack() {} getReceivers() { return []; } getSenders() { return []; } close() { this.connectionState = 'closed'; }
  }
  const peers: Peer[] = [];
  vi.stubGlobal('MediaStream', Stream);
  vi.stubGlobal('RTCPeerConnection', class extends Peer { constructor() { super(); peers.push(this); } });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ iceServers: [], iceTransportPolicy: 'all', expiresAt: Date.now() + 600000 })));
  class Transport extends EventEmitter {
    connected = true;
    override emit(name: string, ...args: unknown[]) {
      const ack = args.at(-1); if (typeof ack === 'function') { ack({ ok: true, data: undefined }); return true; }
      return super.emit(name, ...args);
    }
  }
  const socket = new Transport();
  const engine = new WebRTCSession(socket as unknown as Signaling, { callId: 'collision', callerId: 'caller', receiverId: 'receiver', receiverEndpointId: 'receiver', state: 'ACCEPTED', generation: 0, createdAt: Date.now() }, false, () => {}, () => {}, () => {});
  await engine.start(new Stream() as unknown as MediaStream);
  const peer = peers[0]!;
  peer.onnegotiationneeded?.(); await vi.waitFor(() => expect(peer.signalingState).toBe('have-local-offer'));
  socket.emit('call:offer', { callId: 'collision', generation: 0, sdp: 'a=ice-ufrag:ignored' });
  for (const fragment of ['ignored', 'valid-answer']) socket.emit('call:ice-candidate', { callId: 'collision', generation: 0, candidate: { candidate: 'test-candidate', sdpMid: '0', sdpMLineIndex: 0, usernameFragment: fragment } });
  expect(peer.addIceCandidate).not.toHaveBeenCalled();
  socket.emit('call:answer', { callId: 'collision', generation: 0, sdp: 'a=ice-ufrag:valid-answer' });
  await vi.waitFor(() => expect(peer.addIceCandidate).toHaveBeenCalledOnce());
  expect(peer.addIceCandidate).toHaveBeenCalledWith(expect.objectContaining({ usernameFragment: 'valid-answer' }));
  engine.close();
});
