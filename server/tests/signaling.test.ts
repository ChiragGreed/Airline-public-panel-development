import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import pino from 'pino';
import { AuthService } from '../src/services/authService.js';
import { createSignaling } from '../src/socket/signaling.js';
import { createApp } from '../src/app.js';
import type { PasswordPrincipal } from '../src/integration/passwordIdentityProvider.js';
import type { ClientToServerEvents, ServerToClientEvents, CallSession } from '@calling-app/contracts';
import { LaravelStaffApi } from '../src/services/laravelStaffApi.js';
import { AirlineApi } from '../src/services/airlineApi.js';
import { AdminApiCoordinator } from '../src/services/adminApiCoordinator.js';
type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const close of cleanup.splice(0)) await close(); vi.restoreAllMocks(); });
async function fixture(staffLocation?: { locationId: string; locationName: string } | null, airlineLocation?: { locationId: string; locationName: string }) {
  let authNow = Date.now();
  const origin = 'http://127.0.0.1:5173';
  const principals: PasswordPrincipal[] = [
    { userId: randomUUID(), displayName: 'Caller', email: 'caller@example.test', role: 'CALLER', authorizedReceiverIds: airlineLocation ? [] : ['receiver-1'] },
    { userId: randomUUID(), displayName: 'Receiver', email: 'receiver@example.test', role: 'RECEIVER', authorizedReceiverIds: ['receiver-1'], assignedReceiverId: 'receiver-1' },
    { userId: randomUUID(), displayName: 'Other', email: 'other@example.test', role: 'CALLER', authorizedReceiverIds: ['receiver-1'] },
  ];
  const codes = new Map<string, string>();
  const auth = new AuthService({ verifyPassword: async (email) => principals.find((principal) => principal.email === email) ?? null },
    { sendCode: async (email, code) => { codes.set(email, code); } },
    { otpTtlSeconds: 300, sessionTtlSeconds: 1800, sessionIdleSeconds: 900 }, undefined, () => authNow);
  const tokens: string[] = [];
  for (const principal of principals) {
    const login = await auth.login(principal.email, 'test-password', 'test-ip');
    tokens.push(auth.verify(login.challenge.challengeId, login.binding, codes.get(principal.email) ?? '', 'test-ip').token);
  }
  const locationId = staffLocation?.locationId ?? randomUUID();
  const routingDirectory = { locationDesks: () => ['receiver-1'], locationForDesk: () => locationId, routingLocations: () => [{ locationId, name: 'Test location' }], labels: () => ({ deskName: 'Test desk', locationName: 'Test location' }) };
  const staff = staffLocation !== undefined ? new LaravelStaffApi('https://admin.example.test/admin/') : undefined;
  const coordinator = staff ? new AdminApiCoordinator({
    baseUrl: 'https://admin.example.test/admin/', namespace: 'calling_app', instanceId: 'test-node',
    pollMs: 1000, clusterSecret: 'coordination-test-secret-with-at-least-32-bytes',
  }) : undefined;
  if (staff && coordinator) {
    vi.spyOn(staff, 'adminUserIdForSession').mockReturnValue('530');
    vi.spyOn(staff, 'assertSessionActive').mockResolvedValue();
    vi.spyOn(coordinator, 'resolveReceiverLocation').mockResolvedValue(staffLocation ?? null);
    vi.spyOn(coordinator, 'registerPresence').mockResolvedValue(true);
    vi.spyOn(coordinator, 'setLocalReceiverLocation').mockResolvedValue(true);
    vi.spyOn(coordinator, 'listPresence').mockResolvedValue([]);
    vi.spyOn(coordinator, 'saveCall').mockResolvedValue();
  }
  const airlineApi = airlineLocation ? new AirlineApi('https://admin.example.test/admin/', '12345678901234567890123456789012') : undefined;
  if (airlineApi && airlineLocation) vi.spyOn(airlineApi, 'locationForScannedBag').mockReturnValue(airlineLocation);
  const options = { routingDirectory, service: auth, ...(staff ? { staff } : {}), ...(coordinator ? { coordinator } : {}), ...(airlineApi ? { airline: { api: airlineApi } } : {}), allowedOrigins: [origin], secureCookies: false, otpTtlSeconds: 300, sessionTtlSeconds: 1800, emailDelivery: 'smtp' as const };
  const signaling = createSignaling(options, pino({ level: 'silent' }));
  const server = createServer(createApp(options, signaling)); signaling.io.attach(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Server address missing');
  const baseUrl = 'http://127.0.0.1:' + address.port;
  const clients: Client[] = [];
  cleanup.push(async () => { for (const socket of clients) socket.disconnect(); await new Promise<void>((resolve) => signaling.close(resolve)); });
  async function connect(index: number, suppliedOrigin = origin, cookie = 'calling_app_session=' + tokens[index]) {
    const client: Client = io(baseUrl, { transports: ['websocket'], reconnection: false, autoConnect: false, extraHeaders: { Origin: suppliedOrigin, Cookie: cookie, 'X-Forwarded-For': '203.0.113.99' } });
    clients.push(client);
    await new Promise<void>((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error('Connect timeout')), 2500);
      client.once('connect', () => { clearTimeout(deadline); resolve(); });
      client.once('connect_error', (error) => { clearTimeout(deadline); reject(error); });
      client.connect();
    });
    return client;
  }
  return { connect, signaling, tokens, auth, staff, coordinator, locationId, advance: (ms: number) => { authNow += ms; } };
}
function incoming(socket: Client) {
  return new Promise<CallSession>((resolve, reject) => {
    const deadline = setTimeout(() => reject(new Error('Incoming event timeout')), 2500);
    socket.once('call:incoming', (call) => { clearTimeout(deadline); resolve(call); });
  });
}
describe('real authenticated websocket transport', () => {
  it('routes Airline calls only to the server-verified bag location', async () => {
    const f = await fixture({ locationId: '48', locationName: 'L-3A' }, { locationId: '48', locationName: 'L-3A' });
    const caller = await f.connect(0);
    const receiver = await f.connect(1);
    const registration = await receiver.timeout(2000).emitWithAck('receiver:register', { requestId: randomUUID() });
    expect(registration.ok).toBe(true);
    const incomingCall = incoming(receiver);
    const initiated = await caller.timeout(2000).emitWithAck('call:initiate', {
      requestId: randomUUID(),
      bagTag: '0098929989',
      locationId: 'forged-location',
    });
    expect(initiated).toMatchObject({ ok: true, data: { locationId: '48', locationName: 'L-3A', state: 'RINGING' } });
    expect((await incomingCall).callId).toBe(initiated.ok ? initiated.data.callId : '');
  });

  it('auto-joins a Laravel staff receiver to the Admin-verified location during registration', async () => {
    const f = await fixture({ locationId: '48', locationName: 'L-3A' });
    const caller = await f.connect(0);
    const receiver = await f.connect(1);
    const registration = await receiver.timeout(2000).emitWithAck('receiver:register', { requestId: randomUUID() });
    expect(registration).toMatchObject({
      ok: true,
      data: { receiverEndpointId: 'receiver-1', state: 'ONLINE', locationId: '48', locationName: 'L-3A' },
    });
    expect(f.signaling.receivers.locationForEndpoint('receiver-1')).toBe('48');
    expect(f.coordinator?.resolveReceiverLocation).toHaveBeenCalledWith('530', '127.0.0.1');
    const incomingCall = incoming(receiver);
    const initiated = await caller.timeout(2000).emitWithAck('call:initiate', { requestId: randomUUID(), locationId: '48' });
    expect(initiated).toMatchObject({ ok: true, data: { locationId: '48', state: 'RINGING' } });
    expect((await incomingCall).callId).toBe(initiated.ok ? initiated.data.callId : '');
  });

  it('uses the Admin-validated call address bound to the receiver session at registration', async () => {
    const f = await fixture({ locationId: '48', locationName: 'L-3A' });
    const callLocation = { locationId: '48', locationName: 'L-3A' };
    const resolveCallLocation = vi.spyOn(f.staff!, 'resolveCallLocationForSession').mockResolvedValue(callLocation);
    const receiver = await f.connect(1);

    const registration = await receiver.timeout(2000).emitWithAck('receiver:register', { requestId: randomUUID() });

    expect(registration).toMatchObject({
      ok: true,
      data: { receiverEndpointId: 'receiver-1', state: 'ONLINE', locationId: '48', locationName: 'L-3A' },
    });
    expect(resolveCallLocation).toHaveBeenCalledWith(f.tokens[1]);
    expect(f.coordinator?.resolveReceiverLocation).not.toHaveBeenCalled();
  });

  it('uses the call and workstation address supplied by the receiver URL before proxy lookup', async () => {
    const f = await fixture({ locationId: '48', locationName: 'L-3A' });
    const resolveCandidate = vi.spyOn(f.staff!, 'resolveCallLocationForCandidate')
      .mockResolvedValue({ locationId: '48', locationName: 'L-3A' });
    const receiver = await f.connect(1);

    const registration = await receiver.timeout(2000).emitWithAck('receiver:register', {
      requestId: randomUUID(), callId: '278', clientAddress: '10.66.92.129',
    });

    expect(registration).toMatchObject({
      ok: true,
      data: { receiverEndpointId: 'receiver-1', state: 'ONLINE', locationId: '48', locationName: 'L-3A' },
    });
    expect(resolveCandidate).toHaveBeenCalledWith(f.tokens[1], '278', '10.66.92.129');
    expect(f.coordinator?.resolveReceiverLocation).not.toHaveBeenCalled();
  });

  it('authenticates the receiver before denying workstation registration without a location mapping', async () => {
    const f = await fixture(null);
    const receiver = await f.connect(1);
    const registration = await receiver.timeout(2000).emitWithAck('receiver:register', { requestId: randomUUID() });

    expect(registration).toMatchObject({
      ok: false,
      error: {
        code: 'RECEIVER_LOCATION_UNAVAILABLE',
        message: expect.stringContaining('Observed workstation IP: 127.0.0.1'),
      },
    });
    expect(registration.ok ? '' : registration.error.message).toContain('allsys.systip');
    expect(f.auth.authenticate(f.tokens[1]!).role).toBe('RECEIVER');
    expect(f.signaling.receivers.locationForEndpoint('receiver-1')).toBeUndefined();
  });

  it('keeps the receiver signed in when Admin location lookup is unavailable', async () => {
    const f = await fixture({ locationId: '48', locationName: 'L-3A' });
    vi.spyOn(f.coordinator!, 'resolveReceiverLocation').mockRejectedValue(new Error('private upstream details'));
    const receiver = await f.connect(1);
    const registration = await receiver.timeout(2000).emitWithAck('receiver:register', { requestId: randomUUID() });

    expect(registration).toMatchObject({
      ok: false,
      error: { code: 'CALL_COORDINATION_UNAVAILABLE', message: expect.stringContaining('You are signed in') },
    });
    expect(JSON.stringify(registration)).not.toContain('private upstream details');
    expect(f.auth.authenticate(f.tokens[1]!).role).toBe('RECEIVER');
  });

  it('keeps participant sessions active without extending their absolute expiry', async () => {
    const f = await fixture(); const participants = [await f.connect(0), await f.connect(1)];
    const original = f.auth.authenticate(f.tokens[0]!).expiresAt;
    for (let index = 0; index < 2; index++) {
      f.advance(800000);
      for (const participant of participants) expect(await participant.timeout(2000).emitWithAck('session:heartbeat', { requestId: randomUUID() })).toMatchObject({ ok: true, data: { expiresAt: original } });
    }
    f.advance(201000);
    expect(await participants[0]!.timeout(2000).emitWithAck('session:heartbeat', { requestId: randomUUID() })).toMatchObject({ ok: false, error: { code: 'UNAUTHENTICATED' } });
  });
  it('permits receiver observer tabs but accepts atomically and denies their media signaling', async () => {
    const f = await fixture(); const caller = await f.connect(0); const receiver = await f.connect(1); const tab = await f.connect(1);
    await receiver.timeout(2000).emitWithAck('receiver:register', { requestId: randomUUID() });
    const first = incoming(receiver); const second = incoming(tab);
    const initiated = await caller.timeout(2000).emitWithAck('call:initiate', { requestId: randomUUID(), locationId: f.locationId });
    if (!initiated.ok) throw new Error('Call initiation failed');
    expect((await first).callId).toBe(initiated.data.callId); expect((await second).callId).toBe(initiated.data.callId);
    const results = await Promise.all([tab, receiver].map(client => client.timeout(2000).emitWithAck('call:accept', { requestId: randomUUID(), callId: initiated.data.callId })));
    expect(results.filter(result => result.ok)).toHaveLength(1);
    const owner = results[0]?.ok ? tab : receiver; const observer = owner === tab ? receiver : tab;
    expect(await observer.timeout(2000).emitWithAck('call:offer', { requestId: randomUUID(), callId: initiated.data.callId, generation: 0, sdp: 'not-forwarded' })).toMatchObject({ ok: false, error: { code: 'OTHER_TAB' } });
    const sync = await observer.timeout(2000).emitWithAck('call:sync', { requestId: randomUUID(), freshPeer: true });
    expect(sync).toMatchObject({ ok: true, data: { callId: initiated.data.callId, state: 'ACCEPTED', generation: 0 } });
  });
  it('queues through validated transport, ignores forged IP claims, and deduplicates queue admissions', async () => {
    const f = await fixture(); const caller = await f.connect(0); const receiver = await f.connect(1); const waiting = await f.connect(2);
    await receiver.timeout(2000).emitWithAck('receiver:register', { requestId: randomUUID() });
    const active = await caller.timeout(2000).emitWithAck('call:initiate', { requestId: randomUUID(), locationId: f.locationId });
    if (!active.ok) throw new Error(active.error.message);
    await receiver.timeout(2000).emitWithAck('call:accept', { requestId: randomUUID(), callId: active.data.callId });
    const forged = await waiting.timeout(2000).emitWithAck('call:initiate', { requestId: randomUUID(), locationId: f.locationId, callerIp: '203.0.113.99' } as Parameters<ClientToServerEvents['call:initiate']>[0]);
    expect(forged).toMatchObject({ ok: false, error: { code: 'INVALID_EVENT' } });
    const payload = { requestId: randomUUID(), locationId: f.locationId };
    const queued = await waiting.timeout(2000).emitWithAck('call:initiate', payload);
    expect(queued).toMatchObject({ ok: true, data: { state: 'QUEUED', queuePosition: 1 } });
    expect(await waiting.timeout(2000).emitWithAck('call:initiate', payload)).toEqual(queued);
    const list = await receiver.timeout(2000).emitWithAck('call:queue', { requestId: randomUUID() });
    if (!list.ok || !queued.ok) throw new Error('Queue was not available');
    expect(list.data).toHaveLength(1); expect(list.data[0]?.callerIp).toBe('127.0.0.1');
    expect(await waiting.timeout(2000).emitWithAck('call:queue', { requestId: randomUUID() })).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    const next = incoming(receiver);
    await caller.timeout(2000).emitWithAck('call:end', { requestId: randomUUID(), callId: active.data.callId });
    expect((await next).callId).toBe(queued.data.callId);
  });
  it('delivers incoming and accepted events, deduplicates mutation retries and releases reservations', async () => {
    const f = await fixture(); const caller = await f.connect(0); const receiver = await f.connect(1); const other = await f.connect(2);
    const registered = await receiver.timeout(2000).emitWithAck('receiver:register', { requestId: randomUUID() });
    expect(registered.ok).toBe(true);
    const delivery = incoming(receiver);
    const request = { requestId: randomUUID(), locationId: f.locationId, callReference: 'check-transport' };
    const initiated = await caller.timeout(2000).emitWithAck('call:initiate', request);
    if (!initiated.ok) throw new Error(initiated.error.message);
    expect((await delivery).callId).toBe(initiated.data.callId);
    const retry = await caller.timeout(2000).emitWithAck('call:initiate', request);
    expect(retry).toEqual(initiated);
    const busy = await other.timeout(2000).emitWithAck('call:initiate', { requestId: randomUUID(), locationId: f.locationId });
    expect(busy).toMatchObject({ ok: true, data: { state: 'QUEUED', queuePosition: 1 } });
    const preaccept = await caller.timeout(2000).emitWithAck('call:offer', { requestId: randomUUID(), callId: initiated.data.callId, generation: 0, sdp: 'transport-test-sdp' });
    expect(preaccept).toMatchObject({ ok: false, error: { code: 'NOT_ACCEPTED' } });
    const acceptedNotification = new Promise<void>((resolve) => caller.once('call:accepted', (session) => { expect(session.polite).toBe(false); resolve(); }));
    const accepted = await receiver.timeout(2000).emitWithAck('call:accept', { requestId: randomUUID(), callId: initiated.data.callId });
    expect(accepted.ok).toBe(true); await acceptedNotification;
    const crossSession = await other.timeout(2000).emitWithAck('call:ice-candidate', { requestId: randomUUID(), callId: initiated.data.callId, generation: 0, candidate: null });
    expect(crossSession).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    const ended = await caller.timeout(2000).emitWithAck('call:end', { requestId: randomUUID(), callId: initiated.data.callId });
    expect(ended.ok).toBe(true);
    expect(f.signaling.receivers.available({ userId: 'test', displayName: '', role: 'CALLER', authorizedReceiverIds: ['receiver-1'], expiresAt: Date.now() + 10000 })[0]?.state).toBe('RINGING');
  });
  it('rejects missing cookies and foreign origins before connection', async () => {
    const f = await fixture();
    await expect(f.connect(0, 'http://127.0.0.1:5173', '')).rejects.toThrow();
    await expect(f.connect(0, 'https://foreign.test')).rejects.toThrow();
  });
  it('rejects request-id reuse with changed input and rechecks logout on each event', async () => {
    const f = await fixture(); const caller = await f.connect(0); const receiver = await f.connect(1);
    await receiver.timeout(2000).emitWithAck('receiver:register', { requestId: randomUUID() });
    const id = randomUUID();
    const initiated = await caller.timeout(2000).emitWithAck('call:initiate', { requestId: id, locationId: f.locationId });
    expect(initiated.ok).toBe(true);
    const reused = await caller.timeout(2000).emitWithAck('call:initiate', { requestId: id, locationId: randomUUID() });
    expect(reused).toMatchObject({ ok: false, error: { code: 'REQUEST_ID_REUSED' } });
    f.auth.logout(f.tokens[1] ?? '');
    const expired = await receiver.timeout(2000).emitWithAck('receiver:heartbeat', { requestId: randomUUID() });
    expect(expired).toMatchObject({ ok: false, error: { code: 'UNAUTHENTICATED' } });
  });
});
