import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { locationAvailabilitySchema, type Identity } from '@calling-app/contracts';
import { CallManager, type LocationDirectory, type Notification } from '../src/services/callManager.js';
import { ReceiverManager } from '../src/services/receiverManager.js';
function fixture() {
  let now = 1000000; const locationId = randomUUID(); const otherLocationId = randomUUID();
  const deskLocations = new Map([['desk-1', locationId], ['desk-2', locationId], ['desk-3', otherLocationId]]);
  const directory: LocationDirectory = {
    locationDesks: id => { if (id !== locationId && id !== otherLocationId) throw new Error('Missing location'); return [...deskLocations].filter(([, location]) => location === id).map(([desk]) => desk); },
    locationForDesk: id => deskLocations.get(id), routingLocations: () => [{ locationId, name: 'Shared location', address: 'Administrator-only address' }, { locationId: otherLocationId, name: 'Other location' }], labels: id => ({ deskName: id, locationName: 'Shared location' }),
  };
  const caller = (id: string, desks = ['desk-1', 'desk-2']): Identity => ({ userId: id, role: 'CALLER', displayName: id, authorizedReceiverIds: desks, expiresAt: now + 3600000 });
  const receiver = (id: string, desk: string): Identity => ({ userId: id, role: 'RECEIVER', displayName: id, authorizedReceiverIds: [desk], assignedReceiverId: desk, expiresAt: now + 3600000 });
  const r1 = receiver('receiver-1', 'desk-1'); const r2 = receiver('receiver-2', 'desk-2'); const r3 = receiver('receiver-3', 'desk-3');
  const receivers = new ReceiverManager(() => {}, () => now);
  receivers.register(r1, 'socket-1'); receivers.register(r2, 'socket-2'); receivers.register(r3, 'socket-3');
  const events: { userId: string; notification: Notification }[] = [];
  const calls = new CallManager(receivers, (userId, notification) => events.push({ userId, notification }), () => {}, 60000, 30000, () => now, directory);
  const incoming = (userId: string, callId: string) => events.filter(item => item.userId === userId && item.notification.event === 'call:incoming' && item.notification.payload.callId === callId);
  return { calls, receivers, caller, r1, r2, r3, locationId, otherLocationId, deskLocations, events, incoming, advance: (ms: number) => { now += ms; } };
}
describe('atomic location routing and shared waiting queues', () => {
  it('rings every permitted free desk; first acceptance wins and releases other desks', () => {
    const f = fixture(); const a = f.caller('a'); const b = f.caller('b'); const c = f.caller('c');
    const first = f.calls.initiateLocation(a, f.locationId);
    expect(first.state).toBe('RINGING'); expect(first.receiverId).toBeUndefined();
    expect(f.incoming(f.r1.userId, first.callId)).toHaveLength(1); expect(f.incoming(f.r2.userId, first.callId)).toHaveLength(1);
    const second = f.calls.initiateLocation(b, f.locationId); expect(second.state).toBe('QUEUED');
    const queued = f.calls.initiateLocation(c, f.locationId, 'waiting', '203.0.113.7');
    expect(queued).toMatchObject({ state: 'QUEUED', queuePosition: 2 });
    expect(queued.receiverId).toBeUndefined(); expect(queued.receiverEndpointId).toBeUndefined(); expect(queued.ringDeadline).toBeUndefined();
    expect(f.calls.queue(f.r1).find(waiting => waiting.callId === queued.callId)?.callerIp).toBe('203.0.113.7'); expect(f.calls.queue(f.r2)).toHaveLength(2); expect(f.calls.queue(f.r3)).toHaveLength(0);
    expect(() => f.calls.authorizeMedia(c, queued.callId)).toThrow('acceptance');
    const accepted = f.calls.accept(f.r2, first.callId);
    expect(accepted).toMatchObject({ receiverId: f.r2.userId, receiverEndpointId: 'desk-2', state: 'ACCEPTED' });
    expect(f.calls.get(a, first.callId)).toMatchObject({ state: 'ACCEPTED', receiverEndpointId: 'desk-2' });
    expect(f.incoming(f.r1.userId, first.callId)).toHaveLength(1);
    expect(f.calls.snapshot(f.r1)?.callId).toBe(second.callId);
    expect(() => f.calls.accept(f.r1, first.callId)).toThrow();
    expect(f.calls.get(b, second.callId).state).toBe('RINGING');
    expect(f.incoming(f.r1.userId, second.callId)).toHaveLength(1);
    expect(f.incoming(f.r2.userId, second.callId)).toHaveLength(0);
    f.calls.accept(f.r1, second.callId); f.advance(20000); f.receivers.heartbeat(f.r1, 'socket-1'); f.receivers.heartbeat(f.r2, 'socket-2');
    f.calls.end(b, second.callId);
    expect(f.calls.get(c, queued.callId).state).toBe('RINGING');
    expect(f.incoming(f.r1.userId, queued.callId)).toHaveLength(1); expect(f.incoming(f.r2.userId, queued.callId)).toHaveLength(0);
    expect(f.calls.get(a, first.callId).state).toBe('ACCEPTED');
    expect(f.calls.queue(f.r1)).toHaveLength(0); expect(() => f.calls.accept(f.r2, queued.callId)).toThrow();
  });
  it('keeps FIFO queue order while broadcast calls release desks', () => {
    const f = fixture(); const first = f.calls.initiateLocation(f.caller('a'), f.locationId);
    const second = f.calls.initiateLocation(f.caller('b'), f.locationId);
    const q1 = f.calls.initiateLocation(f.caller('c'), f.locationId); const q2 = f.calls.initiateLocation(f.caller('d'), f.locationId);
    f.calls.cancel(f.caller('a'), first.callId);
    expect(f.calls.get(f.caller('b'), second.callId).state).toBe('RINGING');
    expect(f.incoming(f.r1.userId, second.callId)).toHaveLength(1); expect(f.incoming(f.r2.userId, second.callId)).toHaveLength(1);
    f.calls.cancel(f.caller('b'), second.callId);
    expect(f.calls.get(f.caller('c'), q1.callId).state).toBe('RINGING');
    expect(f.calls.get(f.caller('d'), q2.callId)).toMatchObject({ state: 'QUEUED', queuePosition: 1 });
    const newcomer = f.calls.initiateLocation(f.caller('new'), f.locationId); expect(newcomer.state).toBe('QUEUED');
    f.calls.cancel(f.caller('c'), q1.callId); expect(f.calls.get(f.caller('d'), q2.callId).state).toBe('RINGING');
    expect(f.calls.queue(f.r1)[0]?.callId).toBe(newcomer.callId);
  });
  it('lets one desk decline without cancelling ringing at another desk', () => {
    const f = fixture(); const call = f.calls.initiateLocation(f.caller('caller'), f.locationId);
    f.calls.reject(f.r1, call.callId);
    expect(f.calls.get(f.caller('caller'), call.callId).state).toBe('RINGING');
    expect(f.calls.snapshot(f.r1)).toBeNull(); expect(f.calls.snapshot(f.r2)?.callId).toBe(call.callId);
    expect(f.incoming(f.r2.userId, call.callId)).toHaveLength(1);
    expect(() => f.calls.accept(f.r1, call.callId)).toThrow();
    expect(f.calls.accept(f.r2, call.callId)).toMatchObject({ receiverEndpointId: 'desk-2', state: 'ACCEPTED' });
  });
  it('retains location waiting across a receiver disconnect and synchronizes the returning target', () => {
    const f = fixture(); const ringing = f.calls.initiateLocation(f.caller('a'), f.locationId);
    const q = f.calls.initiateLocation(f.caller('b'), f.locationId);
    f.receivers.disconnect('socket-1'); f.calls.disconnect(f.r1.userId);
    expect(f.calls.get(f.caller('b'), q.callId).state).toBe('QUEUED');
    f.receivers.register(f.r1, 'socket-rejoined'); f.calls.receiverAvailable();
    expect(f.calls.synchronize(f.r1, true)?.callId).toBe(ringing.callId);
    expect(f.incoming(f.r1.userId, ringing.callId).length).toBeGreaterThan(1);
    f.calls.accept(f.r1, ringing.callId);
    expect(f.calls.get(f.caller('b'), q.callId).state).toBe('RINGING');
    expect(f.incoming(f.r2.userId, q.callId)).toHaveLength(1);
  });
  it('routes only to caller-permitted desks and hides restricted queue details from other receivers', () => {
    const f = fixture(); const a = f.caller('restricted', ['desk-1']); const first = f.calls.initiateLocation(a, f.locationId);
    const b = f.caller('restricted-waiting', ['desk-1']); const queued = f.calls.initiateLocation(b, f.locationId);
    expect(f.incoming(f.r1.userId, first.callId)).toHaveLength(1); expect(f.incoming(f.r2.userId, first.callId)).toHaveLength(0);
    expect(queued.state).toBe('QUEUED'); expect(f.calls.queue(f.r2)).toHaveLength(0);
    expect(() => f.calls.reject(f.r2, queued.callId)).toThrow('not permitted');
    expect(() => f.calls.initiateLocation(f.caller('forged', ['desk-3']), f.locationId)).toThrow('not permitted');
    f.calls.cancel(a, first.callId); expect(f.calls.get(b, queued.callId).state).toBe('RINGING');
    expect(f.incoming(f.r1.userId, queued.callId)).toHaveLength(1); expect(f.incoming(f.r2.userId, queued.callId)).toHaveLength(0);
  });
  it('retains server-verified Airline desk scope when promoting a queued call', () => {
    const f = fixture();
    f.receivers.joinLocation(f.r1, f.locationId, 'Shared location');
    f.receivers.joinLocation(f.r2, f.locationId, 'Shared location');
    const current = f.calls.initiateLocation(f.caller('current'), f.locationId);
    const airline = f.caller('airline', []);
    const waiting = f.calls.initiateVerifiedBagLocation(airline, f.locationId, 'bag-reference');
    expect(waiting).toMatchObject({ state: 'QUEUED', callReference: 'bag-reference' });
    f.calls.accept(f.r1, current.callId);
    f.calls.end(f.caller('current'), current.callId);
    expect(f.receivers.state('desk-1')).toBe('ONLINE');
    expect(f.calls.snapshot(f.r1)).toBeNull();
    expect(f.calls.get(airline, waiting.callId)).toMatchObject({ state: 'RINGING', locationId: f.locationId });
    expect(f.incoming(f.r1.userId, waiting.callId)).toHaveLength(0);
    expect(f.incoming(f.r2.userId, waiting.callId)).toHaveLength(1);
    expect(f.calls.accept(f.r2, waiting.callId)).toMatchObject({ state: 'ACCEPTED', receiverEndpointId: 'desk-2' });
    expect(() => f.calls.initiateLocation(airline, f.locationId)).toThrow('not permitted');
  });
  it('routes verified Airline calls and waiting workstations by Admin location, not the local desk directory', () => {
    const f = fixture();
    const physicalCheckLocation = '48';
    f.receivers.joinLocation(f.r1, physicalCheckLocation, 'L-3A');
    const airline = f.caller('airline', []);

    expect(f.calls.locationForMappedBag(airline, physicalCheckLocation, 'L-3A')).toMatchObject([
      { locationId: physicalCheckLocation, name: 'L-3A', availableReceivers: 1 },
    ]);
    const current = f.calls.initiateVerifiedBagLocation(airline, physicalCheckLocation, 'bag-1');
    expect(current).toMatchObject({ state: 'RINGING', locationId: physicalCheckLocation });
    expect(f.incoming(f.r1.userId, current.callId)).toHaveLength(1);

    const waiting = f.calls.initiateVerifiedBagLocation(f.caller('next-airline', []), physicalCheckLocation, 'bag-2');
    expect(waiting).toMatchObject({ state: 'QUEUED', locationId: physicalCheckLocation });
    expect(f.calls.queue(f.r1)).toMatchObject([{ callId: waiting.callId, callReference: 'bag-2' }]);

    f.calls.accept(f.r1, current.callId);
    f.calls.end(airline, current.callId);
    expect(f.calls.get(f.caller('next-airline', []), waiting.callId)).toMatchObject({ state: 'RINGING' });
    expect(f.incoming(f.r1.userId, waiting.callId)).toHaveLength(1);
  });
  it('bounds queue capacity, permits decline/cancellation, and expires waiting tickets', () => {
    const f = fixture(); f.calls.initiateLocation(f.caller('a'), f.locationId);
    const waiting = Array.from({ length: 10 }, (_, index) => { const caller = f.caller('waiting-' + index); return { caller, call: f.calls.initiateLocation(caller, f.locationId) }; });
    expect(() => f.calls.initiateLocation(f.caller('overflow'), f.locationId)).toThrow('queue is full');
    expect(() => f.calls.initiateLocation(waiting[0]!.caller, f.locationId)).toThrow('already');
    f.calls.reject(f.r1, waiting[0]!.call.callId); expect(f.calls.get(waiting[0]!.caller, waiting[0]!.call.callId).state).toBe('REJECTED');
    f.calls.cancel(waiting[1]!.caller, waiting[1]!.call.callId); expect(f.calls.queue(f.r1)).toHaveLength(8);
    f.receivers.disconnect('socket-1'); f.receivers.disconnect('socket-2');
    f.advance(300000); f.calls.tick();
    expect(f.calls.get(waiting[2]!.caller, waiting[2]!.call.callId).state).toBe('TIMED_OUT');
    expect(f.calls.queue(f.r1)).toHaveLength(0);
  });
  it('does not route a ticket to a desk moved to another location', () => {
    const f = fixture(); const first = f.calls.initiateLocation(f.caller('a'), f.locationId);
    const queued = f.calls.initiateLocation(f.caller('b'), f.locationId);
    f.deskLocations.set('desk-1', f.otherLocationId); f.calls.cancel(f.caller('a'), first.callId);
    expect(f.calls.get(f.caller('b'), queued.callId).state).toBe('RINGING');
    expect(f.incoming(f.r1.userId, queued.callId)).toHaveLength(0); expect(f.incoming(f.r2.userId, queued.callId)).toHaveLength(1);
  });
  it('continues ringing on another desk if one receiver disconnects during reservation', () => {
    const f = fixture(); const caller = f.caller('retry'); const reserve = f.receivers.reserve.bind(f.receivers);
    vi.spyOn(f.receivers, 'reserve').mockImplementationOnce((identity, desk) => { f.receivers.disconnect('socket-1'); return reserve(identity, desk); });
    expect(f.calls.initiateLocation(caller, f.locationId)).toMatchObject({ state: 'RINGING' });
    expect(f.incoming(f.r1.userId, f.calls.snapshot(f.r2)!.callId)).toHaveLength(0);
    expect(f.calls.snapshot(f.r2)).toMatchObject({ state: 'RINGING' });
  });
  it('dispatches queued work after every desk declines the ringing caller', () => {
    const f = fixture(); const first = f.calls.initiateLocation(f.caller('a'), f.locationId);
    const queuedCaller = f.caller('queued'); const ticket = f.calls.initiateLocation(queuedCaller, f.locationId);
    f.calls.reject(f.r1, first.callId); // desk 2 keeps ringing; the freed desk takes the queued caller
    expect(f.calls.get(queuedCaller, ticket.callId).state).toBe('RINGING');
    expect(f.incoming(f.r1.userId, ticket.callId)).toHaveLength(1); expect(f.incoming(f.r2.userId, ticket.callId)).toHaveLength(0);
    f.calls.reject(f.r2, first.callId);
    expect(f.calls.get(queuedCaller, ticket.callId).state).toBe('RINGING');
  });
  it('reports only authorized locations and rejects all-offline locations', () => {
    const f = fixture(); const publicLocations = locationAvailabilitySchema.array().parse(f.calls.locations(f.caller('a')));
    expect(publicLocations[0]).not.toHaveProperty('address'); expect(publicLocations).toMatchObject([{ locationId: f.locationId, availableReceivers: 2, busyReceivers: 0 }]);
    expect(f.calls.locations(f.caller('limited', ['desk-1']))).toMatchObject([{ locationId: f.locationId, availableReceivers: 1, busyReceivers: 0, offlineReceivers: 0 }]);
    expect(() => f.calls.initiateLocation(f.r1, f.locationId)).toThrow('Caller');
    f.receivers.disconnect('socket-1'); f.receivers.disconnect('socket-2');
    expect(() => f.calls.initiateLocation(f.caller('a'), f.locationId)).toThrow('No receivers');
  });
});
