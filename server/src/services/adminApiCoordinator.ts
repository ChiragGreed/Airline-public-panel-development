import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { callStateSchema, type CallSession } from '@calling-app/contracts';
import { z } from 'zod';

export interface AdminApiCoordinatorConfig {
  baseUrl: string;
  namespace: string;
  instanceId: string;
  pollMs: number;
  clusterSecret: string;
}

export interface SharedReceiverPresence {
  receiverEndpointId: string;
  userId: string;
  instanceId: string;
  socketId: string;
  state: string;
  locationId: string | null;
  locationName: string | null;
  identity: unknown;
  expiresAt: Date;
}

export interface SharedEvent {
  eventId: number;
  sourceInstance: string;
  correlationId: string | null;
  type: string;
  payload: unknown;
}

export interface AdminReceiverLocation { locationId: string; locationName: string }

const apiReply = z.object({ code: z.literal(200), data: z.unknown() });
const envelopeSchema = z.object({ iv: z.string(), tag: z.string(), data: z.string() });
const callSessionSchema = z.object({
  callId: z.uuid(), callerId: z.string().min(1), receiverId: z.string().optional(),
  receiverEndpointId: z.string().optional(), locationId: z.string().optional(),
  locationName: z.string().optional(), deskName: z.string().optional(), state: callStateSchema,
  generation: z.number().int().nonnegative(), createdAt: z.number(),
  ringDeadline: z.number().optional(), queuePosition: z.number().int().positive().optional(),
  queueExpiresAt: z.number().optional(), callReference: z.string().optional(),
});

export class AdminApiCoordinator {
  readonly instanceId: string;
  readonly namespace: string;
  readonly pollMs: number;
  private readonly baseUrl: string;
  private readonly signingKey: Buffer;
  private readonly payloadKey: Buffer;

  constructor(config: AdminApiCoordinatorConfig) {
    const url = new URL(config.baseUrl);
    if (url.protocol !== 'https:' && process.env.NODE_ENV !== 'development') {
      throw new Error('Calling App coordination API must use HTTPS.');
    }
    this.baseUrl = url.href.endsWith('/') ? url.href : url.href + '/';
    this.instanceId = config.instanceId;
    this.namespace = config.namespace;
    this.pollMs = config.pollMs;
    this.signingKey = Buffer.from(config.clusterSecret, 'utf8');
    this.payloadKey = createHash('sha256').update(config.clusterSecret).digest();
  }

