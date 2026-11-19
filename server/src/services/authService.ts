import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Identity } from '@calling-app/contracts';
import type { LoginChallenge } from '@calling-app/contracts/auth';
import type { PasswordIdentityProvider, PasswordPrincipal } from '../integration/passwordIdentityProvider.js';
import type { OtpEmailSender } from './emailOtpSender.js';
import { AuthError } from './authError.js';
import { AuthRateLimiter } from '../middleware/authRateLimiter.js';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
interface Challenge {
  principal: PasswordPrincipal; bindingHash: string; codeHash: Buffer;
  expiresAt: number; resendAfter: number; attempts: number; resends: number; sending: boolean;
}
interface Session { identity: Identity; idleUntil: number }
export interface AuthPolicy { otpTtlSeconds: number; sessionTtlSeconds: number; sessionIdleSeconds: number }
export type AuthAudit = (event: string, userId?: string) => void;
export class AuthService {
  private readonly challenges = new Map<string, Challenge>();
  private readonly sessions = new Map<string, Session>();
  private readonly otpKey = randomBytes(32);
  private readonly limits: AuthRateLimiter;
  private loginsInProgress = 0;
  constructor(
    private readonly provider: PasswordIdentityProvider,
    private readonly sender: OtpEmailSender,
    private readonly policy: AuthPolicy,
    private readonly audit: AuthAudit = () => {},
    private readonly now: () => number = Date.now,
  ) { this.limits = new AuthRateLimiter(now); }
  prune() {
    for (const [key, item] of this.challenges) if (item.expiresAt <= this.now()) this.deleteChallenge(key);
    for (const [key, session] of this.sessions) if (session.identity.expiresAt <= this.now() || session.idleUntil <= this.now()) this.sessions.delete(key);
    this.limits.prune();
    this.sender.prune?.();
  }
  private deleteChallenge(id: string) { this.challenges.delete(id); this.sender.removeCode?.(id); }
  close() { this.sender.close?.(); }
  private hashCode(id: string, code: string) {
    return createHmac('sha256', this.otpKey).update(id + ':' + code).digest();
  }
  private challengeView(id: string, item: Challenge): LoginChallenge {
    const [name, domain] = item.principal.email.split('@');
    return { challengeId: id, maskedEmail: name?.slice(0, 1) + '***@' + domain, expiresAt: item.expiresAt, resendAfter: item.resendAfter };
  }
  private boundChallenge(id: string, binding: string): Challenge {
    this.prune();
    const item = this.challenges.get(id);
    if (!item || !binding || item.bindingHash !== digest(binding)) {
      throw new AuthError(401, 'INVALID_CHALLENGE', 'Verification expired or invalid. Sign in again.');
    }
    return item;
  }
  validateChallenge(id: string, binding: string) { this.boundChallenge(id, binding); }
  async login(email: string, password: string, ip: string, previousBinding?: string, allowedRoles?: readonly Identity['role'][]) {
    this.prune();
    this.limits.consume('login-ip:' + ip, 20, 15 * 60000);
    this.limits.consume('login-account:' + email, 8, 15 * 60000);
    if (this.loginsInProgress >= 4 || this.challenges.size >= 1000) throw new AuthError(429, 'RATE_LIMITED', 'Too many requests. Try again later.');
    this.loginsInProgress++;
    let principal: PasswordPrincipal | null;
    try {
      principal = await this.provider.verifyPassword(email, password);
    } catch {
      throw new AuthError(503, 'AUTH_UNAVAILABLE', 'Sign-in is temporarily unavailable.');
    } finally { this.loginsInProgress--; }
    if (!principal || (allowedRoles && !allowedRoles.includes(principal.role))) {
      this.audit('auth.password_rejected');
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }
    if (this.challenges.size >= 1000) throw new AuthError(429, 'RATE_LIMITED', 'Too many requests. Try again later.');
    if (previousBinding) this.cancel(previousBinding);
    const id = randomUUID();
    const binding = randomBytes(32).toString('base64url');
    const code = randomInt(0, 1000000).toString().padStart(6, '0');
    const item: Challenge = {
      principal, bindingHash: digest(binding), codeHash: this.hashCode(id, code),
      expiresAt: this.now() + this.policy.otpTtlSeconds * 1000,
      resendAfter: this.now() + 60000, attempts: 0, resends: 0, sending: true,
    };
    this.challenges.set(id, item);
    try { await this.sender.sendCode(principal.email, code, this.policy.otpTtlSeconds, { challengeId: id, expiresAt: item.expiresAt }); }
    catch {
      this.deleteChallenge(id);
      this.audit('auth.email_failed', principal.userId);
      throw new AuthError(503, 'EMAIL_UNAVAILABLE', 'The verification email could not be sent. Try signing in again.');
    }
    item.sending = false;
    // Delivery delay never extends a challenge's absolute lifetime.
    if (item.expiresAt <= this.now()) {
      this.deleteChallenge(id);
      throw new AuthError(401, 'INVALID_CHALLENGE', 'Verification expired. Sign in again.');
    }
    this.audit('auth.code_sent', principal.userId);
    return { challenge: this.challengeView(id, item), binding };
  }
  async beginVerification(principal: PasswordPrincipal, ip: string, previousBinding?: string) {
    this.prune();
    this.limits.consume('login-ip:' + ip, 20, 15 * 60000);
    this.limits.consume('login-account:' + principal.email, 8, 15 * 60000);
    if (this.challenges.size >= 1000) throw new AuthError(429, 'RATE_LIMITED', 'Too many requests. Try again later.');
    if (previousBinding) this.cancel(previousBinding);
    const id = randomUUID(); const binding = randomBytes(32).toString('base64url');
    const code = randomInt(0, 1000000).toString().padStart(6, '0');
    const item: Challenge = { principal, bindingHash: digest(binding), codeHash: this.hashCode(id, code), expiresAt: this.now() + this.policy.otpTtlSeconds * 1000, resendAfter: this.now() + 60000, attempts: 0, resends: 0, sending: true };
    this.challenges.set(id, item);
    try { await this.sender.sendCode(principal.email, code, this.policy.otpTtlSeconds, { challengeId: id, expiresAt: item.expiresAt }); }
    catch { this.deleteChallenge(id); this.audit('auth.email_failed', principal.userId); throw new AuthError(503, 'EMAIL_UNAVAILABLE', 'The verification email could not be sent. Try signing in again.'); }
    item.sending = false;
    if (item.expiresAt <= this.now()) { this.deleteChallenge(id); throw new AuthError(401, 'INVALID_CHALLENGE', 'Verification expired. Sign in again.'); }
    this.audit('auth.code_sent', principal.userId);
    return { challenge: this.challengeView(id, item), binding };
  }
  async resend(id: string, binding: string, ip: string) {
    this.limits.consume('resend-ip:' + ip, 10, 15 * 60000);
    const item = this.boundChallenge(id, binding);
    if (item.sending || item.resendAfter > this.now() || item.resends >= 3) throw new AuthError(429, 'RESEND_LIMIT', 'Please wait before requesting another code.');
    item.resends++;
    item.sending = true;
    item.resendAfter = this.now() + 60000;
    let code: string;
    do { code = randomInt(0, 1000000).toString().padStart(6, '0'); }
    while (timingSafeEqual(item.codeHash, this.hashCode(id, code)));
    item.codeHash = this.hashCode(id, code);
    try { await this.sender.sendCode(item.principal.email, code, Math.max(1, Math.floor((item.expiresAt - this.now()) / 1000)), { challengeId: id, expiresAt: item.expiresAt }); }
    catch {
      this.deleteChallenge(id);
      this.audit('auth.email_failed', item.principal.userId);
      throw new AuthError(503, 'EMAIL_UNAVAILABLE', 'The verification email could not be sent. Sign in again.');
    } finally { item.sending = false; }
    // A concurrent cancellation must not reactivate the challenge.
    this.boundChallenge(id, binding);
    this.audit('auth.code_resent', item.principal.userId);
    return this.challengeView(id, item);
  }
  verify(id: string, binding: string, code: string, ip: string, previousSession?: string) {
    this.limits.consume('verify-ip:' + ip, 30, 15 * 60000);
    const item = this.boundChallenge(id, binding);
    if (item.sending) throw new AuthError(409, 'EMAIL_PENDING', 'Wait for the verification email.');
    item.attempts++;
    if (!timingSafeEqual(item.codeHash, this.hashCode(id, code)) || (this.sender.verifyCode && !this.sender.verifyCode(id, code))) {
      if (item.attempts >= 5) this.deleteChallenge(id);
      this.audit('auth.code_rejected', item.principal.userId);
      throw new AuthError(401, 'INVALID_CODE', 'Code is incorrect or expired.');
    }
    // Consume synchronously before issuing a session: no OTP replay or double admission.
    this.deleteChallenge(id);
    if (this.sessions.size >= 5000) throw new AuthError(503, 'AUTH_UNAVAILABLE', 'Sign-in is temporarily unavailable.');
    if (previousSession) this.logout(previousSession);
    // Bound session accumulation for an individual identity.
    for (const [key, session] of this.sessions) if (session.identity.userId === item.principal.userId) this.sessions.delete(key);
    const token = randomBytes(32).toString('base64url');
    const { userId, displayName, role, authorizedReceiverIds, assignedReceiverId } = item.principal;
    const identity: Identity = {
      userId, displayName, role, authorizedReceiverIds: [...authorizedReceiverIds],
      ...(assignedReceiverId ? { assignedReceiverId } : {}),
      expiresAt: this.now() + this.policy.sessionTtlSeconds * 1000,
    };
    this.sessions.set(digest(token), { identity, idleUntil: this.now() + this.policy.sessionIdleSeconds * 1000 });
    this.audit('auth.login_success', identity.userId);
    return { token, identity };
  }
  issueVerifiedIdentity(principal: PasswordPrincipal, previousSession?: string) {
    this.prune();
    if (principal.role !== 'CALLER' || this.sessions.size >= 5000) throw new AuthError(503, 'AUTH_UNAVAILABLE', 'Sign-in is temporarily unavailable.');
    if (previousSession) this.logout(previousSession);
    for (const [key, session] of this.sessions) if (session.identity.userId === principal.userId) this.sessions.delete(key);
    const token = randomBytes(32).toString('base64url');
    const identity: Identity = { userId: principal.userId, displayName: principal.displayName, role: principal.role, authorizedReceiverIds: [...principal.authorizedReceiverIds], expiresAt: this.now() + this.policy.sessionTtlSeconds * 1000 };
    this.sessions.set(digest(token), { identity, idleUntil: this.now() + this.policy.sessionIdleSeconds * 1000 });
    this.audit('auth.airline_login_success', identity.userId);
    return { token, identity };
  }
  authenticate(token: string, touch = true): Identity {
    this.prune();
    const session = this.sessions.get(digest(token));
    if (!session) throw new AuthError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    if (touch) session.idleUntil = this.now() + this.policy.sessionIdleSeconds * 1000;
    return { ...session.identity, authorizedReceiverIds: [...session.identity.authorizedReceiverIds] };
  }
  cancel(binding: string) {
    const hashed = digest(binding);
    for (const [id, item] of this.challenges) if (item.bindingHash === hashed) this.deleteChallenge(id);
  }
  logout(token: string) {
    const session = this.sessions.get(digest(token));
    this.sessions.delete(digest(token));
    if (session) this.audit('auth.logout', session.identity.userId);
  }
  revokeUser(userId: string) {
    for (const [key, session] of this.sessions) if (session.identity.userId === userId) this.sessions.delete(key);
    for (const [id, challenge] of this.challenges) if (challenge.principal.userId === userId) this.deleteChallenge(id);
  }
}
