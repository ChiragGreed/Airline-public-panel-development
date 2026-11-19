import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { AuthService } from '../src/services/authService.js';
import { createApp } from '../src/app.js';
import { DevelopmentIdentityProvider, developmentUsersSchema } from '../src/integration/developmentIdentityProvider.js';
import { hashPassword } from '../src/utils/password.js';
import { authenticateSocket } from '../src/socket/socketAuth.js';
import { readEnv } from '../src/config/env.js';
import type { PasswordPrincipal } from '../src/integration/passwordIdentityProvider.js';
import { LaravelStaffApi } from '../src/services/laravelStaffApi.js';
import { AdminApiCoordinator } from '../src/services/adminApiCoordinator.js';

const principal: PasswordPrincipal = {
  userId: randomUUID(), email: 'caller@example.test', displayName: 'Authorized Caller', role: 'CALLER', authorizedReceiverIds: ['receiver-1'],
};
const password = randomBytes(24).toString('base64url');
const origin = 'http://127.0.0.1:5173';
function fixture(account: PasswordPrincipal = principal, initialTime = 1000000) {
  let now = initialTime;
  const messages: { email: string; code: string }[] = [];
  const audit = vi.fn();
  const sender = { sendCode: vi.fn(async (email: string, code: string) => { messages.push({ email, code }); }) };
  const provider = { verifyPassword: vi.fn(async (email: string, supplied: string) => email === account.email && supplied === password ? account : null) };
  const auth = new AuthService(provider, sender, { otpTtlSeconds: 300, sessionTtlSeconds: 1800, sessionIdleSeconds: 900 }, audit, () => now);
  const app = createApp({ service: auth, allowedOrigins: [origin], secureCookies: false, otpTtlSeconds: 300, sessionTtlSeconds: 1800, emailDelivery: 'mailtrap' });
  return { auth, app, messages, sender, provider, audit, advance: (ms: number) => { now += ms; } };
}
const post = (agent: ReturnType<typeof request.agent>, path: string, body: object) =>
  agent.post('/api/auth/' + path).set('Origin', origin).set('X-Calling-App-Request', '1').send(body);
