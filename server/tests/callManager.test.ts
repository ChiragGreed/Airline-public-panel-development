import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { Identity } from '@calling-app/contracts';
import { ReceiverManager } from '../src/services/receiverManager.js';
import { CallManager, type Notification } from '../src/services/callManager.js';
function setup(ringMs = 30000, graceMs = 30000) {
  let now = 1000000;
  const caller: Identity = { userId: randomUUID(), displayName: 'Caller', role: 'CALLER', authorizedReceiverIds: ['receiver-1'], expiresAt: now + 3600000 };
  const receiver: Identity = { userId: randomUUID(), displayName: 'Receiver', role: 'RECEIVER', authorizedReceiverIds: ['receiver-1'], assignedReceiverId: 'receiver-1', expiresAt: now + 3600000 };
  const other = { ...caller, userId: randomUUID() };
  const notifications: { userId: string; value: Notification }[] = [];
  const publish = vi.fn(); const audit = vi.fn();
  const receivers = new ReceiverManager(publish, () => now);
  const calls = new CallManager(receivers, (userId, value) => notifications.push({ userId, value }), audit, ringMs, graceMs, () => now);
  const register = () => receivers.register(receiver, 'receiver-socket');
  return { caller, receiver, other, receivers, calls, notifications, register, audit, advance: (ms: number) => { now += ms; } };
}
describe('receiver identity and presence', () => {
  it('recovers after a 90-second interruption with configured two-minute grace, then enforces expiry', () => {
    const f = setup(30000, 120000); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1'); f.calls.accept(f.receiver, call.callId);
    f.calls.disconnect(f.receiver.userId); f.advance(90000);
    expect(f.calls.synchronize(f.receiver, true)).toMatchObject({ callId: call.callId, state: 'CONNECTING' });
    f.calls.disconnect(f.receiver.userId); f.advance(120001);
    expect(f.calls.synchronize(f.receiver, true)).toBeNull();
  });
  it('restores the same ringing call after receiver refresh without extending its deadline', () => {
    const f = setup(); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1');
    f.receivers.disconnect('receiver-socket'); f.calls.disconnect(f.receiver.userId); f.advance(1000);
    f.receivers.register(f.receiver, 'new-socket');
    expect(f.calls.synchronize(f.receiver, true)).toMatchObject({ callId: call.callId, state: 'RINGING', ringDeadline: call.ringDeadline });
    expect(f.notifications.at(-1)?.value.event).toBe('call:incoming');
    f.calls.accept(f.receiver, call.callId);
    expect(() => f.calls.accept(f.receiver, call.callId)).toThrow('not ringing');
  });
  it.each(['cancel', 'expire', 'grace'] as const)('does not restore a ringing call after %s', reason => {
    const f = setup(60000); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1');
    f.receivers.disconnect('receiver-socket'); f.calls.disconnect(f.receiver.userId);
    if (reason === 'cancel') f.calls.cancel(f.caller, call.callId);
    else f.advance(reason === 'expire' ? 60001 : 30001);
    expect(f.calls.synchronize(f.receiver, true)).toBeNull();
  });
  it('restores an accepted call using the live participant identity and a new generation', () => {
    const f = setup(); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1'); f.calls.accept(f.receiver, call.callId);
    f.calls.disconnect(f.receiver.userId);
    expect(f.calls.synchronize(f.other, true)).toBeNull();
    expect(() => f.calls.synchronize({ ...f.receiver, assignedReceiverId: 'another' }, true)).toThrow('assignment');
    expect(f.calls.synchronize(f.receiver, true)).toMatchObject({ callId: call.callId, generation: call.generation + 1, state: 'CONNECTING' });
    expect(f.notifications.at(-1)?.value.event).toBe('call:accepted');
  });
  it('registers only assigned receivers and lists only permitted receivers', () => {
    const f = setup();
    expect(() => f.receivers.register(f.caller, 'socket')).toThrow('assigned receiver');
    expect(() => f.receivers.register({ ...f.receiver, authorizedReceiverIds: [] }, 'socket')).toThrow();
    expect(f.register()).toEqual({ receiverEndpointId: 'receiver-1', state: 'ONLINE' });
    expect(f.receivers.available(f.caller)).toEqual([{ receiverEndpointId: 'receiver-1', state: 'ONLINE' }]);
    expect(f.receivers.available({ ...f.caller, authorizedReceiverIds: ['receiver-hidden'] })).toEqual([{ receiverEndpointId: 'receiver-hidden', state: 'OFFLINE' }]);
  });
  it('requires the bound socket for heartbeat and expires presence', () => {
    const f = setup(); f.register();
    expect(() => f.receivers.heartbeat(f.receiver, 'other-socket')).toThrow();
    f.advance(60000); expect(f.receivers.staleSockets()).toEqual(['receiver-socket']);
    expect(() => f.calls.initiate(f.caller, 'receiver-1')).toThrow('offline');
    f.receivers.disconnect('receiver-socket');
    expect(f.receivers.available(f.caller)[0]?.state).toBe('OFFLINE');
  });
  it('rejects a second identity or socket for the occupied receiver', () => {
    const f = setup(); f.register();
    expect(() => f.receivers.register({ ...f.receiver, userId: randomUUID() }, 'another')).toThrow('already registered');
    expect(() => f.receivers.register(f.receiver, 'another')).toThrow('active connection');
  });
});
describe('authoritative one-to-one call lifecycle', () => {
  it('enforces a non-default seconds configuration at its exact deadline', () => {
    const f = setup(12 * 1000); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1');
    expect(call.ringDeadline).toBe(call.createdAt + 12000);
    f.advance(11999); f.calls.tick(); expect(f.calls.get(f.caller, call.callId).state).toBe('RINGING');
    f.advance(1); expect(() => f.calls.accept(f.receiver, call.callId)).toThrow('ended');
    expect(f.calls.get(f.caller, call.callId).state).toBe('TIMED_OUT');
  });
  it('keeps a call ringing until exactly 60 seconds and then releases both participants', () => {
    const f = setup(60000); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1');
    expect(call.ringDeadline).toBe(call.createdAt + 60000);
    f.advance(59999); f.receivers.heartbeat(f.receiver, 'receiver-socket'); f.calls.tick(); expect(f.calls.get(f.caller, call.callId).state).toBe('RINGING');
    f.advance(1); f.calls.tick(); expect(f.calls.get(f.caller, call.callId).state).toBe('TIMED_OUT');
    expect(f.notifications.some((item) => item.value.event === 'call:timeout')).toBe(true);
    expect(() => f.calls.initiate(f.caller, 'receiver-1')).not.toThrow();
  });
  it('atomically reserves a receiver and delivers the caller identity/reference', () => {
    const f = setup(); f.register();
    const call = f.calls.initiate(f.caller, 'receiver-1', 'check-123');
    expect(call.state).toBe('RINGING');
    expect(f.notifications[0]?.value).toMatchObject({ event: 'call:incoming', payload: { callerDisplayName: 'Caller', callReference: 'check-123' } });
    expect(f.calls.initiate(f.other, 'receiver-1')).toMatchObject({ state: 'QUEUED', queuePosition: 1 });
    expect(() => f.calls.initiate(f.caller, 'receiver-1')).toThrow('active call');
    expect(f.receivers.available(f.caller)[0]?.state).toBe('RINGING');
  });
  it('rejects unauthorized receiver admission, admin joining and foreign signaling', () => {
    const f = setup(); f.register();
    expect(() => f.calls.initiate({ ...f.caller, authorizedReceiverIds: [] }, 'receiver-1')).toThrow('not permitted');
    const call = f.calls.initiate(f.caller, 'receiver-1');
    expect(() => f.calls.get(f.other, call.callId)).toThrow('not permitted');
    expect(() => f.calls.get({ ...f.caller, role: 'ADMIN' }, call.callId)).toThrow('not permitted');
    expect(() => f.calls.signal(f.other, call.callId, 0, 'offer', {})).toThrow('not permitted');
  });
  it('requires the receiver to accept before negotiation', () => {
    const f = setup(); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1');
    expect(() => f.calls.signal(f.caller, call.callId, 0, 'offer', {})).toThrow('accepted');
    expect(() => f.calls.accept(f.caller, call.callId)).toThrow('assigned receiver');
    expect(f.calls.accept(f.receiver, call.callId).state).toBe('ACCEPTED');
    const accepted = f.notifications.filter((item) => item.value.event === 'call:accepted');
    expect(accepted).toHaveLength(2);
    expect(accepted.find((item) => item.userId === f.receiver.userId)?.value).toMatchObject({ payload: { polite: true } });
    expect(accepted.find((item) => item.userId === f.caller.userId)?.value).toMatchObject({ payload: { polite: false } });
  });
  it('forwards only participant signaling and rejects stale generations', () => {
    const f = setup(); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1'); f.calls.accept(f.receiver, call.callId);
    f.calls.signal(f.caller, call.callId, 0, 'offer', { callId: call.callId, generation: 0, sdp: 'test-sdp' });
    expect(f.notifications.at(-1)?.userId).toBe(f.receiver.userId);
    expect(() => f.calls.signal(f.caller, call.callId, 0, 'answer', {})).toThrow('peer offer');
    f.calls.signal(f.receiver, call.callId, 0, 'answer', {});
    expect(f.calls.restart(f.caller, call.callId).generation).toBe(1);
    expect(() => f.calls.signal(f.receiver, call.callId, 0, 'ice-candidate', {})).toThrow('Obsolete');
  });
  it('permits simultaneous offers for client perfect-negotiation handling', () => {
    const f = setup(); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1'); f.calls.accept(f.receiver, call.callId);
    f.calls.signal(f.caller, call.callId, 0, 'offer', {});
    expect(() => f.calls.signal(f.receiver, call.callId, 0, 'offer', {})).not.toThrow();
  });
  it.each(['reject', 'cancel'] as const)('%s releases the reservation and invalidates stale signaling', (operation) => {
    const f = setup(); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1');
    if (operation === 'reject') f.calls.reject(f.receiver, call.callId); else f.calls.cancel(f.caller, call.callId);
    expect(f.receivers.available(f.caller)[0]?.state).toBe('ONLINE');
    expect(() => f.calls.signal(f.caller, call.callId, 0, 'offer', {})).toThrow('ended');
    expect(() => f.calls.initiate(f.other, 'receiver-1')).not.toThrow();
  });
  it('times out at the deadline even if accept arrives before the timer tick', () => {
    const f = setup(); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1');
    f.advance(30000);
    expect(() => f.calls.accept(f.receiver, call.callId)).toThrow('ended');
    expect(f.calls.get(f.caller, call.callId).state).toBe('TIMED_OUT');
    expect(f.receivers.available(f.caller)[0]?.state).toBe('ONLINE');
  });
  it('cancels ringing calls on disconnect', () => {
    const f = setup(); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1');
    f.calls.disconnect(f.caller.userId);
    expect(f.calls.get(f.receiver, call.callId).state).toBe('CANCELLED');
  });
  it('resumes accepted calls only with the participant reconnect token, and rotates it', () => {
    const f = setup(); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1'); f.calls.accept(f.receiver, call.callId);
    const event = f.notifications.find((item) => item.userId === f.caller.userId && item.value.event === 'call:accepted')?.value;
    if (event?.event !== 'call:accepted') throw new Error('No acceptance');
    f.calls.disconnect(f.caller.userId);
    expect(f.calls.get(f.receiver, call.callId).state).toBe('RECONNECTING');
    expect(() => f.calls.reconnect(f.caller, call.callId, 'wrong')).toThrow('authorization failed');
    expect(f.calls.reconnect(f.caller, call.callId, event.payload.reconnectToken).state).toBe('CONNECTING');
    expect(() => f.calls.reconnect(f.caller, call.callId, event.payload.reconnectToken)).toThrow('authorization failed');
  });
  it('fails accepted calls after reconnect grace and releases the receiver', () => {
    const f = setup(); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1'); f.calls.accept(f.receiver, call.callId);
    f.receivers.disconnect('receiver-socket'); f.calls.disconnect(f.receiver.userId);
    f.advance(30000); f.calls.tick();
    expect(f.calls.get(f.caller, call.callId).state).toBe('FAILED');
    expect(f.receivers.available(f.caller)[0]?.state).toBe('OFFLINE');
  });
  it('requires independent connected reports and does not equate acceptance with media', () => {
    const f = setup(); f.register(); const call = f.calls.initiate(f.caller, 'receiver-1'); f.calls.accept(f.receiver, call.callId);
    f.calls.connectionReport(f.caller, call.callId, 0, 'connected');
    expect(f.calls.get(f.caller, call.callId).state).toBe('ACCEPTED');
    f.calls.connectionReport(f.receiver, call.callId, 0, 'connected');
    expect(f.calls.get(f.caller, call.callId).state).toBe('CONNECTED');
    expect(f.audit).toHaveBeenCalledWith('call.connected_reported_by_both_peers', expect.anything());
    f.calls.end(f.caller, call.callId);
    expect(f.receivers.available(f.caller)[0]?.state).toBe('ONLINE');
  });
});
