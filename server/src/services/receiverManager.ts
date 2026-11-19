import type { Identity, ReceiverStatus, ReceiverState } from '@calling-app/contracts';
import { AuthError } from './authError.js';
import type { SharedReceiverPresence } from './adminApiCoordinator.js';
import { z } from 'zod';
interface Receiver { identity: Identity; socketId: string | undefined; state: ReceiverState; lastHeartbeat: number; locationId?: string; locationName?: string }
export class ReceiverManager {
  private readonly receivers = new Map<string, Receiver>();
  private readonly sharedSocketIds = new Set<string>();
  constructor(private readonly publish: (status: ReceiverStatus) => void, private readonly now: () => number = Date.now) {}
  register(identity: Identity, socketId: string): ReceiverStatus {
    const id = identity.assignedReceiverId;
    if (identity.role !== 'RECEIVER' || !id || !identity.authorizedReceiverIds.includes(id)) throw new AuthError(403, 'FORBIDDEN', 'An assigned receiver identity is required.');
    const existing = this.receivers.get(id);
    if (!existing && this.receivers.size >= 1000) throw new AuthError(503, 'RECEIVER_CAPACITY', 'Receiver service is at capacity.');
    if (existing && existing.identity.userId !== identity.userId && existing.state !== 'OFFLINE') throw new AuthError(409, 'RECEIVER_OCCUPIED', 'Receiver is already registered.');
    if (existing?.socketId && existing.socketId !== socketId) throw new AuthError(409, 'RECEIVER_OCCUPIED', 'Receiver has an active connection.');
    const state = existing && existing.identity.userId === identity.userId && existing.state !== 'OFFLINE' ? existing.state : 'ONLINE';
    this.receivers.set(id, { ...existing, identity, socketId, state, lastHeartbeat: this.now() });
    const status = { receiverEndpointId: id, state }; this.publish(status); return status;
  }
  heartbeat(identity: Identity, socketId: string) {
    const receiver = identity.assignedReceiverId ? this.receivers.get(identity.assignedReceiverId) : undefined;
    if (!receiver || receiver.identity.userId !== identity.userId || receiver.socketId !== socketId || identity.role !== 'RECEIVER') throw new AuthError(403, 'FORBIDDEN', 'Register the assigned receiver first.');
    receiver.lastHeartbeat = this.now();
    return { receiverEndpointId: identity.assignedReceiverId as string, state: receiver.state };
  }
  joinLocation(identity: Identity, locationId: string, locationName: string) {
    const id = identity.assignedReceiverId;
    const receiver = id ? this.receivers.get(id) : undefined;
    if (identity.role !== 'RECEIVER' || !id || !receiver || receiver.identity.userId !== identity.userId || !receiver.socketId || receiver.lastHeartbeat + 60000 <= this.now()) throw new AuthError(409, 'RECEIVER_OFFLINE', 'Reconnect to the Calling App before scanning a bag tag.');
    if (receiver.state !== 'ONLINE') throw new AuthError(409, 'CALL_ACTIVE', 'End the current call before joining another location.');
    receiver.locationId = locationId;
    receiver.locationName = locationName || locationId;
    this.publish({ receiverEndpointId: id, state: receiver.state });
    return { receiverEndpointId: id, locationId, locationName: receiver.locationName, state: receiver.state };
  }
  syncSharedPresence(presence: readonly SharedReceiverPresence[], localInstanceId: string) {
    const seen = new Set<string>();
    for (const item of presence) {
      if (item.instanceId === localInstanceId) continue;
      const identity = z.object({
        userId: z.string().min(1), displayName: z.string().min(1), role: z.literal('RECEIVER'),
        authorizedReceiverIds: z.array(z.string()), assignedReceiverId: z.string(), expiresAt: z.number(),
      }).safeParse(item.identity);
      const state = z.enum(['OFFLINE', 'ONLINE', 'RINGING', 'BUSY', 'IN_CALL', 'RECONNECTING']).safeParse(item.state);
      if (!identity.success || !state.success || identity.data.assignedReceiverId !== item.receiverEndpointId
        || !identity.data.authorizedReceiverIds.includes(item.receiverEndpointId)) continue;
      const remoteSocket = `shared:${item.instanceId}:${item.socketId}`;
      seen.add(item.receiverEndpointId);
      this.sharedSocketIds.add(item.receiverEndpointId);
      this.receivers.set(item.receiverEndpointId, {
        identity: identity.data,
        socketId: remoteSocket,
        state: state.data,
        lastHeartbeat: Date.now(),
        ...(item.locationId ? { locationId: item.locationId } : {}),
        ...(item.locationName ? { locationName: item.locationName } : {}),
      });
    }
    for (const id of this.sharedSocketIds) {
      if (seen.has(id)) continue;
      const receiver = this.receivers.get(id);
      if (receiver) { receiver.socketId = undefined; receiver.state = 'OFFLINE'; }
      this.sharedSocketIds.delete(id);
    }
  }
  endpointIdsAt(locationId: string) { return [...this.receivers].filter(([, receiver]) => receiver.locationId === locationId).map(([id]) => id); }
  allLocationIds() { return [...new Set([...this.receivers.values()].map(receiver => receiver.locationId).filter((id): id is string => Boolean(id)))]; }
  locationForEndpoint(id: string) { return this.receivers.get(id)?.locationId; }
  locationName(locationId: string) { return [...this.receivers.values()].find(receiver => receiver.locationId === locationId)?.locationName ?? locationId; }
  state(id: string) { return this.receivers.get(id)?.state ?? 'OFFLINE'; }
  available(identity: Identity): ReceiverStatus[] {
    if (identity.role !== 'CALLER') throw new AuthError(403, 'FORBIDDEN', 'Caller role required.');
    return identity.authorizedReceiverIds.map((id) => ({ receiverEndpointId: id, state: this.receivers.get(id)?.state ?? 'OFFLINE' }));
  }
  onlineIdentity(id: string): Identity | undefined {
    const receiver = this.receivers.get(id);
    return receiver?.socketId && receiver.lastHeartbeat + 60000 > this.now() && receiver.identity.expiresAt > this.now() ? receiver.identity : undefined;
  }
  receiverFor(identity: Identity, receiverEndpointId: string): Identity {
    if (identity.role !== 'CALLER' || !identity.authorizedReceiverIds.includes(receiverEndpointId)) throw new AuthError(403, 'FORBIDDEN', 'Receiver access is not permitted.');
    const receiver = this.receivers.get(receiverEndpointId);
    if (!receiver || !this.onlineIdentity(receiverEndpointId)) throw new AuthError(409, 'RECEIVER_OFFLINE', 'Receiver is offline.');
    return receiver.identity;
  }
  reserve(identity: Identity, receiverEndpointId: string): Identity {
    const receiverIdentity = this.receiverFor(identity, receiverEndpointId);
    const receiver = this.receivers.get(receiverEndpointId)!;
    if (receiver.state !== 'ONLINE') throw new AuthError(409, 'RECEIVER_BUSY', 'Receiver is busy.');
    this.setState(receiverEndpointId, 'RINGING');
    if (!receiver.socketId) throw new AuthError(409, 'RECEIVER_OFFLINE', 'Receiver is offline.');
    return receiverIdentity;
  }
  reserveForLocationDesk(identity: Identity, receiverEndpointId: string): Identity {
    if (identity.role !== 'CALLER') throw new AuthError(403, 'FORBIDDEN', 'Caller role required.');
    const receiver = this.receivers.get(receiverEndpointId);
    if (!receiver || !this.onlineIdentity(receiverEndpointId)) throw new AuthError(409, 'RECEIVER_OFFLINE', 'Receiver is offline.');
    if (receiver.state !== 'ONLINE') throw new AuthError(409, 'RECEIVER_BUSY', 'Receiver is busy.');
    this.setState(receiverEndpointId, 'RINGING');
    return receiver.identity;
  }
  reserveAtLocation(identity: Identity, receiverEndpointId: string, locationId: string): Identity {
    if (identity.role !== 'CALLER') throw new AuthError(403, 'FORBIDDEN', 'Caller role required.');
    const receiver = this.receivers.get(receiverEndpointId);
    if (!receiver || receiver.locationId !== locationId || !this.onlineIdentity(receiverEndpointId)) throw new AuthError(409, 'RECEIVER_OFFLINE', 'Receiver is no longer available at the mapped location.');
    if (receiver.state !== 'ONLINE') throw new AuthError(409, 'RECEIVER_BUSY', 'Receiver is busy.');
    this.setState(receiverEndpointId, 'RINGING');
    return receiver.identity;
  }
  setState(id: string, state: ReceiverState) {
    const receiver = this.receivers.get(id);
    if (!receiver) return;
    receiver.state = state; this.publish({ receiverEndpointId: id, state });
  }
  release(id: string) {
    const receiver = this.receivers.get(id);
    if (receiver) this.setState(id, receiver.socketId ? 'ONLINE' : 'OFFLINE');
  }
  disconnect(socketId: string) {
    for (const [id, receiver] of this.receivers) if (receiver.socketId === socketId) {
      receiver.socketId = undefined; this.setState(id, 'OFFLINE');
    }
  }
  staleSockets(): string[] {
    return [...this.receivers.values()].filter((receiver) => receiver.socketId && receiver.lastHeartbeat + 60000 <= this.now()).map((receiver) => receiver.socketId as string);
  }
}
