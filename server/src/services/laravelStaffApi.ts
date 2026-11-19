import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { z } from 'zod';
import type { Identity } from '@calling-app/contracts';
import type { PasswordPrincipal } from '../integration/passwordIdentityProvider.js';
import { AuthError } from './authError.js';

const apiReply = z.object({ code: z.number().optional(), message: z.string().optional(), data: z.unknown().optional() });
const profile = z.object({
  user: z.object({
    id: z.union([z.string(), z.number()]), userId: z.string(), name: z.string(), email: z.email(),
    role: z.union([z.string(), z.number()]),
  }),
  token: z.string().min(20).max(8192),
});
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export interface StaffLocation { locationId: string; locationName: string }
interface ValidatedReceiverCall { callId: string; clientAddress: string }
interface Session { userId: string; adminUserId: string; token: string; expiresAt: number; revokeUpstream: boolean; validatedCall?: ValidatedReceiverCall }
interface Pending { userId: string; adminUserId: string; token: string; bindingHash: string; expiresAt: number; revokeUpstream: boolean; validatedCall?: ValidatedReceiverCall }

/** Uses the existing Laravel role-6 staff login and JWT-guarded Admin APIs. */
export class LaravelStaffApi {
  private readonly baseUrl: string;
  private readonly sessions = new Map<string, Session>();
  private readonly pending = new Map<string, Pending>();
  constructor(baseUrl: string) { this.baseUrl = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/'; }

  private async post(path: string, body: unknown, token?: string) {
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(new URL(path, this.baseUrl), { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
      const raw = await response.text();
      if (raw.length > 1_000_000) throw new Error('oversized');
      const reply = apiReply.parse(JSON.parse(raw));
      if (!response.ok || reply.code !== 200) throw new AuthError(response.status === 422 ? 422 : 401, 'INVALID_CREDENTIALS', reply.message ?? 'Laravel staff sign-in or bag scan was not accepted.');
      return reply.data;
    } catch (failure) {
      if (failure instanceof AuthError) throw failure;
      throw new AuthError(502, 'LARAVEL_UNAVAILABLE', 'Laravel admin could not complete the request. Try again.');
    } finally { clearTimeout(timeout); }
  }

  private async revokeUpstream(token: string) {
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 5000);
    try { await fetch(new URL('api/logout', this.baseUrl), { method: 'GET', signal: controller.signal, headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } }); }
    catch { /* The local Calling App credential is still revoked. */ }
    finally { clearTimeout(timeout); }
  }

  async verifyPassword(username: string, password: string): Promise<{ principal: PasswordPrincipal; token: string; adminUserId: string }> {
    const raw = await this.post('api/login', { username, password });
    const data = profile.parse(raw);
    // Laravel's API login only authenticates active staff with usrrol=6.
    if (String(data.user.role) !== '6') throw new AuthError(403, 'FORBIDDEN', 'This Laravel account is not an ILHBS staff account.');
    const id = String(data.user.id);
    const receiverId = 'laravel-staff-' + id;
    return {
      principal: { userId: receiverId, displayName: data.user.name, role: 'RECEIVER', authorizedReceiverIds: [receiverId], assignedReceiverId: receiverId, email: data.user.email },
      token: data.token,
      adminUserId: id,
    };
  }

