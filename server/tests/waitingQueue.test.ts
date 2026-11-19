import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { Identity } from '@calling-app/contracts';
import { CallManager, type Notification } from '../src/services/callManager.js';
import { ReceiverManager } from '../src/services/receiverManager.js';
function setup() {
  let now = 1000000;
  const actor = (name: string): Identity => ({ userId: randomUUID(), displayName: name, role: 'CALLER', authorizedReceiverIds: ['receiver'], expiresAt: now + 3600000 });
  const caller = actor('Active caller'); const one = actor('First waiting caller'); const two = actor('Second waiting caller');
  const receiver: Identity = { ...actor('Receiver'), role: 'RECEIVER', assignedReceiverId: 'receiver' };
  const notifications: { userId: string; value: Notification }[] = [];
  const audits: { event: string; call: unknown }[] = [];
  const receivers = new ReceiverManager(() => {}, () => now); receivers.register(receiver, 'receiver-socket');
  const calls = new CallManager(receivers, (userId, value) => notifications.push({ userId, value }), (event, call) => audits.push({ event, call: { ...call } }), 60000, 30000, () => now);
  const active = calls.initiate(caller, 'receiver'); calls.accept(receiver, active.callId);
  return { caller, one, two, receiver, calls, receivers, active, actor, notifications, audits, advance: (ms: number) => { now += ms; receivers.heartbeat(receiver, 'receiver-socket'); } };
}
describe('busy receiver FIFO queue', () => {
  it('does not create a second receiver call when another receiver registers during reconnect grace', () => {
    const f = setup(); f.receivers.disconnect('receiver-socket'); f.calls.disconnect(f.receiver.userId);
    const replacement = { ...f.receiver, userId: randomUUID() };
    expect(() => f.receivers.register(replacement, 'replacement-socket')).toThrow('already registered');
    expect(() => f.calls.initiate(f.one, 'receiver')).toThrow('offline');
    expect(f.calls.get(f.caller, f.active.callId).state).toBe('RECONNECTING');
    f.calls.end(f.caller, f.active.callId);
    f.receivers.register(replacement, 'replacement-socket');
    expect(f.calls.initiate(f.one, 'receiver').receiverId).toBe(replacement.userId);
  });
  it('keeps waiting callers outside active media and promotes them in arrival order with a new ringing deadline', () => {
    const f = setup(); const first = f.calls.initiate(f.one, 'receiver', 'reference-one', '::ffff:192.0.2.5'); const second = f.calls.initiate(f.two, 'receiver');
    expect(first).toMatchObject({ state: 'QUEUED', queuePosition: 1 }); expect(second.queuePosition).toBe(2);
    expect(() => f.calls.accept(f.receiver, first.callId)).toThrow('not ringing');
    expect(() => f.calls.signal(f.one, first.callId, 0, 'offer', {})).toThrow('accepted');
    expect(() => f.calls.authorizeMedia(f.one, first.callId)).toThrow('acceptance');
    expect(() => f.calls.signal(f.one, f.active.callId, 0, 'ice-candidate', {})).toThrow('not permitted');
    f.advance(10000); f.calls.end(f.caller, f.active.callId);
    expect(f.calls.get(f.one, first.callId)).toMatchObject({ state: 'RINGING', ringDeadline: 1070000 });
    expect(f.calls.get(f.two, second.callId).queuePosition).toBe(1);
    expect(f.calls.queue(f.receiver).map((item) => item.callId)).toEqual([second.callId]);
    f.calls.reject(f.receiver, first.callId);
    expect(f.calls.get(f.two, second.callId).state).toBe('RINGING');
    f.calls.accept(f.receiver, second.callId); expect(f.calls.get(f.two, second.callId).state).toBe('ACCEPTED');
  });
  it('allows callers to leave and receivers to decline a waiting request without touching the active call', () => {
    const f = setup(); const first = f.calls.initiate(f.one, 'receiver'); const second = f.calls.initiate(f.two, 'receiver');
    expect(() => f.calls.cancel(f.two, first.callId)).toThrow('not permitted');
    f.calls.cancel(f.one, first.callId);
    expect(f.calls.get(f.two, second.callId).queuePosition).toBe(1);
    expect(f.calls.get(f.caller, f.active.callId).state).toBe('ACCEPTED');
    f.calls.reject(f.receiver, second.callId);
    expect(f.calls.queue(f.receiver)).toEqual([]); expect(f.receivers.available(f.caller)[0]?.state).toBe('BUSY');
    expect(() => f.calls.initiate(f.one, 'receiver')).not.toThrow();
  });
  it('bounds the queue at ten and rejects duplicate and unauthorized waiting admissions', () => {
    const f = setup(); f.calls.initiate(f.one, 'receiver');
    expect(() => f.calls.initiate(f.one, 'receiver')).toThrow('active call');
    expect(() => f.calls.initiate({ ...f.two, authorizedReceiverIds: [] }, 'receiver')).toThrow('not permitted');
    expect(() => f.calls.initiate({ ...f.two, role: 'ADMIN' }, 'receiver')).toThrow('not permitted');
    for (let index = 1; index < 10; index++) f.calls.initiate(f.actor('Waiting ' + index), 'receiver');
    expect(f.calls.queue(f.receiver)).toHaveLength(10);
    expect(() => f.calls.initiate(f.two, 'receiver')).toThrow('queue is full');
  });
  it('does not apply the 60-second ring timeout while queued but expires waiting at five minutes', () => {
    const f = setup(); const waiting = f.calls.initiate(f.one, 'receiver');
    f.advance(60000); f.calls.tick(); expect(f.calls.get(f.one, waiting.callId).state).toBe('QUEUED');
    f.advance(240000); f.calls.tick(); expect(f.calls.get(f.one, waiting.callId).state).toBe('TIMED_OUT');
    expect(f.calls.queue(f.receiver)).toEqual([]); expect(f.calls.get(f.caller, f.active.callId).state).toBe('ACCEPTED');
  });
  it('removes expired caller identities and disconnected waiting callers without releasing active media', () => {
    const f = setup(); const first = f.calls.initiate({ ...f.one, expiresAt: 1002000 }, 'receiver'); const second = f.calls.initiate(f.two, 'receiver');
    f.advance(2000); f.calls.tick(); expect(f.calls.get(f.one, first.callId).state).toBe('TIMED_OUT');
    f.calls.disconnect(f.two.userId); expect(f.calls.get(f.two, second.callId).state).toBe('CANCELLED');
    expect(f.calls.get(f.receiver, f.active.callId).state).toBe('ACCEPTED');
    expect(f.receivers.available(f.caller)[0]?.state).toBe('BUSY');
  });
  it('clears queues when their receiver goes offline and retains accepted-call reconnect grace', () => {
    const f = setup(); const waiting = f.calls.initiate(f.one, 'receiver');
    f.receivers.disconnect('receiver-socket'); f.calls.disconnect(f.receiver.userId);
    expect(f.calls.get(f.one, waiting.callId).state).toBe('CANCELLED'); expect(f.calls.queue(f.receiver)).toEqual([]);
    expect(f.calls.get(f.caller, f.active.callId).state).toBe('RECONNECTING');
    expect(() => f.calls.initiate(f.two, 'receiver')).toThrow('offline');
  });
  it('reveals observed IP and caller details only to the assigned receiver, never in public call views or audits', () => {
    const f = setup(); const waiting = f.calls.initiate(f.one, 'receiver', 'reference-one', '::ffff:192.0.2.5');
    expect(f.calls.queue(f.receiver)[0]).toMatchObject({ callerDisplayName: f.one.displayName, callerIp: '192.0.2.5', callReference: 'reference-one' });
    expect(() => f.calls.queue(f.one)).toThrow('assigned receiver');
    expect(f.calls.queue({ ...f.receiver, userId: 'foreign-receiver' })).toEqual([]);
    expect(() => f.calls.get(f.two, waiting.callId)).toThrow('not permitted');
    expect(f.calls.get(f.one, waiting.callId)).not.toHaveProperty('callerIp');
    expect(JSON.stringify(f.audits)).not.toContain('192.0.2.5');
    const notification = f.notifications.find((item) => item.value.event === 'call:queue');
    expect(notification?.userId).toBe(f.receiver.userId);
    for (const item of f.notifications.filter((item) => item.userId === f.one.userId)) expect(JSON.stringify(item.value)).not.toContain('192.0.2.5');
  });
});
