import { proxyAddress } from '../middleware/proxyAddress.js';
import { isIP } from 'node:net';
import { Server, type Socket } from 'socket.io';
import { createHash, createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  requestSchema, receiverRegisterSchema, callRequestSchema, initiateSchema, descriptionSchema, candidateSchema, reconnectSchema,
  type Identity, type ClientToServerEvents, type ServerToClientEvents, type Ack,
} from '@calling-app/contracts';
import type { AuthRoutesOptions } from '../routes/auth.js';
import { authenticateSocket } from './socketAuth.js';
import { cookieValue } from '../middleware/authCookies.js';
import { AuthRateLimiter } from '../middleware/authRateLimiter.js';
import { ReceiverManager } from '../services/receiverManager.js';
import { CallManager, type Notification } from '../services/callManager.js';
import { AuthError } from '../services/authError.js';
import type { Logger } from 'pino';

type SignalSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
interface Connection { socket: SignalSocket; identity: Identity; token: string }
interface Cached { fingerprint: string; result: Ack<unknown>; expiresAt: number }
export function createSignaling(auth: AuthRoutesOptions, logger: Logger, ringMs = 60000, graceMs = 30000) {
  const connections = new Map<string, Connection>();
  const receiverTabs = new Map<string, Map<string, Connection>>();
  const cache = new Map<string, Cached>();
  const limits = new AuthRateLimiter();
  const remoteOwners = new Map<string, string>();
  const io = new Server<ClientToServerEvents, ServerToClientEvents>({
    transports: ['websocket'], maxHttpBufferSize: 70000,
    cors: { origin: [...auth.allowedOrigins], credentials: true },
    allowRequest: (req, callback) => callback(null, Boolean(req.headers.origin && auth.allowedOrigins.includes(req.headers.origin))),
  });
  const emitLocal = (userId: string, notification: Notification) => {
    const connection = connections.get(userId) ?? receiverTabs.get(userId)?.values().next().value;
    if (!connection || !auth.service) return;
    try { auth.service.authenticate(connection.token, false); }
    catch { connection.socket.disconnect(true); return; }
    connection.socket.emit(notification.event, notification.payload as never);
    if (notification.event === 'call:accepted') for (const tab of receiverTabs.get(userId)?.values() ?? []) {
      if (tab.socket.id === connection.socket.id) continue;
      try { auth.service.authenticate(tab.token, false); tab.socket.emit('call:updated', notification.payload.call); }
      catch { tab.socket.disconnect(true); }
    }
    if (connection.identity.role === 'RECEIVER' && !['call:accepted', 'call:offer', 'call:answer', 'call:ice-candidate'].includes(notification.event)) {
      for (const tab of receiverTabs.get(userId)?.values() ?? []) {
        if (tab.socket.id === connection.socket.id) continue;
        try { auth.service.authenticate(tab.token, false); tab.socket.emit(notification.event, notification.payload as never); }
        catch { tab.socket.disconnect(true); }
      }
    }
  };
  const notify = (userId: string, notification: Notification) => {
    if (connections.has(userId) || receiverTabs.has(userId)) {
      emitLocal(userId, notification);
      return;
    }
    const targetInstance = remoteOwners.get(userId);
    if (targetInstance && auth.coordinator) {
      void auth.coordinator.publish(targetInstance, 'socket-event', { userId, notification }).catch(() => {
        logger.error({ event: 'cluster.notification_failed', targetInstance }, 'Cross-instance notification could not be published');
      });
    }
  };
  const receivers = new ReceiverManager((status) => {
    for (const { identity } of connections.values()) {
      if ((identity.role === 'CALLER' && identity.authorizedReceiverIds.includes(status.receiverEndpointId)) || (identity.role === 'RECEIVER' && identity.assignedReceiverId === status.receiverEndpointId)) {
        notify(identity.userId, { event: 'receiver:status', payload: status });
      }
    }
    if (auth.coordinator) {
      void auth.coordinator.setReceiverState(status.receiverEndpointId, status.state).catch(() => {
        logger.error({ event: 'cluster.presence_update_failed' }, 'Receiver presence update failed');
      });
    }
  });
  const calls = new CallManager(receivers, notify, (event, call) => {
    logger.info({ event, callId: call.callId, callerId: call.callerId, receiverId: call.receiverId, state: call.state }, 'Call audit');
  }, ringMs, graceMs, Date.now, auth.staff && auth.airline ? undefined : auth.routingDirectory ?? auth.adminDirectory);
  const pendingRpc = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>();
  const signClusterPayload = (payload: unknown) => createHmac('sha256', auth.clusterSecret ?? '').update(JSON.stringify(payload)).digest();
  const identitySchema = z.object({
    userId: z.string().min(1), displayName: z.string().min(1),
    role: z.enum(['CALLER', 'RECEIVER', 'ADMIN']), authorizedReceiverIds: z.array(z.string()),
    assignedReceiverId: z.string().optional(), expiresAt: z.number(),
  }).transform(({ assignedReceiverId, ...identity }) => ({
    ...identity,
    ...(assignedReceiverId ? { assignedReceiverId } : {}),
  }));
  async function handleRemoteCall(operation: string, rawActor: unknown, rawData: unknown) {
    const actor = identitySchema.parse(rawActor);
    if (actor.expiresAt <= Date.now()) throw new AuthError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    switch (operation) {
      case 'call:get': {
        const data = z.object({ callId: z.uuid() }).parse(rawData);
        return calls.get(actor, data.callId);
      }
      case 'call:authorize-media': {
        const data = z.object({ callId: z.uuid() }).parse(rawData);
        return calls.authorizeMedia(actor, data.callId);
      }
      case 'call:sync': {
        const data = requestSchema.extend({ freshPeer: z.boolean() }).parse(rawData);
        return calls.synchronize(actor, data.freshPeer);
      }
      case 'call:queue': requestSchema.parse(rawData); return calls.queue(actor);
      case 'call:accept': {
        const data = callRequestSchema.parse(rawData); const result = calls.accept(actor, data.callId);
        await persistCall(actor, data.callId); return result;
      }
      case 'call:reject': {
        const data = callRequestSchema.parse(rawData); calls.reject(actor, data.callId);
        await persistCall(actor, data.callId); return undefined;
      }
      case 'call:cancel': {
        const data = callRequestSchema.parse(rawData); calls.cancel(actor, data.callId);
        await persistCall(actor, data.callId); return undefined;
      }
      case 'call:end': {
        const data = callRequestSchema.parse(rawData); calls.end(actor, data.callId);
        await persistCall(actor, data.callId); return undefined;
      }
      case 'call:reconnect': {
        const data = reconnectSchema.parse(rawData); const result = calls.reconnect(actor, data.callId, data.reconnectToken);
        await persistCall(actor, data.callId); return result;
      }
      case 'call:restart': {
        const data = callRequestSchema.parse(rawData); const result = calls.restart(actor, data.callId);
        await persistCall(actor, data.callId); return result;
      }
      case 'call:connection-state': {
        const data = callRequestSchema.extend({ generation: z.number().int().nonnegative(), state: z.enum(['connected', 'failed']) }).parse(rawData);
        calls.connectionReport(actor, data.callId, data.generation, data.state);
        await persistCall(actor, data.callId); return undefined;
      }
      case 'call:offer':
      case 'call:answer': {
        const data = descriptionSchema.parse(rawData);
        calls.signal(actor, data.callId, data.generation, operation === 'call:offer' ? 'offer' : 'answer', {
          callId: data.callId, generation: data.generation, sdp: data.sdp,
        });
        await persistCall(actor, data.callId); return undefined;
      }
      case 'call:ice-candidate': {
        const data = candidateSchema.parse(rawData);
        calls.signal(actor, data.callId, data.generation, 'ice-candidate', {
          callId: data.callId, generation: data.generation, candidate: data.candidate,
        });
        await persistCall(actor, data.callId); return undefined;
      }
      default: throw new AuthError(400, 'INVALID_EVENT', 'Unsupported shared signaling operation.');
    }
  }
  async function requestCallOwner(ownerInstance: string, actor: Identity, operation: string, data: unknown): Promise<unknown> {
    if (!auth.coordinator || !auth.clusterSecret) throw new AuthError(503, 'CALL_COORDINATION_UNAVAILABLE', 'Shared call coordination is unavailable.');
    const correlationId = randomUUID();
    const payload = { actor, operation, data };
    const signature = signClusterPayload(payload).toString('hex');
    const result = new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingRpc.delete(correlationId);
        reject(new AuthError(503, 'CALL_COORDINATION_TIMEOUT', 'The receiver server did not respond. Try again.'));
      }, 5000);
      pendingRpc.set(correlationId, { resolve, reject, timer });
    });
    try {
      await auth.coordinator.publish(ownerInstance, 'call-rpc', { ...payload, signature }, correlationId, 10000);
      return await result;
    } catch (error) {
      const pending = pendingRpc.get(correlationId);
      if (pending) { clearTimeout(pending.timer); pendingRpc.delete(correlationId); }
      throw error;
    }
  }
  async function persistCall(actor: Identity, callId: string) {
    if (!auth.coordinator) return;
    try { await auth.coordinator.saveCall(calls.get(actor, callId)); }
    catch (error) {
      if (error instanceof AuthError && error.code === 'CALL_ENDED') return;
      logger.error({ event: 'cluster.call_persist_failed', callId }, 'Shared call state could not be updated');
      throw new AuthError(503, 'CALL_COORDINATION_UNAVAILABLE', 'Shared call state is unavailable. Try again.');
    }
  }
  async function routeCallOperation(
    actor: Identity, operation: string, callId: string, data: unknown, local: () => unknown,
  ) {
    if (auth.coordinator) {
      const owner = await auth.coordinator.callOwner(callId);
      if (owner && owner.ownerInstance !== auth.coordinator.instanceId) {
        return requestCallOwner(owner.ownerInstance, actor, operation, data);
      }
    }
    const result = local();
    await persistCall(actor, callId);
    return result;
  }
  async function routeUserOperation(actor: Identity, operation: string, data: unknown, local: () => unknown) {
    if (auth.coordinator) {
      const owner = await auth.coordinator.callOwnerForUser(actor.userId);
      if (owner && owner !== auth.coordinator.instanceId) return requestCallOwner(owner, actor, operation, data);
    }
    return local();
  }
  io.use((socket, next) => {
    try {
      limits.consume('socket-connect:' + proxyAddress(socket.handshake.address, socket.handshake.headers, auth.trustedProxyIps), 30, 60000);
      if (!auth.service) throw new Error('AUTH_UNAVAILABLE');
      const identity = authenticateSocket(socket.handshake.headers, auth.service, auth.allowedOrigins);
      if (identity.role !== 'RECEIVER' && connections.has(identity.userId)) throw new Error('ALREADY_CONNECTED');
      if ((receiverTabs.get(identity.userId)?.size ?? 0) >= 5) throw new Error('TAB_LIMIT');
      next();
    } catch { next(new Error('Signaling authentication failed or account already connected')); }
  });
  io.on('connection', (socket) => {
    if (!auth.service) return socket.disconnect(true);
    let identity: Identity;
    const token = cookieValue(socket.handshake.headers.cookie, 'calling_app_session');
    try { identity = auth.service.authenticate(token); } catch { return socket.disconnect(true); }
    // Two handshakes can pass middleware before either connection is admitted.
    if (identity.role !== 'RECEIVER' && connections.has(identity.userId)) return socket.disconnect(true);
    const connection = { socket, identity, token };
    if (identity.role === 'RECEIVER') {
      const tabs = receiverTabs.get(identity.userId) ?? new Map<string, Connection>();
      if (tabs.size >= 5) return socket.disconnect(true);
      tabs.set(socket.id, connection); receiverTabs.set(identity.userId, tabs);
    }
    if (!connections.has(identity.userId)) connections.set(identity.userId, connection);
    const ownsConnection = () => connections.get(identity.userId)?.socket.id === socket.id;
    const claim = () => {
      const previous = connections.get(identity.userId);
      if (previous && previous.socket.id !== socket.id) {
        previous.socket.emit('call:ownership-lost');
        receivers.disconnect(previous.socket.id); calls.disconnect(identity.userId);
      }
      connections.set(identity.userId, connection);
      receivers.register(identity, socket.id);
      socket.emit('call:ownership-gained');
    };
    const validateStaffSession = async (actor: Identity) => {
      if (!auth.staff || actor.role !== 'RECEIVER') return;
      try { await auth.staff.assertSessionActive(token, actor); }
      catch (error) {
        if (error instanceof AuthError && error.code === 'UNAUTHENTICATED') auth.service?.logout(token);
        throw error;
      }
    };
    function operation<T extends { requestId: string }>(event: string, schema: z.ZodType<T>, handler: (actor: Identity, payload: T) => unknown) {
      // Every installed event below has the shared payload+ack signature.
      const receive = async (raw: unknown, acknowledge: unknown) => {
        if (typeof acknowledge !== 'function') return;
        const ack = acknowledge as (result: Ack<unknown>) => void;
        let requestId = '';
        try {
          if (!auth.service) throw new AuthError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
          const actor = auth.service.authenticate(token);
          if (!ownsConnection() && !['session:heartbeat', 'receiver:register', 'receiver:heartbeat', 'call:queue', 'call:sync', 'call:accept', 'call:reject'].includes(event)) throw new AuthError(409, 'OTHER_TAB', 'Another tab owns this call.');
          limits.consume('socket-event:' + actor.userId, 120, 60000);
          const parsed = schema.safeParse(raw);
          if (!parsed.success) throw new AuthError(400, 'INVALID_EVENT', 'Invalid signaling request.');
          requestId = parsed.data.requestId;
          const key = socket.id + ':' + event + ':' + requestId;
          const fingerprint = createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex');
          const cached = cache.get(key);
          if (cached && cached.expiresAt > Date.now()) {
            if (cached.fingerprint !== fingerprint) throw new AuthError(409, 'REQUEST_ID_REUSED', 'Request ID was reused for different input.');
            ack(cached.result); return;
          }
          if (cache.size >= 5000) throw new AuthError(429, 'RATE_LIMITED', 'Too many signaling requests.');
          const result: Ack<unknown> = { ok: true, data: await handler(actor, parsed.data) };
          cache.set(key, { fingerprint, result, expiresAt: Date.now() + 60000 }); ack(result);
        } catch (error) {
          const known = error instanceof AuthError;
          const failure: Ack<unknown> = { ok: false, error: { code: known ? error.code : 'SIGNALING_ERROR', message: known ? error.message : 'Signaling request failed.', requestId } };
          ack(failure);
          if (known && error.code === 'UNAUTHENTICATED') socket.disconnect(true);
        }
      };
      // Runtime validator and shared named contracts constrain this adapter.
      socket.on(event as 'call:initiate', receive);
    }
    const observedStatus = (actor: Identity) => ({ receiverEndpointId: actor.assignedReceiverId ?? '', state: 'OFFLINE' as const });
    operation('session:heartbeat', requestSchema, actor => ({ expiresAt: actor.expiresAt }));
    operation('receiver:register', receiverRegisterSchema, async (actor, data) => {
      if (!ownsConnection()) return observedStatus(actor);
      await validateStaffSession(actor);
      let staffLocation: { locationId: string; locationName: string } | undefined;
      if (auth.staff && actor.role === 'RECEIVER') {
        const adminUserId = auth.staff.adminUserIdForSession(token);
        if (!adminUserId) throw new AuthError(401, 'UNAUTHENTICATED', 'Inline Panel receiver session is unavailable. Sign in again.');
        try {
          staffLocation = data.callId && data.clientAddress
            ? await auth.staff.resolveCallLocationForCandidate(token, data.callId, data.clientAddress)
            : await auth.staff.resolveCallLocationForSession(token);
        } catch (failure) {
          if (failure instanceof AuthError) throw failure;
          logger.error({ event: 'receiver.location_lookup_failed' }, 'Admin receiver call-location validation failed');
          throw new AuthError(503, 'CALL_COORDINATION_UNAVAILABLE', 'Admin could not validate the receiver call and workstation mapping. Try registering again later.');
        }
        if (!staffLocation && !(data.callId && data.clientAddress)) {
          if (!auth.coordinator) {
            throw new AuthError(503, 'CALL_COORDINATION_UNAVAILABLE', 'You are signed in, but Admin workstation location lookup is not configured. Contact your administrator.');
          }
          const clientAddress = proxyAddress(socket.handshake.address, socket.handshake.headers, auth.trustedProxyIps);
          if (isIP(clientAddress) === 0) {
            throw new AuthError(503, 'CLIENT_ADDRESS_UNAVAILABLE', 'You are signed in, but the receiver workstation address could not be verified.');
          }
          try {
            staffLocation = await auth.coordinator.resolveReceiverLocation(adminUserId, clientAddress) ?? undefined;
          } catch {
            logger.error({ event: 'receiver.location_lookup_failed' }, 'Admin workstation location lookup failed');
            throw new AuthError(503, 'CALL_COORDINATION_UNAVAILABLE', 'You are signed in, but Admin workstation location lookup is unavailable. Try registering again later.');
          }
          if (!staffLocation) {
            throw new AuthError(409, 'RECEIVER_LOCATION_UNAVAILABLE', `You are signed in, but Admin could not map this workstation IP to a receiver location. Observed workstation IP: ${clientAddress}. Check the matching allsys.systip entry and its location reference.`);
          }
        }
      }
      if (auth.coordinator && actor.assignedReceiverId) {
        const registered = await auth.coordinator.registerPresence({
          receiverEndpointId: actor.assignedReceiverId, userId: actor.userId, socketId: socket.id,
          state: 'ONLINE', identity: actor,
        });
        if (!registered) throw new AuthError(409, 'RECEIVER_OCCUPIED', 'Receiver is already connected on another Calling App server.');
      }
      let status = receivers.register(actor, socket.id);
      if (staffLocation) {
        const joined = receivers.joinLocation(actor, staffLocation.locationId, staffLocation.locationName);
        if (auth.coordinator && actor.assignedReceiverId
          && !await auth.coordinator.setLocalReceiverLocation(actor.assignedReceiverId, joined.locationId, joined.locationName)) {
          throw new AuthError(409, 'RECEIVER_OFFLINE', 'Receiver registration expired before its Admin location could be shared.');
        }
        status = { ...status, locationId: joined.locationId, locationName: joined.locationName };
      }
      calls.receiverAvailable();
      return status;
    });
    operation('call:sync', requestSchema.extend({ freshPeer: z.boolean() }), async (actor, data) => {
      if (!connections.has(actor.userId) && actor.role === 'RECEIVER') claim();
      if (!ownsConnection()) {
        socket.emit('call:ownership-lost');
        return routeUserOperation(actor, 'call:sync', data, () => calls.snapshot(actor));
      }
      return routeUserOperation(actor, 'call:sync', data, () => calls.synchronize(actor, data.freshPeer));
    });
    operation('receiver:heartbeat', requestSchema, async (actor) => {
      if (!ownsConnection()) return observedStatus(actor);
      await validateStaffSession(actor);
      const status = receivers.heartbeat(actor, socket.id);
      if (auth.coordinator && actor.assignedReceiverId
        && !await auth.coordinator.heartbeatPresence(actor.assignedReceiverId, socket.id)) {
        throw new AuthError(409, 'RECEIVER_OFFLINE', 'Receiver presence expired. Register the receiver again.');
      }
      return status;
    });
    operation('call:queue', requestSchema, (actor, data) => routeUserOperation(actor, 'call:queue', data, () => calls.queue(actor)));
    operation('call:initiate', initiateSchema, async (actor, data) => {
      let locationId = data.locationId;
      let locationName: string | undefined;
      const verifiedAirlineApi = auth.staff && auth.airline ? auth.airline.api : undefined;
      if (verifiedAirlineApi) {
        if (actor.role !== 'CALLER' || !data.bagTag) throw new AuthError(403, 'FORBIDDEN', 'Scan the bag tag from the Airline Panel before starting a call.');
        const mapped = verifiedAirlineApi.locationForScannedBag(token, data.bagTag);
        locationId = mapped.locationId; locationName = mapped.locationName;
      }
      if (!locationId) throw new AuthError(400, 'INVALID_EVENT', 'A bag tag with a mapped VR location is required.');
      if (auth.coordinator) receivers.syncSharedPresence(await auth.coordinator.listPresence(), auth.coordinator.instanceId);
      const call = verifiedAirlineApi
        ? calls.initiateVerifiedBagLocation(actor, locationId, data.callReference ?? data.bagTag, proxyAddress(socket.handshake.address, socket.handshake.headers, auth.trustedProxyIps), locationName)
        : calls.initiateLocation(actor, locationId, data.callReference ?? data.bagTag, proxyAddress(socket.handshake.address, socket.handshake.headers, auth.trustedProxyIps), locationName);
      return auth.coordinator ? auth.coordinator.saveCall(call).then(() => call) : call;
    });
    operation('call:accept', callRequestSchema, async (actor, data) => {
      if (!ownsConnection()) {
        if (actor.role !== 'RECEIVER') throw new AuthError(409, 'INVALID_STATE', 'Call is no longer ringing.');
        const owner = await auth.coordinator?.callOwner(data.callId);
        const remoteOwner = owner && owner.ownerInstance !== auth.coordinator?.instanceId;
        if (!remoteOwner) {
          const snapshot = calls.snapshot(actor);
          if (snapshot?.callId !== data.callId || snapshot.state !== 'RINGING') throw new AuthError(409, 'INVALID_STATE', 'Call is no longer ringing.');
          claim();
          calls.synchronize(actor, false);
        } else claim();
      }
      return routeCallOperation(actor, 'call:accept', data.callId, data, () => calls.accept(actor, data.callId));
    });
    operation('call:reject', callRequestSchema, (actor, data) => routeCallOperation(actor, 'call:reject', data.callId, data, () => calls.reject(actor, data.callId)));
    operation('call:cancel', callRequestSchema, (actor, data) => routeCallOperation(actor, 'call:cancel', data.callId, data, () => calls.cancel(actor, data.callId)));
    operation('call:end', callRequestSchema, (actor, data) => routeCallOperation(actor, 'call:end', data.callId, data, () => calls.end(actor, data.callId)));
    operation('call:reconnect', reconnectSchema, (actor, data) => routeCallOperation(actor, 'call:reconnect', data.callId, data, () => calls.reconnect(actor, data.callId, data.reconnectToken)));
    operation('call:connection-state', callRequestSchema.extend({ generation: z.number().int().nonnegative(), state: z.enum(['connected', 'failed']) }),
      (actor, data) => routeCallOperation(actor, 'call:connection-state', data.callId, data, () => calls.connectionReport(actor, data.callId, data.generation, data.state)));
    operation('call:restart', callRequestSchema, (actor, data) => routeCallOperation(actor, 'call:restart', data.callId, data, () => calls.restart(actor, data.callId)));
    operation('call:offer', descriptionSchema, (actor, data) => routeCallOperation(actor, 'call:offer', data.callId, data, () => calls.signal(actor, data.callId, data.generation, 'offer', { callId: data.callId, generation: data.generation, sdp: data.sdp })));
    operation('call:answer', descriptionSchema, (actor, data) => routeCallOperation(actor, 'call:answer', data.callId, data, () => calls.signal(actor, data.callId, data.generation, 'answer', { callId: data.callId, generation: data.generation, sdp: data.sdp })));
    operation('call:ice-candidate', candidateSchema, (actor, data) => routeCallOperation(actor, 'call:ice-candidate', data.callId, data, () => calls.signal(actor, data.callId, data.generation, 'ice-candidate', { callId: data.callId, generation: data.generation, candidate: data.candidate })));
    socket.on('disconnect', () => {
      const tabs = receiverTabs.get(identity.userId); tabs?.delete(socket.id); if (!tabs?.size) receiverTabs.delete(identity.userId);
      if (connections.get(identity.userId)?.socket.id !== socket.id) return;
      connections.delete(identity.userId); receivers.disconnect(socket.id); calls.disconnect(identity.userId);
    });
  });
  const locationViews = new Map<string, string>();
  let tickRunning = false;
  let lastInstanceTouch = 0;
  let lastCoordinationPrune = 0;
  const tick = async () => {
    if (tickRunning) return;
    tickRunning = true;
    try {
    for (const [key, value] of cache) if (value.expiresAt <= Date.now()) cache.delete(key);
    for (const { socket, token } of [...connections.values()]) {
      try { auth.service?.authenticate(token, false); } catch { socket.disconnect(true); }
    }
    for (const tabs of receiverTabs.values()) for (const { socket, token } of tabs.values()) {
      try { auth.service?.authenticate(token, false); } catch { socket.disconnect(true); }
    }
    for (const id of receivers.staleSockets()) io.sockets.sockets.get(id)?.disconnect(true);
    calls.tick();
    for (const { identity } of connections.values()) {
      if (identity.role !== 'CALLER') continue;
      try {
        const locations = calls.locations(identity); const fingerprint = JSON.stringify(locations);
        if (locationViews.get(identity.userId) !== fingerprint) { locationViews.set(identity.userId, fingerprint); notify(identity.userId, { event: 'location:status', payload: locations }); }
      } catch { /* Unconfigured routing remains unavailable. */ }
    }
    for (const id of locationViews.keys()) if (!connections.has(id)) locationViews.delete(id);
    if (auth.coordinator) {
      const now = Date.now();
      if (now - lastInstanceTouch >= 5000) {
        await auth.coordinator.touchInstance();
        lastInstanceTouch = now;
      }
      if (now - lastCoordinationPrune >= 60000) {
        await auth.coordinator.prune();
        lastCoordinationPrune = now;
      }
      const presence = await auth.coordinator.listPresence();
      remoteOwners.clear();
      for (const item of presence) {
        if (item.instanceId !== auth.coordinator.instanceId) remoteOwners.set(item.userId, item.instanceId);
      }
      receivers.syncSharedPresence(presence, auth.coordinator.instanceId);
      const events = await auth.coordinator.readEvents();
      const acknowledged: number[] = [];
      for (const event of events) {
        if (event.type === 'socket-event') {
          const parsed = z.object({
            userId: z.string().min(1),
            notification: z.object({ event: z.string().min(1), payload: z.unknown() }),
          }).safeParse(event.payload);
          if (!parsed.success) {
            logger.error({ event: 'cluster.event_invalid', eventId: event.eventId }, 'Cross-instance event was rejected');
            continue;
          }
          emitLocal(parsed.data.userId, parsed.data.notification as Notification);
          acknowledged.push(event.eventId);
        } else if (event.type === 'rpc-result' && event.correlationId) {
          const parsed = z.object({ response: z.unknown(), signature: z.string().regex(/^[a-f0-9]{64}$/) }).safeParse(event.payload);
          const pending = pendingRpc.get(event.correlationId);
          if (!parsed.success || !pending) { acknowledged.push(event.eventId); continue; }
          const expected = signClusterPayload({ correlationId: event.correlationId, response: parsed.data.response });
          const supplied = Buffer.from(parsed.data.signature, 'hex');
          if (!timingSafeEqual(expected, supplied)) {
            pending.reject(new AuthError(503, 'CALL_COORDINATION_INVALID', 'Shared signaling response could not be verified.'));
            clearTimeout(pending.timer); pendingRpc.delete(event.correlationId); acknowledged.push(event.eventId); continue;
          }
          const response = z.discriminatedUnion('ok', [
            z.object({ ok: z.literal(true), result: z.unknown() }),
            z.object({ ok: z.literal(false), error: z.object({ code: z.string(), message: z.string() }) }),
          ]).parse(parsed.data.response);
          if (response.ok) pending.resolve(response.result);
          else pending.reject(new AuthError(409, response.error.code, response.error.message));
          clearTimeout(pending.timer); pendingRpc.delete(event.correlationId); acknowledged.push(event.eventId);
        } else if (event.type === 'call-rpc' && event.correlationId) {
          const parsed = z.object({
            actor: identitySchema, operation: z.string(), data: z.unknown(),
            signature: z.string().regex(/^[a-f0-9]{64}$/),
          }).safeParse(event.payload);
          if (!parsed.success) {
            logger.error({ event: 'cluster.rpc_invalid', eventId: event.eventId }, 'Shared signaling command was rejected');
            acknowledged.push(event.eventId);
            continue;
          }
          const signed = { actor: parsed.data.actor, operation: parsed.data.operation, data: parsed.data.data };
          const expected = signClusterPayload(signed);
          const supplied = Buffer.from(parsed.data.signature, 'hex');
          if (!timingSafeEqual(expected, supplied)) {
            acknowledged.push(event.eventId);
            continue;
          }
          let response: { ok: true; result: unknown } | { ok: false; error: { code: string; message: string } };
          try { response = { ok: true, result: await handleRemoteCall(parsed.data.operation, parsed.data.actor, parsed.data.data) }; }
          catch (error) {
            response = {
              ok: false,
              error: error instanceof AuthError ? { code: error.code, message: error.message } : { code: 'SIGNALING_ERROR', message: 'Shared signaling command failed.' },
            };
          }
          const replySignature = signClusterPayload({ correlationId: event.correlationId, response }).toString('hex');
          await auth.coordinator.publish(event.sourceInstance, 'rpc-result', { response, signature: replySignature }, event.correlationId);
          acknowledged.push(event.eventId);
        }
      }
      await auth.coordinator.acknowledgeEvents(acknowledged);
    }
    } catch {
      logger.error({ event: 'cluster.poll_failed' }, 'Shared Calling App coordination poll failed');
    } finally { tickRunning = false; }
  };
  const timer = setInterval(() => { void tick(); }, auth.coordinator?.pollMs ?? 1000);
  timer.unref();
  void tick();
  return {
    io, receivers, calls, routeCallOperation,
    close: (done?: () => void) => {
      clearInterval(timer);
      for (const pending of pendingRpc.values()) {
        clearTimeout(pending.timer);
        pending.reject(new AuthError(503, 'CALL_COORDINATION_UNAVAILABLE', 'Calling App server is shutting down.'));
      }
      pendingRpc.clear();
      io.close(done);
    },
  };
}
