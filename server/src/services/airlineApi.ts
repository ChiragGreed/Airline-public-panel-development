import { createCipheriv, createDecipheriv, randomBytes, randomUUID, createHash } from 'node:crypto';
import { z } from 'zod';
import { AuthError } from './authError.js';

const envelope = z.strictObject({ iv: z.string(), payload: z.string() });
const apiReply = z.object({ code: z.number().optional(), message: z.string().optional(), data: z.unknown().optional() });
const airlineCallResult = z.object({
  bagtag: z.union([z.string(), z.number()]),
  formSaved: z.literal(true),
  callId: z.union([z.string(), z.number()]).optional(),
  notificationCreated: z.boolean().optional(),
});
const loginData = z.object({ inputUserId: z.union([z.string(), z.number()]) });
const verifiedData = z.object({ user: z.object({ id: z.union([z.string(), z.number()]), userId: z.string().optional() }), token: z.string().min(20).max(8192) });
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export interface AirlineSession { mappedUserId: string; upstreamToken: string; expiresAt: number }
interface Challenge { id: string; bindingHash: string; airlineUserId: string; expiresAt: number; resendAt: number; attempts: number; resends: number; pending: boolean }

export class AirlineApi {
  private readonly challenges = new Map<string, Challenge>();
  private readonly sessions = new Map<string, AirlineSession>();
  private readonly scannedLocations = new Map<string, { locationId: string; locationName: string; expiresAt: number }>();
  private readonly baseUrl: string;
  constructor(baseUrl: string, private readonly key: string) {
    this.baseUrl = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
    if (new URL(baseUrl).protocol !== 'https:' && process.env.NODE_ENV !== 'development') throw new Error('Airline API must use HTTPS');
    if (Buffer.byteLength(key, 'utf8') !== 32) throw new Error('Airline API encryption key must be 32 bytes');
  }
  private encrypt(value: unknown) {
    const iv = randomBytes(16); const cipher = createCipheriv('aes-256-cbc', Buffer.from(this.key), iv);
    const payload = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
    return { iv: iv.toString('base64'), payload: payload.toString('base64') };
  }
  private async request<T>(path: string, body: unknown, token?: string, encrypted = true): Promise<T> {
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(new URL(path, this.baseUrl), { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(encrypted ? this.encrypt(body) : body) });
      const raw = await response.text();
      if (!response.ok || raw.length > 1_000_000) throw new AuthError(502, 'AIRLINE_UNAVAILABLE', 'Airline Panel could not complete the request. Try again.');
      if (!encrypted) {
        const reply = apiReply.parse(JSON.parse(raw));
        if (reply.code !== 200 && reply.code !== 0) throw new AuthError(422, 'BAGTAG_NOT_AVAILABLE', reply.message ?? 'No eligible baggage record was found.');
        return reply.data as T;
      }
      const parsed = envelope.safeParse(JSON.parse(raw)); if (!parsed.success) throw new Error('upstream');
      const decipher = createDecipheriv('aes-256-cbc', Buffer.from(this.key), Buffer.from(parsed.data.iv, 'base64'));
      const plain = Buffer.concat([decipher.update(Buffer.from(parsed.data.payload, 'base64')), decipher.final()]).toString('utf8');
      const reply = apiReply.parse(JSON.parse(plain));
      if (reply.code !== 200 && reply.code !== 0) throw new AuthError(401, 'INVALID_CREDENTIALS', 'Airline Panel credentials or verification code were not accepted.');
      return reply.data as T;
    } catch (failure) { if (failure instanceof AuthError) throw failure; throw new AuthError(502, 'AIRLINE_UNAVAILABLE', 'Airline Panel could not complete the request. Try again.'); }
    finally { clearTimeout(timeout); }
  }
  async start(username: string, password: string, priorBinding?: string) {
    this.prune();
    if (this.challenges.size >= 1000) throw new AuthError(429, 'RATE_LIMITED', 'Too many verification requests. Try again later.');
    if (priorBinding) this.cancel(priorBinding);
    const data = loginData.parse(await this.request('airline/login', { usrnme: username, paswrd: password }));
    const id = randomUUID(); const binding = randomBytes(32).toString('base64url'); const now = Date.now();
    this.challenges.set(id, { id, bindingHash: digest(binding), airlineUserId: String(data.inputUserId), expiresAt: now + 300000, resendAt: now + 60000, attempts: 0, resends: 0, pending: false });
    return { challenge: { challengeId: id, maskedEmail: 'registered Airline Panel email', expiresAt: now + 300000, resendAfter: now + 60000 }, binding };
  }
  private challenge(id: string, binding: string) {
    const item = this.challenges.get(id); if (!item || item.expiresAt <= Date.now() || !binding || item.bindingHash !== digest(binding)) throw new AuthError(401, 'INVALID_CHALLENGE', 'Verification expired or invalid. Sign in again.'); return item;
  }
  async verify(id: string, binding: string, code: string) {
    const item = this.challenge(id, binding); if (!/^\d{4}$/.test(code)) throw new AuthError(400, 'INVALID_REQUEST', 'Enter the four-digit Airline Panel code.');
    if (item.pending) throw new AuthError(409, 'EMAIL_PENDING', 'Wait for the verification request.'); item.pending = true;
    try {
      const data = verifiedData.parse(await this.request('airline/validateLoginOtp', { loggedUserId: item.airlineUserId, otpValue: code }));
      if (String(data.user.id) !== item.airlineUserId) throw new Error('mapping');
      this.challenges.delete(id);
      return { airlineUserId: item.airlineUserId, airlineUsername: data.user.userId ?? item.airlineUserId, upstreamToken: data.token };
    } catch (failure) {
      item.attempts++; if (item.attempts >= 5) this.challenges.delete(id);
      if (failure instanceof AuthError) throw failure;
      throw new AuthError(401, 'INVALID_CODE', 'Code is incorrect or expired.');
    } finally { item.pending = false; }
  }
  async resend(id: string, binding: string) {
    const item = this.challenge(id, binding); if (item.pending || item.resendAt > Date.now() || item.resends >= 3) throw new AuthError(429, 'RESEND_LIMIT', 'Please wait before requesting another code.');
    item.pending = true; item.resendAt = Date.now() + 60000;
    item.resends++;
    try { await this.request('airline/resendLoginOtp', { loggedUserId: item.airlineUserId }); return { challengeId: id, maskedEmail: 'registered Airline Panel email', expiresAt: item.expiresAt, resendAfter: item.resendAt }; }
    finally { item.pending = false; }
  }
  cancel(binding: string) { const hash = digest(binding); for (const [id, item] of this.challenges) if (item.bindingHash === hash) this.challenges.delete(id); }
  attach(sessionToken: string, callerId: string, upstreamToken: string, ttlSeconds: number) { this.prune(); if (this.sessions.size >= 5000) throw new AuthError(503, 'AUTH_UNAVAILABLE', 'Sign-in is temporarily unavailable.'); this.sessions.set(digest(sessionToken), { mappedUserId: callerId, upstreamToken, expiresAt: Date.now() + ttlSeconds * 1000 }); }
  revoke(sessionToken: string) {
    const key = digest(sessionToken); this.sessions.delete(key);
    for (const scanKey of this.scannedLocations.keys()) if (scanKey.startsWith(key + ':')) this.scannedLocations.delete(scanKey);
  }
  revokeUser(callerId: string) { for (const [key, session] of this.sessions) if (session.mappedUserId === callerId) this.sessions.delete(key); }
  async scan(sessionToken: string, tagNumber: string) {
    this.prune();
    const session = this.sessions.get(digest(sessionToken)); if (!session || session.expiresAt <= Date.now()) throw new AuthError(401, 'UNAUTHENTICATED', 'Sign in again to continue.');
    const data = await this.request<unknown>('airline/scanBagtag', { tagNumber }, session.upstreamToken, false);
    const response = z.record(z.string(), z.unknown()).parse(data);
    const baggage = z.record(z.string(), z.unknown()).safeParse(response.BaggageInformationResponse);
    const result = baggage.success ? baggage.data : response;
    const physicalLocation = z.union([z.string(), z.number()]).safeParse(result.physicalCheckLocationId);
    const vrLocation = z.union([z.string(), z.number()]).safeParse(result.vrLocationId);
    const parsedLocation = physicalLocation.success ? physicalLocation : vrLocation;
    if (!parsedLocation.success || !String(parsedLocation.data).trim()) throw new AuthError(422, 'BAG_LOCATION_UNAVAILABLE', 'No Calling App location is mapped to this bag tag.');
    const locationId = parsedLocation.data;
    const physicalName = z.string().nullable().optional().safeParse(result.physicalCheckLocationName);
    const vrName = z.string().nullable().optional().safeParse(result.vrLocationName);
    const mappedName = physicalLocation.success ? physicalName : vrName;
    const locationName = mappedName.success && mappedName.data ? mappedName.data : String(locationId);
    const actualTag = typeof result.tagNumber === 'string' || typeof result.tagNumber === 'number' ? String(result.tagNumber) : tagNumber;
    this.scannedLocations.set(digest(sessionToken) + ':' + actualTag, { locationId: String(locationId), locationName, expiresAt: Math.min(session.expiresAt, Date.now() + 15 * 60_000) });
    return { ...result, physicalCheckLocationId: locationId, physicalCheckLocationName: locationName, vrLocationId: locationId, vrLocationName: locationName };
  }
  locationForScannedBag(sessionToken: string, tagNumber: string) {
    this.prune();
    const item = this.scannedLocations.get(digest(sessionToken) + ':' + tagNumber);
    if (!item || item.expiresAt <= Date.now()) throw new AuthError(409, 'BAG_NOT_SCANNED', 'Scan this bag tag before starting the call.');
    return { locationId: item.locationId, locationName: item.locationName };
  }
  async submitForm(sessionToken: string, body: Buffer, contentType: string) {
    this.prune();
    const session = this.sessions.get(digest(sessionToken)); if (!session || session.expiresAt <= Date.now()) throw new AuthError(401, 'UNAUTHENTICATED', 'Sign in again to continue.');
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(new URL('airline/proceedForCallingApp', this.baseUrl), { method: 'POST', signal: controller.signal, headers: { 'Content-Type': contentType, Accept: 'application/json', Authorization: `Bearer ${session.upstreamToken}` }, body: new Uint8Array(body) });
      const upstreamBody: unknown = await response.json();
      const reply = apiReply.safeParse(upstreamBody);
      if (response.status === 422) throw new AuthError(422, 'FORM_REJECTED', reply.success ? reply.data.message ?? 'The Airline form could not be saved.' : 'The Airline form could not be saved.');
      if (!response.ok) throw new AuthError(502, 'AIRLINE_UNAVAILABLE', 'Airline Panel could not save the request form. Try again.');
      if (reply.success && reply.data.code !== undefined && reply.data.code !== 200) throw new AuthError(502, 'AIRLINE_UNAVAILABLE', 'Airline Panel could not save the request form. Try again.');
      return airlineCallResult.parse(reply.success && reply.data.data !== undefined ? reply.data.data : upstreamBody);
    } catch (failure) { if (failure instanceof AuthError) throw failure; throw new AuthError(502, 'AIRLINE_UNAVAILABLE', 'Airline Panel could not save the request form. Try again.'); }
    finally { clearTimeout(timeout); }
  }
  private prune() {
    const now = Date.now();
    for (const [id, item] of this.challenges) if (item.expiresAt <= now) this.challenges.delete(id);
    for (const [id, item] of this.sessions) if (item.expiresAt <= now) this.sessions.delete(id);
    for (const [id, item] of this.scannedLocations) if (item.expiresAt <= now) this.scannedLocations.delete(id);
  }
}