const cookieHeader = (value: unknown) => Array.isArray(value) ? value.join(';') : String(value ?? '');
const latestCode = (messages: { code: string }[]) => {
  const code = messages.at(-1)?.code;
  if (!code) throw new Error('No test message captured');
  return code;
};
describe('password plus email code authentication', () => {
  it('validates a URL workstation address against Admin before issuing a one-use receiver handoff', async () => {
    const account: PasswordPrincipal = {
      userId: 'laravel-staff-530', displayName: 'Inline Receiver', email: 'receiver@example.test',
      role: 'RECEIVER', authorizedReceiverIds: ['laravel-staff-530'], assignedReceiverId: 'laravel-staff-530',
    };
    const f = fixture(account, Date.now());
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const inlineToken = 'validated-inline-session-token';
    vi.spyOn(staff, 'verifySessionToken').mockResolvedValue({ principal: account, adminUserId: '530' });
    const verifyCall = vi.spyOn(staff, 'resolveReceiverCallLocation').mockResolvedValue({ locationId: '48', locationName: 'VR L4' });
    const keepForChallenge = vi.spyOn(staff, 'keepForChallenge');
    const app = createApp({
      service: f.auth, staff, trustedProxyIps: ['127.0.0.1'],
      allowedOrigins: [origin], secureCookies: false, otpTtlSeconds: 300, sessionTtlSeconds: 1800, emailDelivery: 'mailtrap',
    });
    const agent = request.agent(app);
    const handoff = await post(agent, 'staff/handoff', { callId: '278', clientAddress: '10.66.92.129' })
      .set('Authorization', 'Bearer ' + inlineToken);

    expect(handoff.status).toBe(201);
    expect(verifyCall).toHaveBeenCalledWith(inlineToken, '278', '10.66.92.129');
    expect(JSON.stringify(handoff.body)).not.toContain(inlineToken);
    const started = await post(agent, 'staff/handoff/session', { handoffToken: handoff.body.handoffToken });
    expect(started.status).toBe(202);
    const verified = await post(agent, 'verify', { challengeId: started.body.challengeId, code: latestCode(f.messages) });
    expect(verified.status).toBe(200);
    const sessionToken = /calling_app_session=([^;,]+)/.exec(cookieHeader(verified.headers['set-cookie']))?.[1];
    if (!sessionToken) throw new Error('Calling App session cookie was not set');
    await expect(staff.resolveCallLocationForSession(sessionToken)).resolves.toEqual({ locationId: '48', locationName: 'VR L4' });
    expect(verifyCall).toHaveBeenLastCalledWith(inlineToken, '278', '10.66.92.129');
    expect(keepForChallenge).toHaveBeenCalledWith(
      started.body.challengeId, account, inlineToken, expect.any(String), started.body.expiresAt, '530', false,
      { callId: '278', clientAddress: '10.66.92.129' },
    );
    const replay = await post(agent, 'staff/handoff/session', { handoffToken: handoff.body.handoffToken });
    expect(replay.status).toBe(401);
    expect(f.messages).toHaveLength(1);
  });

  it('validates the existing Inline bearer session with Admin and requires OTP before receiver access', async () => {
    const account: PasswordPrincipal = {
      userId: 'laravel-staff-530', displayName: 'Inline Receiver', email: 'receiver@example.test',
      role: 'RECEIVER', authorizedReceiverIds: ['laravel-staff-530'], assignedReceiverId: 'laravel-staff-530',
    };
    const f = fixture(account, Date.now());
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const bearer = 'validated-inline-session-token';
    const verifySessionToken = vi.spyOn(staff, 'verifySessionToken').mockResolvedValue({ principal: account, adminUserId: '530' });
    const keepForChallenge = vi.spyOn(staff, 'keepForChallenge');
    const coordinator = new AdminApiCoordinator({
      baseUrl: 'https://admin.example.test/admin/',
      namespace: 'calling_app',
      instanceId: 'inline-node',
      pollMs: 1000,
      clusterSecret: 'coordination-test-secret-with-at-least-32-bytes',
    });
    const location = { locationId: '48', locationName: 'L-3A' };
    const resolveLocation = vi.spyOn(coordinator, 'resolveReceiverLocation').mockResolvedValue(location);
    const app = createApp({
      service: f.auth, staff, coordinator, trustedProxyIps: ['127.0.0.1'],
      allowedOrigins: [origin], secureCookies: false, otpTtlSeconds: 300, sessionTtlSeconds: 1800, emailDelivery: 'mailtrap',
    });
    const agent = request.agent(app);
    const started = await post(agent, 'staff/session', {}).set('Authorization', 'Bearer ' + bearer);

    expect(started.status).toBe(202);
    expect(verifySessionToken).toHaveBeenCalledWith(bearer);
    expect(resolveLocation).not.toHaveBeenCalled();
    expect(keepForChallenge).toHaveBeenCalledWith(
      expect.any(String), account, bearer, expect.any(String), expect.any(Number), '530', false,
    );
    expect(started.body).not.toHaveProperty('token');
    expect((await agent.get('/api/auth/me')).status).toBe(401);

    const verified = await post(agent, 'verify', { challengeId: started.body.challengeId, code: latestCode(f.messages) });
    expect(verified.status).toBe(200);
    expect(verified.body).toMatchObject({ role: 'RECEIVER', userId: account.userId });
    expect((await agent.get('/api/auth/me')).status).toBe(200);
    await post(agent, 'logout', {});
  });

  it('uses the current workstation IP mapping for a legacy notification link instead of the call location', async () => {
    const account: PasswordPrincipal = {
      userId: 'laravel-staff-530', displayName: 'Inline Receiver', email: 'receiver@example.test',
      role: 'RECEIVER', authorizedReceiverIds: ['laravel-staff-530'], assignedReceiverId: 'laravel-staff-530',
    };
    const f = fixture(account, Date.now());
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const bearer = 'validated-inline-session-token';
    vi.spyOn(staff, 'verifySessionToken').mockResolvedValue({ principal: account, adminUserId: '530' });
    const resolveCallLocation = vi.spyOn(staff, 'resolveReceiverCallLocation');
    const coordinator = new AdminApiCoordinator({
      baseUrl: 'https://admin.example.test/admin/',
      namespace: 'calling_app',
      instanceId: 'inline-node',
      pollMs: 1000,
      clusterSecret: 'coordination-test-secret-with-at-least-32-bytes',
    });
    const location = { locationId: '48', locationName: 'L-3A' };
    const resolveLocation = vi.spyOn(coordinator, 'resolveReceiverLocation').mockResolvedValue(location);
    const keepForChallenge = vi.spyOn(staff, 'keepForChallenge');
    const app = createApp({
      service: f.auth, staff, coordinator, trustedProxyIps: ['127.0.0.1'],
      allowedOrigins: [origin], secureCookies: false, otpTtlSeconds: 300, sessionTtlSeconds: 1800, emailDelivery: 'mailtrap',
    });

    const response = await post(request.agent(app), 'staff/session', { callId: '166147' })
      .set('Authorization', 'Bearer ' + bearer);

    expect(response.status).toBe(202);
    expect(resolveLocation).not.toHaveBeenCalled();
    expect(resolveCallLocation).not.toHaveBeenCalled();
    expect(keepForChallenge).toHaveBeenCalledWith(
      expect.any(String), account, bearer, expect.any(String), expect.any(Number),
      '530', false,
    );
    expect(f.messages).toHaveLength(1);
  });

  it('starts Inline authentication before resolving the workstation location', async () => {
    const account: PasswordPrincipal = {
      userId: 'laravel-staff-530', displayName: 'Inline Receiver', email: 'receiver@example.test',
      role: 'RECEIVER', authorizedReceiverIds: ['laravel-staff-530'], assignedReceiverId: 'laravel-staff-530',
    };
    const f = fixture(account, Date.now());
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const bearer = 'validated-inline-session-token';
    vi.spyOn(staff, 'verifySessionToken').mockResolvedValue({ principal: account, adminUserId: '530' });
    const resolveCallLocation = vi.spyOn(staff, 'resolveReceiverCallLocation');
    const app = createApp({
      service: f.auth, staff,
      allowedOrigins: [origin], secureCookies: false, otpTtlSeconds: 300, sessionTtlSeconds: 1800, emailDelivery: 'mailtrap',
    });

    const agent = request.agent(app);
    const response = await post(agent, 'staff/session', { callId: '256' })
      .set('Authorization', 'Bearer ' + bearer);

    expect(response.status).toBe(202);
    expect(resolveCallLocation).not.toHaveBeenCalled();
    expect(f.messages).toHaveLength(1);
    const verified = await post(agent, 'verify', { challengeId: response.body.challengeId, code: latestCode(f.messages) });
    expect(verified.status).toBe(200);
    expect(verified.body).toMatchObject({ role: 'RECEIVER', userId: account.userId });
  });

  it('does not accept an Inline session supplied as JSON or allow caller access through the exchange', async () => {
    const f = fixture();
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const verifySessionToken = vi.spyOn(staff, 'verifySessionToken');
    const app = createApp({
      service: f.auth, staff, allowedOrigins: [origin], secureCookies: false,
      otpTtlSeconds: 300, sessionTtlSeconds: 1800, emailDelivery: 'mailtrap',
    });
    const invalid = await post(request.agent(app), 'staff/session', { token: 'browser-claimed-token' });
    expect(invalid.status).toBe(401);
    expect(verifySessionToken).not.toHaveBeenCalled();
    expect(f.messages).toHaveLength(0);
  });

  it('starts password and OTP authentication before resolving workstation location', async () => {
    const account: PasswordPrincipal = {
      userId: 'laravel-staff-530', displayName: 'Inline Receiver', email: 'receiver@example.test',
      role: 'RECEIVER', authorizedReceiverIds: ['laravel-staff-530'], assignedReceiverId: 'laravel-staff-530',
    };
    const f = fixture(account, Date.now());
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const upstreamToken = 'verified-admin-session-token';
    const location = { locationId: '48', locationName: 'L-3A' };
    vi.spyOn(staff, 'verifyPassword').mockResolvedValue({ principal: account, token: upstreamToken, adminUserId: '530' });
    const keepForChallenge = vi.spyOn(staff, 'keepForChallenge');
    const coordinator = new AdminApiCoordinator({
      baseUrl: 'https://admin.example.test/admin/',
      namespace: 'calling_app',
      instanceId: 'inline-node',
      pollMs: 1000,
      clusterSecret: 'coordination-test-secret-with-at-least-32-bytes',
    });
    const resolveLocation = vi.spyOn(coordinator, 'resolveReceiverLocation').mockResolvedValue(location);
    const app = createApp({
      service: f.auth, staff, coordinator, trustedProxyIps: ['127.0.0.1'],
      allowedOrigins: [origin], secureCookies: false, otpTtlSeconds: 300, sessionTtlSeconds: 1800, emailDelivery: 'mailtrap',
    });
    const response = await post(request.agent(app), 'staff/login', { username: 'receiver', password })
      .set('X-Forwarded-For', '203.0.113.12');

    expect(response.status).toBe(202);
    expect(resolveLocation).not.toHaveBeenCalled();
    expect(keepForChallenge).toHaveBeenCalledWith(
      expect.any(String), account, upstreamToken, expect.any(String), expect.any(Number), '530',
    );
    expect(response.body).not.toHaveProperty('location');
  });

  it('does not block authenticated receiver sign-in when Admin has no workstation mapping', async () => {
    const account: PasswordPrincipal = {
      userId: 'laravel-staff-530', displayName: 'Inline Receiver', email: 'receiver@example.test',
      role: 'RECEIVER', authorizedReceiverIds: ['laravel-staff-530'], assignedReceiverId: 'laravel-staff-530',
    };
    const f = fixture(account, Date.now());
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const upstreamToken = 'verified-admin-session-token';
    vi.spyOn(staff, 'verifyPassword').mockResolvedValue({ principal: account, token: upstreamToken, adminUserId: '530' });
    vi.spyOn(staff, 'verifySessionToken').mockResolvedValue({ principal: account, adminUserId: '530' });
    const keepForChallenge = vi.spyOn(staff, 'keepForChallenge');
    const coordinator = new AdminApiCoordinator({
      baseUrl: 'https://admin.example.test/admin/',
      namespace: 'calling_app',
      instanceId: 'inline-node',
      pollMs: 1000,
      clusterSecret: 'coordination-test-secret-with-at-least-32-bytes',
    });
    vi.spyOn(coordinator, 'resolveReceiverLocation').mockResolvedValue(null);
    const app = createApp({
      service: f.auth, staff, coordinator, trustedProxyIps: ['127.0.0.1'],
      allowedOrigins: [origin], secureCookies: false, otpTtlSeconds: 300, sessionTtlSeconds: 1800, emailDelivery: 'mailtrap',
    });

    const agent = request.agent(app);
    const response = await post(agent, 'staff/login', { username: 'receiver', password });

    expect(response.status).toBe(202);
    expect(keepForChallenge).toHaveBeenCalledWith(
      expect.any(String), account, upstreamToken, expect.any(String), expect.any(Number), '530',
    );
    expect(f.messages).toHaveLength(1);
    const verified = await post(agent, 'verify', { challengeId: response.body.challengeId, code: latestCode(f.messages) });
    expect(verified.status).toBe(200);
    expect(verified.body).toMatchObject({ role: 'RECEIVER', userId: account.userId });
  });

  it('creates no session until both factors succeed, then authenticates and logs out', async () => {
    const f = fixture(); const agent = request.agent(f.app);
    const login = await post(agent, 'login', { email: principal.email, password });
    expect(login.status).toBe(202);
    expect(login.body).not.toHaveProperty('code');
    expect(JSON.stringify(login.body)).not.toContain(password);
    expect(cookieHeader(login.headers['set-cookie'])).not.toContain('calling_app_session');
    expect((await agent.get('/api/auth/me')).status).toBe(401);
    const verified = await post(agent, 'verify', { challengeId: login.body.challengeId, code: latestCode(f.messages) });
    expect(verified.status).toBe(200);
    expect(verified.body.role).toBe('CALLER');
    expect(verified.body.authorizedReceiverIds).toEqual(['receiver-1']);
    expect(verified.body).not.toHaveProperty('token');
    expect(cookieHeader(verified.headers['set-cookie'])).toContain('HttpOnly');
    expect(cookieHeader(verified.headers['set-cookie'])).toContain('SameSite=Strict');
    expect((await agent.get('/api/auth/me')).status).toBe(200);
    expect((await post(agent, 'logout', {})).status).toBe(204);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
    expect(f.audit).toHaveBeenCalledWith('auth.login_success', principal.userId);
  });
  it('does not send email for incorrect passwords or unknown accounts', async () => {
    const f = fixture(); const agent = request.agent(f.app);
    const wrong = await post(agent, 'login', { email: principal.email, password: 'incorrect' });
    const unknown = await post(agent, 'login', { email: 'unknown@example.test', password });
    expect(wrong.status).toBe(401); expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(f.messages).toHaveLength(0);
  });
  it('rejects browser role and receiver claims', async () => {
    const f = fixture();
    expect((await post(request.agent(f.app), 'login', { email: principal.email, password, role: 'ADMIN' })).status).toBe(400);
    expect(f.provider.verifyPassword).not.toHaveBeenCalled();
  });
  it.each(['CALLER', 'RECEIVER'] as const)('denies %s accounts at admin login before sending OTP', async (role) => {
    const f = fixture({ ...principal, role }); const agent = request.agent(f.app);
    expect((await post(agent, 'admin/login', { email: principal.email, password })).status).toBe(401);
    expect(f.messages).toHaveLength(0);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
  it('accepts a dedicated admin only through admin login and preserves the server role after OTP', async () => {
    const f = fixture({ ...principal, role: 'ADMIN', authorizedReceiverIds: [] }); const agent = request.agent(f.app);
    expect((await post(agent, 'login', { email: principal.email, password })).status).toBe(401);
    expect(f.messages).toHaveLength(0);
    expect((await post(agent, 'admin/login', { email: principal.email, password, role: 'ADMIN' })).status).toBe(400);
    const login = await post(agent, 'admin/login', { email: principal.email, password });
    expect(login.status).toBe(202);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
    const verified = await post(agent, 'verify', { challengeId: login.body.challengeId, code: latestCode(f.messages) });
    expect(verified.status).toBe(200);
    expect(verified.body.role).toBe('ADMIN');
    expect(verified.body.authorizedReceiverIds).toEqual([]);
  });
  it('binds codes to the browser cookie and consumes them once', async () => {
    const f = fixture(); const agent = request.agent(f.app);
    const login = await post(agent, 'login', { email: principal.email, password });
    const body = { challengeId: login.body.challengeId, code: latestCode(f.messages) };
    expect((await post(request.agent(f.app), 'verify', body)).status).toBe(401);
    expect((await post(agent, 'verify', body)).status).toBe(200);
    expect((await post(agent, 'verify', body)).status).toBe(401);
  });
  it('expires codes at their absolute deadline', async () => {
    const f = fixture(); const session = await f.auth.login(principal.email, password, 'ip');
    const code = latestCode(f.messages);
    f.advance(300000);
    expect(() => f.auth.verify(session.challenge.challengeId, session.binding, code, 'ip')).toThrow('Verification expired');
  });
  it('invalidates a challenge after five incorrect attempts', async () => {
    const f = fixture(); const session = await f.auth.login(principal.email, password, 'ip');
    const correct = latestCode(f.messages); const wrong = correct === '000000' ? '111111' : '000000';
    for (let attempt = 0; attempt < 5; attempt++) {
      expect(() => f.auth.verify(session.challenge.challengeId, session.binding, wrong, 'ip')).toThrow('Code is incorrect');
    }
    expect(() => f.auth.verify(session.challenge.challengeId, session.binding, correct, 'ip')).toThrow('Verification expired');
  });
  it('enforces resend cooldown and replaces the previous code without extending expiry', async () => {
    const f = fixture(); const session = await f.auth.login(principal.email, password, 'ip');
    const oldCode = latestCode(f.messages);
    await expect(f.auth.resend(session.challenge.challengeId, session.binding, 'ip')).rejects.toThrow('Please wait');
    f.advance(60000);
    const resent = await f.auth.resend(session.challenge.challengeId, session.binding, 'ip');
    expect(resent.expiresAt).toBe(session.challenge.expiresAt);
    expect(latestCode(f.messages)).not.toBe(oldCode);
    expect(() => f.auth.verify(session.challenge.challengeId, session.binding, oldCode, 'ip')).toThrow('Code is incorrect');
    expect(f.auth.verify(session.challenge.challengeId, session.binding, latestCode(f.messages), 'ip').identity.userId).toBe(principal.userId);
  });
  it('bounds resends and does not reset the attempt counter', async () => {
    const f = fixture(); const session = await f.auth.login(principal.email, password, 'ip');
    const firstCode = latestCode(f.messages);
    const firstWrong = firstCode === '000000' ? '111111' : '000000';
    for (let attempt = 0; attempt < 4; attempt++) {
      expect(() => f.auth.verify(session.challenge.challengeId, session.binding, firstWrong, 'ip')).toThrow('Code is incorrect');
    }
    for (let resend = 0; resend < 3; resend++) { f.advance(60000); await f.auth.resend(session.challenge.challengeId, session.binding, 'ip'); }
    f.advance(60000);
    await expect(f.auth.resend(session.challenge.challengeId, session.binding, 'ip')).rejects.toThrow('Please wait');
    const currentCode = latestCode(f.messages);
    expect(() => f.auth.verify(session.challenge.challengeId, session.binding, currentCode === '000000' ? '111111' : '000000', 'ip')).toThrow('Code is incorrect');
    expect(() => f.auth.verify(session.challenge.challengeId, session.binding, currentCode, 'ip')).toThrow('Verification expired');
  });
  it('rejects verification while a resend is in flight', async () => {
    const f = fixture(); const session = await f.auth.login(principal.email, password, 'ip');
    let release: (() => void) | undefined;
    f.sender.sendCode.mockImplementationOnce(async (email, code) => {
      f.messages.push({ email, code }); await new Promise<void>((resolve) => { release = resolve; });
    });
    f.advance(60000);
    const pending = f.auth.resend(session.challenge.challengeId, session.binding, 'ip');
    expect(() => f.auth.verify(session.challenge.challengeId, session.binding, latestCode(f.messages), 'ip')).toThrow('Wait for');
    await expect(f.auth.resend(session.challenge.challengeId, session.binding, 'ip')).rejects.toThrow('Please wait');
    if (!release) throw new Error('Missing email release');
    release(); await pending;
  });
  it('does not issue a challenge or session after email failure', async () => {
    const f = fixture(); f.sender.sendCode.mockRejectedValueOnce(new Error('SMTP secret details'));
    const agent = request.agent(f.app);
    const result = await post(agent, 'login', { email: principal.email, password });
    expect(result.status).toBe(503);
    expect(JSON.stringify(result.body)).not.toContain('SMTP secret details');
    expect(result.headers['set-cookie']).toBeUndefined();
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
  it('invalidates a challenge on resend delivery failure', async () => {
    const f = fixture(); const session = await f.auth.login(principal.email, password, 'ip');
    const oldCode = latestCode(f.messages); f.advance(60000);
    f.sender.sendCode.mockRejectedValueOnce(new Error('delivery failed'));
    await expect(f.auth.resend(session.challenge.challengeId, session.binding, 'ip')).rejects.toThrow('could not be sent');
    expect(() => f.auth.verify(session.challenge.challengeId, session.binding, oldCode, 'ip')).toThrow('Verification expired');
  });
  it('cancels a pending code', async () => {
    const f = fixture(); const session = await f.auth.login(principal.email, password, 'ip');
    f.auth.cancel(session.binding);
    expect(() => f.auth.verify(session.challenge.challengeId, session.binding, latestCode(f.messages), 'ip')).toThrow('Verification expired');
  });
  it('rate limits account attempts across IPs', async () => {
    const f = fixture();
    for (let index = 0; index < 8; index++) await expect(f.auth.login(principal.email, 'wrong', 'ip-' + index)).rejects.toThrow('incorrect');
    await expect(f.auth.login(principal.email, password, 'another-ip')).rejects.toThrow('Too many requests');
  });
  it('rejects foreign origins, missing CSRF headers and non-JSON posts', async () => {
    const f = fixture();
    expect((await request(f.app).post('/api/auth/login').set('Origin', 'https://foreign.test').set('X-Calling-App-Request', '1').send({ email: principal.email, password })).status).toBe(403);
    expect((await request(f.app).post('/api/auth/login').set('Origin', origin).send({ email: principal.email, password })).status).toBe(403);
    expect((await request(f.app).post('/api/auth/logout').set('Origin', origin).set('X-Calling-App-Request', '1').type('form').send({})).status).toBe(403);
  });
  it('rotates sessions and invalidates prior sessions for the same user', async () => {
    const f = fixture();
    const first = await f.auth.login(principal.email, password, 'ip');
    const old = f.auth.verify(first.challenge.challengeId, first.binding, latestCode(f.messages), 'ip');
    const second = await f.auth.login(principal.email, password, 'ip');
    const replacement = f.auth.verify(second.challenge.challengeId, second.binding, latestCode(f.messages), 'ip', old.token);
    expect(replacement.token).not.toBe(old.token);
    expect(() => f.auth.authenticate(old.token)).toThrow('Sign in');
    expect(f.auth.authenticate(replacement.token).userId).toBe(principal.userId);
  });
  it('expires idle sessions and limits absolute lifetime despite activity', async () => {
    const f = fixture();
    const first = await f.auth.login(principal.email, password, 'ip');
    const idle = f.auth.verify(first.challenge.challengeId, first.binding, latestCode(f.messages), 'ip');
    f.advance(900000);
    expect(() => f.auth.authenticate(idle.token)).toThrow('Sign in');
    const second = await f.auth.login(principal.email, password, 'ip');
    const active = f.auth.verify(second.challenge.challengeId, second.binding, latestCode(f.messages), 'ip');
    for (let index = 0; index < 3; index++) { f.advance(500000); f.auth.authenticate(active.token); }
    f.advance(300000);
    expect(() => f.auth.authenticate(active.token)).toThrow('Sign in');
  });
  it('authenticates sockets only with an allowed origin and a live session', async () => {
    const f = fixture(); const login = await f.auth.login(principal.email, password, 'ip');
    const session = f.auth.verify(login.challenge.challengeId, login.binding, latestCode(f.messages), 'ip');
    expect(authenticateSocket({ origin, cookie: 'calling_app_session=' + session.token }, f.auth, [origin]).role).toBe('CALLER');
    expect(() => authenticateSocket({ origin: 'https://foreign.test', cookie: 'calling_app_session=' + session.token }, f.auth, [origin])).toThrow('UNAUTHORIZED_ORIGIN');
    f.auth.logout(session.token);
    expect(() => authenticateSocket({ origin, cookie: 'calling_app_session=' + session.token }, f.auth, [origin])).toThrow('Sign in');
  });
  it('uses Secure cookies when configured', async () => {
    const f = fixture();
    const app = createApp({ service: f.auth, allowedOrigins: [origin], secureCookies: true, otpTtlSeconds: 300, sessionTtlSeconds: 1800, emailDelivery: 'smtp' });
    const result = await post(request.agent(app), 'login', { email: principal.email, password });
    expect(cookieHeader(result.headers['set-cookie'])).toContain('Secure');
    expect(result.headers['cache-control']).toBe('no-store');
  });
  it('fails closed when authentication is not configured', async () => {
    const app = createApp();
    expect((await post(request.agent(app), 'login', { email: principal.email, password })).status).toBe(503);
    expect((await request(app).get('/api/auth/status')).body.enabled).toBe(false);
  });
  it('rejects invalid OTPs and forged session cookies', async () => {
    const f = fixture(); const agent = request.agent(f.app);
    expect((await post(agent, 'verify', { challengeId: randomUUID(), code: 'abcdef' })).status).toBe(400);
    expect((await agent.get('/api/auth/me').set('Cookie', 'calling_app_session=' + randomBytes(32).toString('base64url'))).status).toBe(401);
  });
});

describe('development account verification', () => {
  let record: ReturnType<typeof hashPassword> extends Promise<infer R> ? R : never;
  beforeAll(async () => { record = await hashPassword(password); });
  it('verifies a real scrypt hash and rejects wrong, absent and disabled accounts', async () => {
    const user = { ...principal, authorizedReceiverIds: [...principal.authorizedReceiverIds], ...record, disabled: false };
    const provider = new DevelopmentIdentityProvider([user], 'test');
    expect((await provider.verifyPassword(principal.email, password))?.role).toBe('CALLER');
    expect(await provider.verifyPassword(principal.email, 'incorrect')).toBeNull();
    expect(await provider.verifyPassword('missing@example.test', password)).toBeNull();
    expect(await new DevelopmentIdentityProvider([{ ...user, disabled: true }], 'test').verifyPassword(principal.email, password)).toBeNull();
  }, 15000);
  it('cannot construct a development provider in production', () => {
    expect(() => new DevelopmentIdentityProvider([], 'production')).toThrow('forbidden');
    expect(() => readEnv({ NODE_ENV: 'production', AUTH_MODE: 'development' })).toThrow('Production startup disabled');
  });
  it('rejects unassigned receivers and duplicate identities', () => {
    const user = { ...principal, authorizedReceiverIds: [...principal.authorizedReceiverIds], ...record, disabled: false };
    expect(developmentUsersSchema.safeParse([{ ...user, role: 'RECEIVER' }]).success).toBe(false);
    expect(developmentUsersSchema.safeParse([user, user]).success).toBe(false);
  });
  it('validates SMTP boolean configuration and exact origins', () => {
    expect(readEnv({ SMTP_SECURE: 'false' }).SMTP_SECURE).toBe(false);
    expect(readEnv({ SMTP_SECURE: 'true' }).SMTP_SECURE).toBe(true);
    expect(() => readEnv({ APP_ORIGINS: 'http://localhost:5173/path' })).toThrow();
  });
});
