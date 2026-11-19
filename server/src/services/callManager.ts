import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Identity, CallSession, CallState, ServerToClientEvents, WaitingCall, AssignedCallSession, LocationAvailability } from '@calling-app/contracts';
import type { ReceiverManager } from './receiverManager.js';
import { AuthError } from './authError.js';
export type Notification = { [K in keyof ServerToClientEvents]: { event: K; payload: Parameters<ServerToClientEvents[K]>[0] } }[keyof ServerToClientEvents];
type Notify = (userId: string, notification: Notification) => void;
export interface LocationDirectory {
  locationDesks(id: string): string[];
  locationForDesk(id: string): string | undefined;
  routingLocations(): { locationId: string; name: string }[];
  labels(id: string): { deskName?: string; locationName?: string };
}
interface Record {
  caller: Identity; callerIp: string;
  eligibleReceiverIds: string[];
  serverAuthorizedLocation: boolean;
  call: CallSession; ringDeadline: number; endedAt?: number;
  ringingTargets?: Map<string, Identity>;
  reconnectHashes: Map<string, Buffer>; absent: Map<string, number>;
  offerSenders: Set<string>; mediaReports: Set<string>;
}
const terminal = new Set<CallState>(['REJECTED', 'CANCELLED', 'TIMED_OUT', 'FAILED', 'ENDED']);
const accepted = new Set<CallState>(['ACCEPTED', 'CONNECTING', 'CONNECTED', 'RECONNECTING']);
const hash = (token: string) => createHash('sha256').update(token).digest();
export class CallManager {
  private readonly records = new Map<string, Record>();
  private readonly activeUsers = new Map<string, string>();
  private readonly activeReceiverEndpoints = new Map<string, string>();
  private readonly queues = new Map<string, string[]>();
  private readonly queueViews = new Map<string, string>();
  private readonly locationQueues = new Map<string, string[]>();
  private readonly routingOrder = new Map<string, number>();
  private routingSequence = 0;
  private readonly dispatching = new Set<string>();
  constructor(
    private readonly receivers: ReceiverManager,
    private readonly deliver: Notify,
    private readonly audit: (event: string, call: CallSession) => void,
    private readonly ringMs = 60000,
    private readonly graceMs = 30000,
    private readonly now: () => number = Date.now,
    private readonly directory?: LocationDirectory,
  ) {}
  private notify(userId: string | undefined, notification: Notification) { if (userId) this.deliver(userId, notification); }
  private assigned(item: Record): AssignedCallSession {
    if (!item.call.receiverId || !item.call.receiverEndpointId) throw new AuthError(409, 'NOT_ASSIGNED', 'Call is not assigned to a receiver.');
    return item.call as AssignedCallSession;
  }
  private member(identity: Identity, id: string): Record {
    const item = this.records.get(id);
    if (!item) throw new AuthError(403, 'FORBIDDEN', 'Call access is not permitted.');
    const isCaller = identity.role === 'CALLER' && identity.userId === item.call.callerId;
    const isAssignedReceiver = identity.role === 'RECEIVER' && identity.userId === item.call.receiverId && identity.assignedReceiverId === item.call.receiverEndpointId && identity.authorizedReceiverIds.includes(item.call.receiverEndpointId ?? '');
    const ringingDesk = identity.role === 'RECEIVER' && item.call.state === 'RINGING' ? identity.assignedReceiverId : undefined;
    const ringingIdentity = ringingDesk ? item.ringingTargets?.get(ringingDesk) : undefined;
    const isRingingReceiver = Boolean(ringingDesk && ringingIdentity?.userId === identity.userId && identity.authorizedReceiverIds.includes(ringingDesk) && this.locationForDesk(ringingDesk) === item.call.locationId && (!this.directory || item.serverAuthorizedLocation || item.caller.authorizedReceiverIds.includes(ringingDesk)));
    if (!isCaller && !isAssignedReceiver && !isRingingReceiver) {
      if (identity.role === 'RECEIVER' && identity.userId === item.call.receiverId && identity.assignedReceiverId !== item.call.receiverEndpointId) throw new AuthError(403, 'FORBIDDEN', 'Receiver assignment does not match this call.');
      throw new AuthError(403, 'FORBIDDEN', 'Call access is not permitted.');
    }
    return item;
  }
  get(identity: Identity, id: string) { return { ...this.member(identity, id).call }; }
  private locationForDesk(id: string) { return this.receivers.locationForEndpoint(id) ?? this.directory?.locationForDesk(id); }
  private locationName(locationId: string) { return this.directory?.routingLocations().find(item => item.locationId === locationId)?.name ?? this.receivers.locationName(locationId); }
  authorizeMedia(identity: Identity, id: string) {
    const item = this.current(identity, id);
    if (!accepted.has(item.call.state)) throw new AuthError(409, 'NOT_ACCEPTED', 'Media configuration requires receiver acceptance.');
    return { ...this.assigned(item) };
  }
  private current(identity: Identity, id: string): Record {
    this.tick();
    const item = this.member(identity, id);
    if (terminal.has(item.call.state)) throw new AuthError(409, 'CALL_ENDED', 'Call has ended.');
    return item;
  }
  initiate(identity: Identity, receiverEndpointId: string, reference?: string, observedIp = 'Unknown'): AssignedCallSession {
    this.tick();
    if (this.activeUsers.has(identity.userId)) throw new AuthError(409, 'ALREADY_IN_CALL', 'You already have an active call.');
    if (this.records.size >= 5000) throw new AuthError(503, 'CALL_CAPACITY', 'Call service is at capacity.');
    const receiver = this.receivers.receiverFor(identity, receiverEndpointId);
    const activeId = this.activeReceiverEndpoints.get(receiverEndpointId);
    const active = activeId ? this.records.get(activeId) : undefined;
    if (active && active.call.receiverId !== receiver.userId) throw new AuthError(409, 'RECEIVER_BUSY', 'The previous receiver call is reconnecting. Please try again shortly.');
    const queued = Boolean(active) || this.activeUsers.has(receiver.userId);
    const queue = this.queues.get(receiverEndpointId) ?? [];
    if (queued && queue.length >= 10) throw new AuthError(429, 'QUEUE_FULL', 'The waiting queue is full. Please try again later.');
    if (!queued) this.receivers.reserve(identity, receiverEndpointId);
    const call: AssignedCallSession = { callId: randomUUID(), callerId: identity.userId, receiverId: receiver.userId, receiverEndpointId, state: queued ? 'QUEUED' : 'RINGING', generation: 0, createdAt: this.now(), ...(reference ? { callReference: reference } : {}) };
    if (queued) { call.queuePosition = queue.length + 1; call.queueExpiresAt = this.now() + 300000; }
    else call.ringDeadline = this.now() + this.ringMs;
    const normalized = observedIp.startsWith('::ffff:') ? observedIp.slice(7) : observedIp;
    this.records.set(call.callId, { caller: identity, callerIp: isIP(normalized) ? normalized : 'Unknown', eligibleReceiverIds: [receiverEndpointId], serverAuthorizedLocation: false, call, ringDeadline: call.ringDeadline ?? 0, reconnectHashes: new Map(), absent: new Map(), offerSenders: new Set(), mediaReports: new Set() });
    this.activeUsers.set(identity.userId, call.callId);
    if (queued) { queue.push(call.callId); this.queues.set(receiverEndpointId, queue); this.audit('call.queued', call); this.publishQueue(receiverEndpointId, receiver.userId); }
    else {
      this.activeReceiverEndpoints.set(receiverEndpointId, call.callId);
      this.activeUsers.set(receiver.userId, call.callId); this.audit('call.ringing', call);
      this.notify(receiver.userId, { event: 'call:incoming', payload: { ...call, callerDisplayName: identity.displayName } });
    }
    return { ...call };
  }
  locations(identity: Identity): LocationAvailability[] {
    if (identity.role !== 'CALLER') throw new AuthError(403, 'FORBIDDEN', 'Caller role required.');
    // Airline identities have no broad desk grants. Their location visibility is
    // derived from a verified bag scan through locationForMappedBag instead.
    if (identity.authorizedReceiverIds.length === 0) return [];
    const locations = this.directory?.routingLocations() ?? [...new Set(this.receivers.allLocationIds())].map(locationId => ({ locationId, name: this.receivers.locationName(locationId) }));
    return locations.flatMap(location => {
      const desks = this.directory ? this.directory.locationDesks(location.locationId).filter(id => identity.authorizedReceiverIds.includes(id)) : this.receivers.endpointIdsAt(location.locationId);
      if (!desks.length) return [];
      let availableReceivers = 0; let busyReceivers = 0; let offlineReceivers = 0;
      for (const id of desks) {
        const receiver = this.receivers.onlineIdentity(id);
        if (!receiver) { offlineReceivers++; continue; }
        if (this.isFree(identity, id)) availableReceivers++; else busyReceivers++;
      }
      return [{ locationId: location.locationId, name: location.name, availableReceivers, busyReceivers, offlineReceivers, waitingCalls: (this.locationQueues.get(location.locationId) ?? []).length }];
    });
  }
  locationForMappedBag(identity: Identity, locationId: string, locationName: string): LocationAvailability[] {
    if (identity.role !== 'CALLER') throw new AuthError(403, 'FORBIDDEN', 'Caller role required.');
    // The caller may view this location only after the Airline API verifies its bag scan.
    const desks = this.receivers.endpointIdsAt(locationId);
    if (!desks.length) return [];
    let availableReceivers = 0; let busyReceivers = 0; let offlineReceivers = 0;
    for (const id of desks) {
      const receiver = this.receivers.onlineIdentity(id);
      if (!receiver) { offlineReceivers++; continue; }
      if (this.isFree(identity, id)) availableReceivers++; else busyReceivers++;
    }
    return [{ locationId, name: locationName || this.locationName(locationId), availableReceivers, busyReceivers, offlineReceivers, waitingCalls: (this.locationQueues.get(locationId) ?? []).length }];
  }
  private eligible(identity: Identity, locationId: string): string[] {
    if (identity.role !== 'CALLER') throw new AuthError(403, 'FORBIDDEN', 'Caller role required.');
    const desks = this.directory ? this.directory.locationDesks(locationId).filter(id => identity.authorizedReceiverIds.includes(id)) : this.receivers.endpointIdsAt(locationId);
    if (!desks.length) throw new AuthError(403, 'FORBIDDEN', 'Location access is not permitted.');
    return desks;
  }
  private isFree(identity: Identity, id: string): boolean {
    const receiver = this.receivers.onlineIdentity(id);
    return Boolean(receiver && !this.activeUsers.has(receiver.userId) && !this.activeReceiverEndpoints.has(id) && this.receivers.state(id) === 'ONLINE');
  }
  private selectDesks(identity: Identity, locationId: string, eligibleDesks = this.eligible(identity, locationId)): string[] {
    return eligibleDesks.filter(id => this.isFree(identity, id)).sort((a, b) => (this.routingOrder.get(a) ?? 0) - (this.routingOrder.get(b) ?? 0) || a.localeCompare(b));
  }
  initiateLocation(identity: Identity, locationId: string, reference?: string, observedIp = 'Unknown', mappedLocationName?: string): CallSession {
    return this.initiateAtLocation(identity, locationId, this.eligible(identity, locationId), reference, observedIp, mappedLocationName, false);
  }
  initiateVerifiedBagLocation(identity: Identity, locationId: string, reference?: string, observedIp = 'Unknown', mappedLocationName?: string): CallSession {
    if (identity.role !== 'CALLER') throw new AuthError(403, 'FORBIDDEN', 'Caller role required.');
    const desks = this.receivers.endpointIdsAt(locationId);
    if (!desks.length) throw new AuthError(409, 'LOCATION_UNAVAILABLE', 'No receiver is currently registered at the verified physical-check location.');
    return this.initiateAtLocation(identity, locationId, desks, reference, observedIp, mappedLocationName, true);
  }
  private initiateAtLocation(identity: Identity, locationId: string, desks: string[], reference?: string, observedIp = 'Unknown', mappedLocationName?: string, serverAuthorizedLocation = false): CallSession {
    this.tick();
    if (this.activeUsers.has(identity.userId)) throw new AuthError(409, 'ALREADY_IN_CALL', 'You already have an active call.');
    if (this.records.size >= 5000) throw new AuthError(503, 'CALL_CAPACITY', 'Call service is at capacity.');
    if (!desks.some(id => this.receivers.onlineIdentity(id))) throw new AuthError(409, 'LOCATION_UNAVAILABLE', 'No receivers are online at this location. Please try again later.');
    const queue = this.locationQueues.get(locationId) ?? [];
    const free = this.selectDesks(identity, locationId, desks);
    if (!free.length && queue.length >= 10) throw new AuthError(429, 'QUEUE_FULL', 'The location waiting queue is full. Please try again later.');
    const call: CallSession = { callId: randomUUID(), callerId: identity.userId, locationId, locationName: mappedLocationName ?? this.locationName(locationId), state: 'QUEUED', generation: 0, createdAt: this.now(), queuePosition: queue.length + 1, queueExpiresAt: this.now() + 300000, ...(reference ? { callReference: reference } : {}) };
    const normalized = observedIp.startsWith('::ffff:') ? observedIp.slice(7) : observedIp;
    const item: Record = { caller: identity, callerIp: isIP(normalized) ? normalized : 'Unknown', eligibleReceiverIds: desks, serverAuthorizedLocation, call, ringDeadline: 0, reconnectHashes: new Map(), absent: new Map(), offerSenders: new Set(), mediaReports: new Set() };
    this.records.set(call.callId, item); this.activeUsers.set(identity.userId, call.callId);
    if (free.length) {
      try { this.assignLocation(item, free); }
      catch (error) {
        this.records.delete(call.callId);
        if (this.activeUsers.get(identity.userId) === call.callId) this.activeUsers.delete(identity.userId);
        throw error;
      }
    }
    else { queue.push(call.callId); this.locationQueues.set(locationId, queue); this.audit('call.queued', call); this.publishLocationQueue(locationId); }
    return { ...call };
  }
  private assignLocation(item: Record, desks: string[]) {
    const targets = new Map<string, Identity>();
    for (const desk of desks) {
      try { targets.set(desk, item.serverAuthorizedLocation && this.directory ? this.receivers.reserveForLocationDesk(item.caller, desk) : this.directory ? this.receivers.reserve(item.caller, desk) : this.receivers.reserveAtLocation(item.caller, desk, item.call.locationId!)); }
      catch { /* A desk that went offline during dispatch is skipped; remaining eligible desks can still ring. */ }
    }
    if (!targets.size) throw new AuthError(409, 'RECEIVER_OFFLINE', 'No receiver remained available to ring.');
    item.call.state = 'RINGING'; delete item.call.queuePosition; delete item.call.queueExpiresAt;
    item.ringDeadline = this.now() + this.ringMs; item.call.ringDeadline = item.ringDeadline;
    item.ringingTargets = targets;
    for (const [desk, receiver] of targets) {
      this.activeUsers.set(receiver.userId, item.call.callId); this.activeReceiverEndpoints.set(desk, item.call.callId);
      this.routingOrder.set(desk, ++this.routingSequence);
    }
    this.audit('call.ringing', item.call);
    this.notify(item.call.callerId, { event: 'call:updated', payload: { ...item.call } });
    for (const [desk, receiver] of targets) {
      const labels = this.directory?.labels(desk);
      this.notify(receiver.userId, { event: 'call:incoming', payload: { ...item.call, receiverId: receiver.userId, receiverEndpointId: desk, ...(labels?.deskName ? { deskName: labels.deskName } : {}), ...(labels?.locationName ? { locationName: labels.locationName } : {}), callerDisplayName: item.caller.displayName } });
    }
  }
  private canViewLocation(identity: Identity, item: Record): boolean {
    const desk = identity.assignedReceiverId;
    return Boolean(item.call.locationId && identity.role === 'RECEIVER' && desk && identity.authorizedReceiverIds.includes(desk) && this.locationForDesk(desk) === item.call.locationId && (this.directory ? item.serverAuthorizedLocation || item.caller.authorizedReceiverIds.includes(desk) : true) && this.receivers.onlineIdentity(desk)?.userId === identity.userId);
  }
  private locationWaiting(identity: Identity): WaitingCall[] {
    const locationId = identity.assignedReceiverId && this.locationForDesk(identity.assignedReceiverId);
    return (locationId ? this.locationQueues.get(locationId) ?? [] : []).flatMap(id => {
      const item = this.records.get(id);
      return item?.call.state === 'QUEUED' && this.canViewLocation(identity, item) ? [{ callId: id, callerDisplayName: item.caller.displayName, callerIp: item.callerIp, enqueuedAt: item.call.createdAt, ...(item.call.callReference ? { callReference: item.call.callReference } : {}) }] : [];
    });
  }
  private publishLocationQueue(locationId: string) {
    const queue = this.locationQueues.get(locationId) ?? [];
    queue.forEach((id, index) => { const item = this.records.get(id); if (item?.call.state === 'QUEUED') { item.call.queuePosition = index + 1; this.notify(item.call.callerId, { event: 'call:updated', payload: { ...item.call } }); } });
    this.publishReceiverQueues();
  }
  private publishReceiverQueues() {
    const visible = new Set<string>();
    const routingLocations = this.directory?.routingLocations() ?? [];
    const locationIds = new Set([
      ...routingLocations.map(location => location.locationId),
      ...this.receivers.allLocationIds(),
    ]);
    for (const locationId of locationIds) {
      const desks = new Set([
        ...(routingLocations.some(location => location.locationId === locationId) ? this.directory?.locationDesks(locationId) ?? [] : []),
        ...this.receivers.endpointIdsAt(locationId),
      ]);
      for (const desk of desks) {
        const receiver = this.receivers.onlineIdentity(desk);
        if (!receiver) continue;
        visible.add(receiver.userId);
        const calls = [...this.waiting(desk, receiver.userId), ...this.locationWaiting(receiver)];
        const fingerprint = createHash('sha256').update(JSON.stringify({ desk, calls })).digest('hex');
        if (this.queueViews.get(receiver.userId) === fingerprint) continue;
        this.queueViews.set(receiver.userId, fingerprint);
        this.notify(receiver.userId, { event: 'call:queue', payload: { receiverEndpointId: desk, calls } });
      }
    }
    for (const id of this.queueViews.keys()) if (!visible.has(id)) this.queueViews.delete(id);
  }
  private dispatchLocations() {
    for (const [locationId, queue] of [...this.locationQueues]) {
      if (this.dispatching.has(locationId)) continue;
      this.dispatching.add(locationId);
      let changed = false;
      try {
        for (const id of [...queue]) {
          const item = this.records.get(id);
          if (!item || item.call.state !== 'QUEUED') { const index = queue.indexOf(id); if (index >= 0) queue.splice(index, 1); changed = true; continue; }
          if (item.caller.expiresAt <= this.now() || (item.call.queueExpiresAt ?? 0) <= this.now()) { this.finish(item, 'TIMED_OUT', 'Waiting queue expired. Please try again later.'); changed = true; continue; }
          let desks: string[];
          try {
            const allowedDesks = item.eligibleReceiverIds.filter(id => item.serverAuthorizedLocation
              ? this.receivers.locationForEndpoint(id) === locationId
              : (this.directory ? this.directory.locationForDesk(id) : this.receivers.locationForEndpoint(id)) === locationId);
            if (!allowedDesks.length) throw new AuthError(403, 'FORBIDDEN', 'Location access is no longer available.');
            desks = this.selectDesks(item.caller, locationId, allowedDesks);
          }
          catch { this.finish(item, 'CANCELLED', 'Location access is no longer available.'); changed = true; continue; }
          if (!desks.length) continue; // Oldest compatible caller: restricted desk permissions never expand.
          try { this.assignLocation(item, desks); } catch { continue; }
          const index = queue.indexOf(id); if (index >= 0) queue.splice(index, 1);
          if (!queue.length) this.locationQueues.delete(locationId); changed = true;
        }
        if (changed) this.publishLocationQueue(locationId);
      } finally { this.dispatching.delete(locationId); }
    }
  }
  receiverAvailable() { this.dispatchLocations(); this.publishReceiverQueues(); }
  queue(identity: Identity): WaitingCall[] {
    if (identity.role !== 'RECEIVER' || !identity.assignedReceiverId || !identity.authorizedReceiverIds.includes(identity.assignedReceiverId)) throw new AuthError(403, 'FORBIDDEN', 'Only the assigned receiver may view waiting calls.');
    return [...this.waiting(identity.assignedReceiverId, identity.userId), ...this.locationWaiting(identity)];
  }
  private waiting(receiverEndpointId: string, receiverId: string): WaitingCall[] {
    return (this.queues.get(receiverEndpointId) ?? []).flatMap((id) => {
      const item = this.records.get(id);
      return item?.call.state === 'QUEUED' && item.call.receiverId === receiverId ? [{ callId: id, callerDisplayName: item.caller.displayName, callerIp: item.callerIp, enqueuedAt: item.call.createdAt, ...(item.call.callReference ? { callReference: item.call.callReference } : {}) }] : [];
    });
  }
  private publishQueue(receiverEndpointId: string, receiverId: string) {
    const queue = this.queues.get(receiverEndpointId) ?? [];
    queue.forEach((id, index) => { const item = this.records.get(id); if (item?.call.state === 'QUEUED') { item.call.queuePosition = index + 1; this.notify(item.call.callerId, { event: 'call:updated', payload: { ...item.call } }); } });
    this.notify(receiverId, { event: 'call:queue', payload: { receiverEndpointId, calls: this.waiting(receiverEndpointId, receiverId) } });
  }
  private promote(receiverEndpointId: string) {
    const queue = this.queues.get(receiverEndpointId);
    if (!queue?.length) return;
    const id = queue[0]!; const item = this.records.get(id);
    if (!item) { queue.shift(); this.promote(receiverEndpointId); return; }
    if (item.caller.expiresAt <= this.now() || (item.call.queueExpiresAt ?? 0) <= this.now()) { this.finish(item, 'TIMED_OUT', 'Waiting queue expired. Please try again later.'); this.promote(receiverEndpointId); return; }
    let receiver: Identity;
    try { receiver = this.receivers.reserve(item.caller, receiverEndpointId); }
    catch { for (const queuedId of [...queue]) { const waiting = this.records.get(queuedId); if (waiting) this.finish(waiting, 'CANCELLED', 'The receiver is unavailable. Please try again later.'); } return; }
    queue.shift(); if (!queue.length) this.queues.delete(receiverEndpointId);
    item.call.receiverId = receiver.userId; item.call.state = 'RINGING';
    delete item.call.queuePosition; delete item.call.queueExpiresAt;
    item.ringDeadline = this.now() + this.ringMs; item.call.ringDeadline = item.ringDeadline;
    this.activeUsers.set(receiver.userId, id);
    this.activeReceiverEndpoints.set(receiverEndpointId, id);
    this.audit('call.queue_promoted', item.call);
    this.notify(item.call.callerId, { event: 'call:updated', payload: { ...item.call } });
    this.notify(receiver.userId, { event: 'call:incoming', payload: { ...item.call, callerDisplayName: item.caller.displayName } });
    this.publishQueue(receiverEndpointId, receiver.userId);
  }
  private issueReconnect(item: Record, userId: string) {
    const token = randomBytes(32).toString('base64url'); item.reconnectHashes.set(userId, hash(token)); return token;
  }
  accept(identity: Identity, id: string) {
    const item = this.current(identity, id); const call = item.call;
    if (identity.role !== 'RECEIVER') throw new AuthError(403, 'FORBIDDEN', 'Only the assigned receiver may accept.');
    if (call.state !== 'RINGING') throw new AuthError(409, 'INVALID_STATE', 'Call is not ringing.');
    const desk = identity.assignedReceiverId;
    const targets = item.ringingTargets ? new Map(item.ringingTargets) : undefined;
    const target = desk ? targets?.get(desk) : undefined;
    if (item.ringingTargets) {
      if (!desk || target?.userId !== identity.userId || !identity.authorizedReceiverIds.includes(desk)) throw new AuthError(403, 'FORBIDDEN', 'This desk is not eligible to accept the call.');
      // This synchronous reservation-to-assignment transition makes the first valid
      // acceptance the sole receiver participant, even if accept requests race.
      call.receiverId = target.userId; call.receiverEndpointId = desk;
      const labels = this.directory?.labels(desk);
      if (labels?.deskName) call.deskName = labels.deskName;
      if (labels?.locationName) call.locationName = labels.locationName;
      delete item.ringingTargets;
    } else if (identity.userId !== call.receiverId || desk !== call.receiverEndpointId) {
      throw new AuthError(403, 'FORBIDDEN', 'Only the assigned receiver may accept.');
    }
    const winnerDesk = call.receiverEndpointId!; const winnerId = call.receiverId!;
    for (const [otherDesk, other] of targets ?? []) if (otherDesk !== winnerDesk) {
      if (this.activeUsers.get(other.userId) === call.callId) this.activeUsers.delete(other.userId);
      if (this.activeReceiverEndpoints.get(otherDesk) === call.callId) this.activeReceiverEndpoints.delete(otherDesk);
      this.receivers.release(otherDesk);
      item.absent.delete(other.userId);
      this.notify(other.userId, { event: 'call:ended', payload: { callId: call.callId, reason: 'Another desk accepted the call.' } });
    }
    for (const [targetDesk, receiver] of targets ?? []) if (targetDesk === winnerDesk) this.activeUsers.set(receiver.userId, call.callId);
    item.absent.delete(winnerId);
    const acceptedCall = this.assigned(item);
    acceptedCall.state = 'ACCEPTED'; this.receivers.setState(acceptedCall.receiverEndpointId, 'BUSY'); this.audit('call.accepted', acceptedCall);
    for (const userId of [acceptedCall.callerId, acceptedCall.receiverId]) {
      this.notify(userId, { event: 'call:accepted', payload: { call: { ...acceptedCall }, polite: userId === acceptedCall.receiverId, reconnectToken: this.issueReconnect(item, userId) } });
    }
    if (acceptedCall.locationId) { this.publishLocationQueue(acceptedCall.locationId); this.dispatchLocations(); }
    return { ...acceptedCall };
  }
  reject(identity: Identity, id: string) {
    this.tick();
    const pending = this.records.get(id);
    if (pending?.call.state === 'QUEUED' && pending.call.locationId && this.canViewLocation(identity, pending)) {
      this.finish(pending, 'REJECTED', 'Receiver rejected the call');
      this.notify(pending.call.callerId, { event: 'call:rejected', payload: { callId: id } });
      return;
    }
    const item = this.current(identity, id);
    if (item.call.state === 'RINGING' && item.ringingTargets) {
      const desk = identity.assignedReceiverId;
      const target = desk ? item.ringingTargets.get(desk) : undefined;
      if (identity.role !== 'RECEIVER' || !desk || target?.userId !== identity.userId || !identity.authorizedReceiverIds.includes(desk)) throw new AuthError(403, 'FORBIDDEN', 'Only an eligible receiver may decline this call.');
      item.ringingTargets.delete(desk);
      if (this.activeUsers.get(identity.userId) === id) this.activeUsers.delete(identity.userId);
      if (this.activeReceiverEndpoints.get(desk) === id) this.activeReceiverEndpoints.delete(desk);
      this.receivers.release(desk);
      item.absent.delete(identity.userId);
      this.notify(identity.userId, { event: 'call:ended', payload: { callId: id, reason: 'This desk declined the call.' } });
      if (!item.ringingTargets.size) {
        this.finish(item, 'REJECTED', 'Receiver rejected the call');
        this.notify(item.call.callerId, { event: 'call:rejected', payload: { callId: id } });
      } else if (item.call.locationId) {
        this.publishLocationQueue(item.call.locationId); this.dispatchLocations();
      }
      return;
    }
    if (identity.role !== 'RECEIVER' || identity.userId !== item.call.receiverId) throw new AuthError(403, 'FORBIDDEN', 'Only the receiver may reject.');
    if (!['RINGING', 'QUEUED'].includes(item.call.state)) throw new AuthError(409, 'INVALID_STATE', 'Call is not waiting or ringing.');
    this.finish(item, 'REJECTED', 'Receiver rejected the call');
    this.notify(item.call.callerId, { event: 'call:rejected', payload: { callId: id } });
  }
  cancel(identity: Identity, id: string) {
    const item = this.current(identity, id);
    if (identity.role !== 'CALLER' || identity.userId !== item.call.callerId) throw new AuthError(403, 'FORBIDDEN', 'Only the caller may cancel.');
    if (!['RINGING', 'QUEUED'].includes(item.call.state)) throw new AuthError(409, 'INVALID_STATE', 'Call is not waiting or ringing.');
    this.finish(item, 'CANCELLED', item.call.state === 'QUEUED' ? 'You left the waiting queue.' : 'Caller cancelled the call');
  }
  end(identity: Identity, id: string) {
    const item = this.current(identity, id);
    if (!accepted.has(item.call.state)) throw new AuthError(409, 'INVALID_STATE', 'Cancel or reject a ringing call.');
    this.finish(item, 'ENDED', 'Participant ended the call');
  }
  private finish(item: Record, state: CallState, reason: string) {
    if (terminal.has(item.call.state)) return;
    const wasQueued = item.call.state === 'QUEUED';
    const hadRingingTargets = Boolean(item.ringingTargets);
    const ringingTargets = item.ringingTargets ? [...item.ringingTargets] : [];
    item.call.state = state; item.endedAt = this.now(); item.reconnectHashes.clear(); item.absent.clear();
    this.activeUsers.delete(item.call.callerId);
    if (wasQueued && item.call.locationId) {
      const queue = this.locationQueues.get(item.call.locationId);
      if (queue) { const index = queue.indexOf(item.call.callId); if (index >= 0) queue.splice(index, 1); if (!queue.length) this.locationQueues.delete(item.call.locationId); }
    } else if (wasQueued && item.call.receiverEndpointId) {
      const remaining = (this.queues.get(item.call.receiverEndpointId) ?? []).filter(id => id !== item.call.callId);
      if (remaining.length) this.queues.set(item.call.receiverEndpointId, remaining); else this.queues.delete(item.call.receiverEndpointId);
    } else if (hadRingingTargets) {
      delete item.ringingTargets;
      for (const [desk, receiver] of ringingTargets) {
        if (this.activeUsers.get(receiver.userId) === item.call.callId) this.activeUsers.delete(receiver.userId);
        if (this.activeReceiverEndpoints.get(desk) === item.call.callId) this.activeReceiverEndpoints.delete(desk);
        this.receivers.release(desk);
      }
    } else {
      const call = this.assigned(item);
      if (this.activeUsers.get(call.receiverId) === call.callId) this.activeUsers.delete(call.receiverId);
      if (this.activeReceiverEndpoints.get(call.receiverEndpointId) === call.callId) { this.activeReceiverEndpoints.delete(call.receiverEndpointId); this.receivers.release(call.receiverEndpointId); }
    }
    item.callerIp = 'Unknown';
    this.audit('call.' + state.toLowerCase(), item.call);
    for (const userId of new Set([item.call.callerId, item.call.receiverId, ...ringingTargets.map(([, receiver]) => receiver.userId)])) this.notify(userId, { event: 'call:ended', payload: { callId: item.call.callId, reason } });
    if (item.call.locationId) { this.publishLocationQueue(item.call.locationId); this.dispatchLocations(); }
    else if (item.call.receiverEndpointId && item.call.receiverId) {
      if (wasQueued) this.publishQueue(item.call.receiverEndpointId, item.call.receiverId); else this.promote(item.call.receiverEndpointId);
    }
  }
  disconnect(userId: string) {
    for (const item of [...this.records.values()]) if (item.call.state === 'QUEUED' && item.call.receiverId === userId) this.finish(item, 'CANCELLED', 'The receiver is unavailable. Please try again later.');
    const id = this.activeUsers.get(userId); const item = id ? this.records.get(id) : undefined;
    if (!item) return;
    if (item.call.state === 'RINGING' && (item.call.receiverId === userId || [...(item.ringingTargets?.values() ?? [])].some(receiver => receiver.userId === userId))) {
      item.absent.set(userId, this.now() + this.graceMs);
      return;
    }
    if (item.call.state === 'RINGING' || item.call.state === 'QUEUED') return this.finish(item, 'CANCELLED', 'Participant disconnected while waiting or ringing');
    if (accepted.has(item.call.state)) {
      item.absent.set(userId, this.now() + this.graceMs);
      item.call.state = 'RECONNECTING'; this.receivers.setState(this.assigned(item).receiverEndpointId, 'RECONNECTING');
      this.audit('call.reconnecting', item.call);
      for (const participant of [item.call.callerId, item.call.receiverId]) this.notify(participant, { event: 'call:updated', payload: { ...item.call } });
    }
  }
  snapshot(identity: Identity) {
    this.tick();
    const id = this.activeUsers.get(identity.userId);
    if (!id) return null;
    const item = this.current(identity, id);
    return { ...item.call };
  }
  synchronize(identity: Identity, freshPeer: boolean) {
    const snapshot = this.snapshot(identity);
    if (!snapshot) return null;
    const item = this.current(identity, snapshot.callId);
    item.absent.delete(identity.userId);
    if (item.call.state === 'RINGING') {
      if (identity.role === 'RECEIVER') {
        if (item.ringingTargets) {
          const desk = identity.assignedReceiverId; const receiver = desk ? item.ringingTargets.get(desk) : undefined;
          if (desk && receiver?.userId === identity.userId) {
            this.absentDeleteAndRing(item, desk, identity);
          }
        } else {
          const call = this.assigned(item);
          this.receivers.setState(call.receiverEndpointId, 'RINGING');
          this.notify(identity.userId, { event: 'call:incoming', payload: { ...call, callerDisplayName: item.caller.displayName } });
        }
      }
    } else if (accepted.has(item.call.state)) {
      const call = this.assigned(item);
      if (freshPeer) { call.generation++; item.offerSenders.clear(); item.mediaReports.clear(); }
      if (!item.absent.size) {
        call.state = 'CONNECTING'; this.receivers.setState(call.receiverEndpointId, 'BUSY');
        for (const participant of [call.callerId, call.receiverId]) this.notify(participant, { event: 'call:updated', payload: { ...call } });
      }
      this.notify(identity.userId, { event: 'call:accepted', payload: { call: { ...call }, polite: identity.userId === call.receiverId, reconnectToken: this.issueReconnect(item, identity.userId) } });
    }
    return { ...item.call };
  }
  private absentDeleteAndRing(item: Record, desk: string, identity: Identity) {
    item.absent.delete(identity.userId);
    this.receivers.setState(desk, 'RINGING');
    const labels = this.directory?.labels(desk);
    this.notify(identity.userId, { event: 'call:incoming', payload: { ...item.call, receiverId: identity.userId, receiverEndpointId: desk, ...(labels?.deskName ? { deskName: labels.deskName } : {}), ...(labels?.locationName ? { locationName: labels.locationName } : {}), callerDisplayName: item.caller.displayName } });
  }
  reconnect(identity: Identity, id: string, token: string) {
    const item = this.current(identity, id); const call = this.assigned(item);
    if (!accepted.has(call.state)) throw new AuthError(409, 'INVALID_STATE', 'Call cannot be resumed.');
    const expected = item.reconnectHashes.get(identity.userId); const given = hash(token);
    if (!expected || !timingSafeEqual(expected, given)) throw new AuthError(403, 'INVALID_RECONNECT', 'Reconnect authorization failed.');
    item.absent.delete(identity.userId);
    const reconnectToken = this.issueReconnect(item, identity.userId);
    if (!item.absent.size) {
      call.state = 'CONNECTING'; item.mediaReports.clear(); this.receivers.setState(call.receiverEndpointId, 'BUSY');
      for (const participant of [call.callerId, call.receiverId]) this.notify(participant, { event: 'call:updated', payload: { ...call } });
    }
    this.notify(identity.userId, { event: 'call:accepted', payload: { call: { ...call }, polite: identity.userId === call.receiverId, reconnectToken } });
    return { ...call };
  }
  signal(identity: Identity, id: string, generation: number, type: 'offer' | 'answer' | 'ice-candidate', payload: unknown) {
    const item = this.current(identity, id);
    if (!accepted.has(item.call.state) || item.absent.size) throw new AuthError(409, 'NOT_ACCEPTED', 'Signaling requires both accepted participants online.');
    const call = this.assigned(item);
    if (generation !== call.generation) throw new AuthError(409, 'STALE_SIGNAL', 'Obsolete negotiation generation.');
    if (type === 'offer') {
      item.offerSenders.add(identity.userId); call.state = 'CONNECTING';
    } else if (type === 'answer') {
      const offerer = identity.userId === call.callerId ? call.receiverId : call.callerId;
      if (!item.offerSenders.has(offerer)) throw new AuthError(409, 'INVALID_STATE', 'No peer offer is pending.');
      item.offerSenders.delete(offerer);
    }
    const peer = identity.userId === call.callerId ? call.receiverId : call.callerId;
    // Typed event schemas are enforced at the socket boundary.
    this.notify(peer, { event: ('call:' + type) as 'call:offer', payload: payload as Parameters<ServerToClientEvents['call:offer']>[0] });
  }
  restart(identity: Identity, id: string) {
    const item = this.current(identity, id); const call = this.assigned(item);
    if (!accepted.has(call.state) || item.absent.size) throw new AuthError(409, 'INVALID_STATE', 'Call is not ready for negotiation restart.');
    call.generation++; item.offerSenders.clear(); item.mediaReports.clear(); call.state = 'CONNECTING';
    for (const participant of [call.callerId, call.receiverId]) this.notify(participant, { event: 'call:updated', payload: { ...call } });
    return { ...call };
  }
  connectionReport(identity: Identity, id: string, generation: number, state: 'connected' | 'failed') {
    const item = this.current(identity, id); const call = this.assigned(item);
    if (!accepted.has(call.state) || generation !== call.generation) throw new AuthError(409, 'INVALID_STATE', 'Obsolete media report.');
    if (state === 'failed') return this.finish(item, 'FAILED', 'Media negotiation failed');
    item.mediaReports.add(identity.userId);
    if (item.mediaReports.size === 2 && !item.absent.size) {
      call.state = 'CONNECTED'; this.receivers.setState(call.receiverEndpointId, 'IN_CALL');
      this.audit('call.connected_reported_by_both_peers', call);
      for (const userId of [call.callerId, call.receiverId]) this.notify(userId, { event: 'call:updated', payload: { ...call } });
    }
  }
  tick() {
    for (const [id, item] of this.records) {
      if (item.call.state === 'QUEUED' && ((item.call.queueExpiresAt ?? 0) <= this.now() || item.caller.expiresAt <= this.now())) this.finish(item, 'TIMED_OUT', 'Waiting queue expired. Please try again later.');
      else if (item.call.state === 'RINGING' && item.ringDeadline <= this.now()) {
        this.finish(item, 'TIMED_OUT', 'No answer');
        this.notify(item.call.callerId, { event: 'call:timeout', payload: { callId: id } });
      } else if (item.absent.size && [...item.absent.values()].some((deadline) => deadline <= this.now())) {
        if (item.call.state === 'RINGING' && item.ringingTargets) {
          let removed = false;
          for (const [desk, receiver] of [...item.ringingTargets]) if ((item.absent.get(receiver.userId) ?? Infinity) <= this.now()) {
            item.ringingTargets.delete(desk); item.absent.delete(receiver.userId); removed = true;
            if (this.activeUsers.get(receiver.userId) === id) this.activeUsers.delete(receiver.userId);
            if (this.activeReceiverEndpoints.get(desk) === id) this.activeReceiverEndpoints.delete(desk);
            this.receivers.release(desk);
            this.notify(receiver.userId, { event: 'call:ended', payload: { callId: id, reason: 'Receiver connection timed out.' } });
          }
          if (!item.ringingTargets.size) {
            this.finish(item, 'FAILED', 'No receiver connection remained available.');
            this.notify(item.call.callerId, { event: 'call:timeout', payload: { callId: id } });
          } else if (removed && item.call.locationId) {
            this.publishLocationQueue(item.call.locationId); this.dispatchLocations();
          }
        } else this.finish(item, 'FAILED', 'Signaling reconnection timed out');
      }
      if (item.endedAt !== undefined && item.endedAt + 300000 <= this.now()) this.records.delete(id);
    }
    this.dispatchLocations(); this.publishReceiverQueues();
  }
}