  async verifySessionToken(token: string): Promise<{ principal: PasswordPrincipal; adminUserId: string }> {
    if (token.length < 20 || token.length > 8192 || /\s/.test(token)) throw new AuthError(401, 'INVALID_CREDENTIALS', 'Inline Panel session is invalid. Sign in again.');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(new URL('api/user', this.baseUrl), {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      });
      const raw = await response.text();
      if (raw.length > 1_000_000) throw new Error('oversized');
      if (!response.ok) throw new AuthError(401, 'INVALID_CREDENTIALS', 'Inline Panel session expired. Sign in again.');
      const user = z.object({
        uniqid: z.union([z.string(), z.number()]),
        usrnme: z.string().min(1),
        firnme: z.string().min(1),
        lstnme: z.string().optional().nullable(),
        usreml: z.email(),
        usrrol: z.union([z.string(), z.number()]),
        status: z.union([z.string(), z.number()]),
      }).parse(JSON.parse(raw));
      if (String(user.usrrol) !== '6' || String(user.status) !== '1') {
        throw new AuthError(403, 'FORBIDDEN', 'Only an active Inline receiver account may enter the receiver desk.');
      }
      const adminUserId = String(user.uniqid);
      const receiverId = 'laravel-staff-' + adminUserId;
      return {
        adminUserId,
        principal: {
          userId: receiverId,
          displayName: [user.firnme, user.lstnme].filter(Boolean).join(' '),
          role: 'RECEIVER',
          authorizedReceiverIds: [receiverId],
          assignedReceiverId: receiverId,
          email: user.usreml,
        },
      };
    } catch (failure) {
      if (failure instanceof AuthError) throw failure;
      throw new AuthError(502, 'LARAVEL_UNAVAILABLE', 'Admin could not validate the Inline Panel session. Try again.');
    } finally { clearTimeout(timeout); }
  }

  async resolveReceiverCallLocation(token: string, callId: string, clientAddress: string): Promise<StaffLocation> {
    if (!/^\d{1,20}$/.test(callId) || isIP(clientAddress) === 0) {
      throw new AuthError(400, 'INVALID_REQUEST', 'Invalid Inline call link.');
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const url = new URL(`api/calling-app/receiver-call/${encodeURIComponent(callId)}`, this.baseUrl);
      url.searchParams.set('clientAddress', clientAddress);
      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
      });
      const raw = await response.text();
      if (raw.length > 1_000_000) throw new Error('oversized');
      const reply = apiReply.parse(JSON.parse(raw));
      if (!response.ok || reply.code !== 200) {
        const status = response.status === 401 ? 401 : response.status === 403 ? 403 : response.status === 404 ? 404 : response.status === 422 ? 400 : 502;
        throw new AuthError(status, 'RECEIVER_CALL_UNAVAILABLE', reply.message ?? 'This Inline call is unavailable at this workstation.');
      }
      return z.object({ locationId: z.string().min(1), locationName: z.string().min(1) }).parse(reply.data);
    } catch (failure) {
      if (failure instanceof AuthError) throw failure;
      throw new AuthError(502, 'LARAVEL_UNAVAILABLE', 'Admin could not verify this Inline call. Try again.');
    } finally { clearTimeout(timeout); }
  }

  keepForChallenge(challengeId: string, principal: PasswordPrincipal, token: string, binding: string, expiresAt: number, adminUserId: string, revokeUpstream = true, validatedCall?: ValidatedReceiverCall) {
    this.prune();
    this.pending.set(challengeId, { userId: principal.userId, adminUserId, token, bindingHash: digest(binding), expiresAt, revokeUpstream, ...(validatedCall ? { validatedCall } : {}) });
  }
  hasChallenge(challengeId: string) { return this.pending.has(challengeId); }
  async assertChallengeActive(challengeId: string) {
    const item = this.pending.get(challengeId);
    if (!item || item.expiresAt <= Date.now()) throw new AuthError(401, 'INVALID_CHALLENGE', 'Inline Panel verification expired. Start again.');
    try {
      const verified = await this.verifySessionToken(item.token);
      if (verified.principal.userId !== item.userId) throw new AuthError(403, 'FORBIDDEN', 'Inline Panel identity changed.');
    } catch (failure) {
      if (failure instanceof AuthError && ['INVALID_CREDENTIALS', 'FORBIDDEN'].includes(failure.code)) {
        this.pending.delete(challengeId);
        if (item.revokeUpstream) void this.revokeUpstream(item.token);
        throw new AuthError(401, 'UNAUTHENTICATED', 'Inline Panel session expired or was revoked. Sign in again.');
      }
      throw failure;
    }
  }
  complete(challengeId: string, sessionToken: string, identity: Identity) {
    const item = this.pending.get(challengeId);
    this.pending.delete(challengeId);
    if (!item || item.expiresAt <= Date.now() || item.userId !== identity.userId || identity.role !== 'RECEIVER') throw new AuthError(401, 'INVALID_CHALLENGE', 'Laravel staff verification expired. Sign in again.');
    this.sessions.set(digest(sessionToken), {
      userId: identity.userId, adminUserId: item.adminUserId, token: item.token,
      expiresAt: identity.expiresAt, revokeUpstream: item.revokeUpstream,
      ...(item.validatedCall ? { validatedCall: item.validatedCall } : {}),
    });
  }
  adminUserIdForSession(sessionToken: string): string | undefined {
    this.prune();
    return this.sessions.get(digest(sessionToken))?.adminUserId;
  }
  async resolveCallLocationForSession(sessionToken: string): Promise<StaffLocation | undefined> {
    this.prune();
    const session = this.sessions.get(digest(sessionToken));
    if (!session?.validatedCall) return undefined;
    return this.resolveReceiverCallLocation(session.token, session.validatedCall.callId, session.validatedCall.clientAddress);
  }
  async resolveCallLocationForCandidate(sessionToken: string, callId: string, clientAddress: string): Promise<StaffLocation> {
    this.prune();
    const session = this.sessions.get(digest(sessionToken));
    if (!session) {
      throw new AuthError(401, 'UNAUTHENTICATED', 'Inline Panel receiver session is unavailable. Sign in again.');
    }
    return this.resolveReceiverCallLocation(session.token, callId, clientAddress);
  }
  async assertSessionActive(sessionToken: string, identity: Identity) {
    this.prune();
    const key = digest(sessionToken);
    const session = this.sessions.get(key);
    if (!session || session.userId !== identity.userId || identity.role !== 'RECEIVER') {
      throw new AuthError(401, 'UNAUTHENTICATED', 'Inline Panel session expired. Sign in again.');
    }
    try {
      const verified = await this.verifySessionToken(session.token);
      if (verified.principal.userId !== identity.userId) throw new AuthError(403, 'FORBIDDEN', 'Inline Panel identity changed.');
    } catch (failure) {
      this.sessions.delete(key);
      if (failure instanceof AuthError && ['INVALID_CREDENTIALS', 'FORBIDDEN'].includes(failure.code)) {
        throw new AuthError(401, 'UNAUTHENTICATED', 'Inline Panel session expired or was revoked. Sign in again.');
      }
      throw failure;
    }
  }
  cancelBinding(binding: string) { const hash = digest(binding); for (const [id, item] of this.pending) if (item.bindingHash === hash) { this.pending.delete(id); if (item.revokeUpstream) void this.revokeUpstream(item.token); } }
  discard(token: string) { void this.revokeUpstream(token); }
  async revoke(sessionToken: string) {
    const key = digest(sessionToken); const session = this.sessions.get(key); this.sessions.delete(key);
    if (!session) return;
    if (session.revokeUpstream) await this.revokeUpstream(session.token);
  }
  prune() {
    const now = Date.now();
    for (const [id, item] of this.pending) if (item.expiresAt <= now) { this.pending.delete(id); if (item.revokeUpstream) void this.revokeUpstream(item.token); }
    for (const [id, item] of this.sessions) if (item.expiresAt <= now) { this.sessions.delete(id); if (item.revokeUpstream) void this.revokeUpstream(item.token); }
  }
}