  private encrypt(value: unknown) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.payloadKey, iv);
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
    return { iv: iv.toString('base64url'), tag: cipher.getAuthTag().toString('base64url'), data: ciphertext.toString('base64url') };
  }

  private decrypt(value: unknown): unknown {
    const envelope = envelopeSchema.parse(value);
    const decipher = createDecipheriv('aes-256-gcm', this.payloadKey, Buffer.from(envelope.iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64url'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(envelope.data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
    return JSON.parse(plain) as unknown;
  }

  private async request<T>(action: string, data: Record<string, unknown> = {}): Promise<T> {
    const payload = {
      action,
      namespace: this.namespace,
      instanceId: this.instanceId,
      requestId: randomUUID(),
      ...data,
    };
    const body = JSON.stringify(payload);
    const url = new URL(`api/calling-app/coordination/${action}`, this.baseUrl);
    for (let attempt = 0; attempt < 2; attempt++) {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = randomUUID();
      const signature = createHmac('sha256', this.signingKey)
        .update(`${timestamp}\n${nonce}\nPOST\n${action}\n${body}`)
        .digest('hex');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Calling-App-Timestamp': timestamp,
            'X-Calling-App-Nonce': nonce,
            'X-Calling-App-Signature': signature,
          },
          body,
        });
        const raw = await response.text();
        if (raw.length > 2_000_000) throw new Error('oversized coordination response');
        if (!response.ok) {
          if (attempt === 0 && (response.status === 429 || response.status >= 500)) continue;
          throw new Error(`Admin coordination API rejected the request with HTTP ${response.status}`);
        }
        let parsedReply: unknown;
        try {
          parsedReply = JSON.parse(raw);
        } catch {
          throw new Error('Admin coordination API returned a non-JSON response. Check CALLING_APP_COORDINATION_URL and Apache API routing.');
        }
        const reply = apiReply.parse(parsedReply);
        return reply.data as T;
      } catch (error) {
        if (attempt === 0 && error instanceof TypeError) continue;
        if (attempt === 0 && error instanceof Error && error.name === 'AbortError') continue;
        throw error;
      } finally {
        clearTimeout(timeout);
      }
    }
    throw new Error('Admin coordination API request failed after one retry.');
  }

  async checkSchema() {
    await this.request('health');
  }

  async resolveReceiverLocation(userId: string, clientAddress: string): Promise<AdminReceiverLocation | null> {
    const result = await this.request<unknown>('receiver/location', { userId, clientAddress });
    return z.object({
      locationId: z.string().min(1),
      locationName: z.string().min(1),
    }).nullable().parse(result);
  }

  async touchInstance(leaseMs = 15000) {
    await this.request('instance/touch', { leaseMs });
  }

  async registerPresence(input: {
    receiverEndpointId: string;
    userId: string;
    socketId: string;
    state: string;
    identity: unknown;
    leaseMs?: number;
  }) {
    return this.request<boolean>('presence/register', {
      ...input,
      identity: this.encrypt(input.identity),
      leaseMs: input.leaseMs ?? 60000,
    });
  }

  async heartbeatPresence(receiverEndpointId: string, socketId: string, leaseMs = 60000) {
    return this.request<boolean>('presence/heartbeat', { receiverEndpointId, socketId, leaseMs });
  }

  async setReceiverLocation(receiverEndpointId: string, socketId: string, locationId: string, locationName: string) {
    return this.request<boolean>('presence/location', { receiverEndpointId, socketId, locationId, locationName });
  }

  async setLocalReceiverLocation(receiverEndpointId: string, locationId: string, locationName: string) {
    return this.request<boolean>('presence/location-local', { receiverEndpointId, locationId, locationName });
  }

  async setReceiverState(receiverEndpointId: string, state: string) {
    await this.request('presence/state', { receiverEndpointId, state });
  }

  async listPresence(locationId?: string): Promise<SharedReceiverPresence[]> {
    const rows = await this.request<Array<Omit<SharedReceiverPresence, 'identity' | 'expiresAt'> & {
      identity: unknown;
      expiresAt: string;
    }>>('presence/list', locationId ? { locationId } : {});
    return rows.map(row => ({
      ...row,
      identity: this.decrypt(row.identity),
      expiresAt: new Date(row.expiresAt),
    }));
  }

  async releasePresence(receiverEndpointId: string, socketId: string) {
    await this.request('presence/release', { receiverEndpointId, socketId });
  }

  async saveCall(call: CallSession, ttlMs = 300000) {
    const parsedCall = callSessionSchema.parse(call);
    if (!parsedCall.locationId) throw new Error('Shared calls require an authorized location.');
    await this.request('call/save', {
      callId: parsedCall.callId,
      ownerInstance: this.instanceId,
      callerId: parsedCall.callerId,
      receiverId: parsedCall.receiverId ?? null,
      receiverEndpointId: parsedCall.receiverEndpointId ?? null,
      locationId: parsedCall.locationId,
      state: parsedCall.state,
      call: this.encrypt(parsedCall),
      ttlMs,
    });
  }

  async callOwner(callId: string) {
    const result = await this.request<{ ownerInstance: string; call: unknown } | null>('call/owner', { callId });
    if (!result) return undefined;
    return { ownerInstance: result.ownerInstance, call: callSessionSchema.parse(this.decrypt(result.call)) };
  }

  async callOwnerForUser(userId: string) {
    return (await this.request<string | null>('call/owner-for-user', { userId })) ?? undefined;
  }

  async publish(targetInstance: string, type: string, payload: unknown, correlationId?: string, ttlMs = 30000) {
    await this.request('event/publish', {
      targetInstance,
      type,
      payload: this.encrypt(payload),
      correlationId: correlationId ?? null,
      ttlMs,
    });
  }

  async readEvents(limit = 100): Promise<SharedEvent[]> {
    const rows = await this.request<Array<Omit<SharedEvent, 'payload'> & { payload: unknown }>>('event/read', { limit });
    return rows.map(row => ({ ...row, payload: this.decrypt(row.payload) }));
  }

  async acknowledgeEvents(eventIds: readonly number[]) {
    if (eventIds.length) await this.request('event/acknowledge', { eventIds });
  }

  async prune() {
    await this.request('prune');
  }

  async close() {}
}
