import { Router } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { z } from 'zod';
import { loginSchema, verifyOtpSchema, challengeRequestSchema } from '@calling-app/contracts/auth';
import type { AuthService } from '../services/authService.js';
import { AuthError } from '../services/authError.js';
import { cookieValue } from '../middleware/authCookies.js';
import { AuthRateLimiter } from '../middleware/authRateLimiter.js';
interface InlineHandoff {
  principal: import('../integration/passwordIdentityProvider.js').PasswordPrincipal;
  token: string;
  adminUserId: string;
  clientAddress?: string;
  callId?: string;
  sourceAddress: string;
  expiresAt: number;
}
const handoffDigest = (token: string) => createHash('sha256').update(token).digest('hex');
const handoffTtlMs = 60_000;
const maxPendingHandoffs = 2048;
export interface AuthRoutesOptions {
  routingDirectory?: import('../services/callManager.js').LocationDirectory;
  trustedProxyIps?: readonly string[];
  adminDirectory?: import('../services/adminDirectory.js').AdminDirectory;
  adminAudit?: (action: string, actorId: string, targetId: string | undefined, requestId: string) => void;
  mediaConfiguration?: (call: import('@calling-app/contracts').CallSession, identity: import('@calling-app/contracts').Identity) => unknown;
  localCodePreview?: (challengeId: string) => string | undefined;
  service?: AuthService;
  staff?: import('../services/laravelStaffApi.js').LaravelStaffApi;
  coordinator?: import('../services/adminApiCoordinator.js').AdminApiCoordinator;
  clusterSecret?: string;
  allowedOrigins: readonly string[];
  secureCookies: boolean;
  otpTtlSeconds: number;
  sessionTtlSeconds: number;
  emailDelivery: 'database' | 'mailtrap' | 'smtp' | 'unconfigured';
  airline?: { api: import('../services/airlineApi.js').AirlineApi };
}
export function authRoutes(options: AuthRoutesOptions) {
  const router = Router();
  const airlineLimits = new AuthRateLimiter();
  const handoffs = new Map<string, InlineHandoff>();
  const cookieOptions = { httpOnly: true, secure: options.secureCookies, sameSite: 'strict' as const, path: '/' };
  const pruneHandoffs = () => {
    const now = Date.now();
    for (const [digest, handoff] of handoffs) if (handoff.expiresAt <= now) handoffs.delete(digest);
  };
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  router.get('/status', (_req, res) => {
    res.json({ enabled: Boolean(options.service), emailDelivery: options.emailDelivery, airlineEnabled: Boolean(options.airline), staffEnabled: Boolean(options.staff) });
  });
  router.use((req, _res, next) => {
    if (req.method !== 'GET' && (!req.headers.origin || !options.allowedOrigins.includes(req.headers.origin) || req.get('X-Calling-App-Request') !== '1' || !req.is('application/json'))) {
      return next(new AuthError(403, 'INVALID_ORIGIN', 'Request origin is not permitted.'));
    }
    next();
  });
  router.use((_req, _res, next) => {
    if (!options.service) return next(new AuthError(503, 'AUTH_NOT_CONFIGURED', 'Sign-in is not configured. Contact your administrator.'));
    next();
  });
  const service = () => {
    if (!options.service) throw new AuthError(503, 'AUTH_NOT_CONFIGURED', 'Sign-in is not configured.');
    return options.service;
  };
  router.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) throw new AuthError(400, 'INVALID_REQUEST', 'Enter a valid email and password.');
    const result = await service().login(parsed.data.email, parsed.data.password, req.ip ?? 'unknown', cookieValue(req.headers.cookie, 'calling_app_challenge'), ['CALLER', 'RECEIVER']);
    res.cookie('calling_app_challenge', result.binding, { ...cookieOptions, maxAge: options.otpTtlSeconds * 1000 });
    const developmentCode = options.localCodePreview?.(result.challenge.challengeId);
    res.status(202).json({ ...result.challenge, ...(developmentCode ? { developmentCode } : {}) });
  });
  router.post('/airline/login', async (req, res) => {
    if (!options.airline) throw new AuthError(503, 'AIRLINE_UNAVAILABLE', 'Airline Panel sign-in is not configured.');
    const body = z.object({ username: z.string().trim().min(1).max(100), password: z.string().min(1).max(128) }).safeParse(req.body);
    if (!body.success) throw new AuthError(400, 'INVALID_REQUEST', 'Enter a valid Airline Panel username and password.');
    airlineLimits.consume('airline-login-ip:' + (req.ip ?? 'unknown'), 15, 15 * 60000);
    airlineLimits.consume('airline-login-account:' + body.data.username.toLowerCase(), 8, 15 * 60000);
    // Airline login first yields its account ID; mapping is confirmed during OTP verification.
    const result = await options.airline.api.start(body.data.username, body.data.password, cookieValue(req.headers.cookie, 'calling_app_challenge'));
    res.cookie('calling_app_challenge', result.binding, { ...cookieOptions, maxAge: options.otpTtlSeconds * 1000 });
    res.status(202).json(result.challenge);
  });
  router.post('/staff/login', async (req, res) => {
    if (!options.staff) throw new AuthError(503, 'STAFF_UNAVAILABLE', 'Laravel staff sign-in is not configured.');
    const body = z.object({
      username: z.string().trim().min(1).max(100),
      password: z.string().min(1).max(128),
      callId: z.string().regex(/^\d{1,20}$/).optional(),
    }).safeParse(req.body);
    if (!body.success) throw new AuthError(400, 'INVALID_REQUEST', 'Enter a valid Laravel staff username and password.');
    airlineLimits.consume('staff-login-ip:' + (req.ip ?? 'unknown'), 15, 15 * 60000);
    airlineLimits.consume('staff-login-account:' + body.data.username.toLowerCase(), 8, 15 * 60000);
    const priorBinding = cookieValue(req.headers.cookie, 'calling_app_challenge');
    options.staff.cancelBinding(priorBinding);
    const verified = await options.staff.verifyPassword(body.data.username, body.data.password);
    let result: Awaited<ReturnType<AuthService['beginVerification']>>;
    try { result = await service().beginVerification(verified.principal, req.ip ?? 'unknown', priorBinding); }
    catch (error) { options.staff.discard(verified.token); throw error; }
    options.staff.keepForChallenge(result.challenge.challengeId, verified.principal, verified.token, result.binding, result.challenge.expiresAt, verified.adminUserId);
    res.cookie('calling_app_challenge', result.binding, { ...cookieOptions, maxAge: options.otpTtlSeconds * 1000 });
    const developmentCode = options.localCodePreview?.(result.challenge.challengeId);
    res.status(202).json({ ...result.challenge, ...(developmentCode ? { developmentCode } : {}) });
  });
  router.post('/staff/handoff', async (req, res) => {
    if (!options.staff) throw new AuthError(503, 'STAFF_UNAVAILABLE', 'Inline receiver sign-in is not configured.');
    const body = z.object({
      callId: z.string().regex(/^\d{1,20}$/).optional(),
      clientAddress: z.string().min(1).max(45).optional(),
    }).refine(value => Boolean(value.callId) === Boolean(value.clientAddress)).safeParse(req.body);
    if (!body.success) throw new AuthError(400, 'INVALID_REQUEST', 'Invalid Inline receiver handoff.');
    const authorization = req.get('Authorization') ?? '';
    const match = /^Bearer ([^\s]+)$/.exec(authorization);
    if (!match) throw new AuthError(401, 'INVALID_CREDENTIALS', 'Inline Panel session is missing. Sign in again.');
    airlineLimits.consume('inline-handoff-ip:' + (req.ip ?? 'unknown'), 15, 15 * 60000);
    const sourceAddress = req.ip ?? 'unknown';
    if (isIP(sourceAddress) === 0) throw new AuthError(503, 'CLIENT_ADDRESS_UNAVAILABLE', 'The receiver handoff source address could not be verified.');
    const verified = await options.staff.verifySessionToken(match[1]!);
    airlineLimits.consume('inline-handoff-account:' + verified.principal.userId, 8, 15 * 60000);
    if (body.data.callId && body.data.clientAddress) {
      await options.staff.resolveReceiverCallLocation(match[1]!, body.data.callId, body.data.clientAddress);
    }
    pruneHandoffs();
    if (handoffs.size >= maxPendingHandoffs) throw new AuthError(429, 'RATE_LIMITED', 'Too many receiver handoffs. Try again later.');
    const handoffToken = randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + handoffTtlMs;
    handoffs.set(handoffDigest(handoffToken), {
      principal: verified.principal,
      token: match[1]!,
      adminUserId: verified.adminUserId,
      ...(body.data.callId && body.data.clientAddress ? {
        callId: body.data.callId,
        clientAddress: body.data.clientAddress,
      } : {}),
      sourceAddress,
      expiresAt,
    });
    res.status(201).json({ handoffToken, expiresAt });
  });
  router.post('/staff/handoff/session', async (req, res) => {
    if (!options.staff) throw new AuthError(503, 'STAFF_UNAVAILABLE', 'Inline receiver sign-in is not configured.');
    const body = z.object({ handoffToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).safeParse(req.body);
    if (!body.success) throw new AuthError(400, 'INVALID_REQUEST', 'Invalid Inline receiver handoff.');
    airlineLimits.consume('inline-session-ip:' + (req.ip ?? 'unknown'), 15, 15 * 60000);
    pruneHandoffs();
    const key = handoffDigest(body.data.handoffToken);
    const handoff = handoffs.get(key);
    if (!handoff) throw new AuthError(401, 'INVALID_CREDENTIALS', 'Inline receiver handoff expired or was already used. Retry from the Inline panel.');
    handoffs.delete(key);
    if (handoff.sourceAddress !== (req.ip ?? 'unknown')) {
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Inline receiver handoff does not match this browser. Retry from the Inline panel.');
    }
    const priorBinding = cookieValue(req.headers.cookie, 'calling_app_challenge');
    options.staff.cancelBinding(priorBinding);
    const result = await service().beginVerification(handoff.principal, req.ip ?? 'unknown', priorBinding);
    options.staff.keepForChallenge(
      result.challenge.challengeId, handoff.principal, handoff.token, result.binding,
      result.challenge.expiresAt, handoff.adminUserId, false,
      handoff.callId && handoff.clientAddress ? { callId: handoff.callId, clientAddress: handoff.clientAddress } : undefined,
    );
    res.cookie('calling_app_challenge', result.binding, { ...cookieOptions, maxAge: options.otpTtlSeconds * 1000 });
    const developmentCode = options.localCodePreview?.(result.challenge.challengeId);
    res.status(202).json({ ...result.challenge, ...(developmentCode ? { developmentCode } : {}) });
  });
  router.post('/staff/session', async (req, res) => {
    if (!options.staff) throw new AuthError(503, 'STAFF_UNAVAILABLE', 'Inline receiver sign-in is not configured.');
    const body = z.object({ callId: z.string().regex(/^\d{1,20}$/).optional() }).safeParse(req.body);
    if (!body.success) throw new AuthError(400, 'INVALID_REQUEST', 'Invalid Inline call link.');
    const authorization = req.get('Authorization') ?? '';
    const match = /^Bearer ([^\s]{20,8192})$/.exec(authorization);
    if (!match) throw new AuthError(401, 'INVALID_CREDENTIALS', 'Inline Panel session is missing. Sign in again.');
    airlineLimits.consume('inline-session-ip:' + (req.ip ?? 'unknown'), 15, 15 * 60000);
    const priorBinding = cookieValue(req.headers.cookie, 'calling_app_challenge');
    options.staff.cancelBinding(priorBinding);
    const verified = await options.staff.verifySessionToken(match[1]!);
    airlineLimits.consume('inline-session-account:' + verified.principal.userId, 8, 15 * 60000);
    const result = await service().beginVerification(verified.principal, req.ip ?? 'unknown', priorBinding);
    options.staff.keepForChallenge(result.challenge.challengeId, verified.principal, match[1]!, result.binding, result.challenge.expiresAt, verified.adminUserId, false);
    res.cookie('calling_app_challenge', result.binding, { ...cookieOptions, maxAge: options.otpTtlSeconds * 1000 });
    const developmentCode = options.localCodePreview?.(result.challenge.challengeId);
    res.status(202).json({ ...result.challenge, ...(developmentCode ? { developmentCode } : {}) });
  });
  router.post('/airline/verify', async (req, res) => {
    if (!options.airline) throw new AuthError(503, 'AIRLINE_UNAVAILABLE', 'Airline Panel sign-in is not configured.');
    const body = z.object({ challengeId: z.uuid(), code: z.string().regex(/^\d{4}$/) }).safeParse(req.body);
    if (!body.success) throw new AuthError(400, 'INVALID_REQUEST', 'Enter the four-digit Airline Panel code.');
    const verified = await options.airline.api.verify(body.data.challengeId, cookieValue(req.headers.cookie, 'calling_app_challenge'), body.data.code);
    const principal: import('../integration/passwordIdentityProvider.js').PasswordPrincipal = {
      userId: 'airline-' + verified.airlineUserId,
      displayName: verified.airlineUsername,
      role: 'CALLER',
      authorizedReceiverIds: [],
      email: verified.airlineUserId + '@airline.invalid',
    };
    const result = service().issueVerifiedIdentity(principal, cookieValue(req.headers.cookie, 'calling_app_session'));
    options.airline.api.attach(result.token, principal.userId, verified.upstreamToken, options.sessionTtlSeconds);
    res.clearCookie('calling_app_challenge', cookieOptions);
    res.cookie('calling_app_session', result.token, { ...cookieOptions, maxAge: options.sessionTtlSeconds * 1000 });
    res.json(result.identity);
  });
  router.post('/airline/resend', async (req, res) => {
    if (!options.airline) throw new AuthError(503, 'AIRLINE_UNAVAILABLE', 'Airline Panel sign-in is not configured.');
    const body = challengeRequestSchema.safeParse(req.body); if (!body.success) throw new AuthError(400, 'INVALID_REQUEST', 'Invalid verification request.');
    res.json(await options.airline.api.resend(body.data.challengeId, cookieValue(req.headers.cookie, 'calling_app_challenge')));
  });
  router.post('/verify', async (req, res) => {
    const parsed = verifyOtpSchema.safeParse(req.body);
    if (!parsed.success) throw new AuthError(400, 'INVALID_REQUEST', 'Enter the six-digit verification code.');
    const binding = cookieValue(req.headers.cookie, 'calling_app_challenge');
    service().validateChallenge(parsed.data.challengeId, binding);
    if (options.staff?.hasChallenge(parsed.data.challengeId)) {
      try { await options.staff.assertChallengeActive(parsed.data.challengeId); }
      catch (failure) {
        if (failure instanceof AuthError && failure.code === 'UNAUTHENTICATED') {
          service().cancel(binding);
          options.staff.cancelBinding(binding);
          res.clearCookie('calling_app_challenge', cookieOptions);
        }
        throw failure;
      }
    }
    const result = service().verify(parsed.data.challengeId, binding, parsed.data.code, req.ip ?? 'unknown', cookieValue(req.headers.cookie, 'calling_app_session'));
    if (options.staff?.hasChallenge(parsed.data.challengeId)) options.staff.complete(parsed.data.challengeId, result.token, result.identity);
    res.clearCookie('calling_app_challenge', cookieOptions);
    res.cookie('calling_app_session', result.token, { ...cookieOptions, maxAge: options.sessionTtlSeconds * 1000 });
    res.json(result.identity);
  });
  router.post('/resend', async (req, res) => {
    const parsed = challengeRequestSchema.safeParse(req.body);
    if (!parsed.success) throw new AuthError(400, 'INVALID_REQUEST', 'Invalid verification request.');
    const challenge = await service().resend(parsed.data.challengeId, cookieValue(req.headers.cookie, 'calling_app_challenge'), req.ip ?? 'unknown');
    const developmentCode = options.localCodePreview?.(challenge.challengeId);
    res.json({ ...challenge, ...(developmentCode ? { developmentCode } : {}) });
  });
  router.post('/cancel', (req, res) => {
    service().cancel(cookieValue(req.headers.cookie, 'calling_app_challenge'));
    options.airline?.api.cancel(cookieValue(req.headers.cookie, 'calling_app_challenge'));
    options.staff?.cancelBinding(cookieValue(req.headers.cookie, 'calling_app_challenge'));
    res.clearCookie('calling_app_challenge', cookieOptions);
    res.status(204).end();
  });
  router.get('/me', (req, res) => {
    res.json(service().authenticate(cookieValue(req.headers.cookie, 'calling_app_session')));
  });
  router.post('/logout', async (req, res) => {
    options.airline?.api.revoke(cookieValue(req.headers.cookie, 'calling_app_session'));
    await options.staff?.revoke(cookieValue(req.headers.cookie, 'calling_app_session'));
    service().logout(cookieValue(req.headers.cookie, 'calling_app_session'));
    service().cancel(cookieValue(req.headers.cookie, 'calling_app_challenge'));
    res.clearCookie('calling_app_session', cookieOptions);
    res.clearCookie('calling_app_challenge', cookieOptions);
    res.status(204).end();
  });
  return router;
}
