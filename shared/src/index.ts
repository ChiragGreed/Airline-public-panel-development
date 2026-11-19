import { z } from 'zod';

export const userRoleSchema = z.enum(['CALLER', 'RECEIVER', 'ADMIN']);
export type UserRole = z.infer<typeof userRoleSchema>;
export const receiverStateSchema = z.enum(['OFFLINE', 'ONLINE', 'RINGING', 'BUSY', 'IN_CALL', 'RECONNECTING']);
export type ReceiverState = z.infer<typeof receiverStateSchema>;
export const callStateSchema = z.enum(['CREATED', 'QUEUED', 'RINGING', 'REJECTED', 'CANCELLED', 'TIMED_OUT', 'ACCEPTED', 'CONNECTING', 'CONNECTED', 'RECONNECTING', 'FAILED', 'ENDED']);
export type CallState = z.infer<typeof callStateSchema>;

export interface Identity {
  userId: string;
  displayName: string;
  role: UserRole;
  authorizedReceiverIds: readonly string[];
  assignedReceiverId?: string;
  expiresAt: number;
}

export const requestSchema = z.strictObject({ requestId: z.uuid() });
export const receiverRegisterSchema = requestSchema.extend({
  callId: z.string().regex(/^\d{1,20}$/).optional(),
  clientAddress: z.string().regex(/^(?:\d{1,3}\.){3}\d{1,3}$/).refine(
    value => value.split('.').every(octet => Number(octet) >= 0 && Number(octet) <= 255),
  ).optional(),
}).superRefine((value, ctx) => {
  if (Boolean(value.callId) !== Boolean(value.clientAddress)) {
    ctx.addIssue({ code: 'custom', message: 'Call ID and workstation address must be provided together.' });
  }
});
export const callRequestSchema = requestSchema.extend({ callId: z.uuid() });
export const initiateSchema = requestSchema.extend({
  locationId: z.string().min(1).max(64).optional(),
  bagTag: z.string().trim().min(1).max(32).regex(/^[a-zA-Z0-9-]+$/).optional(),
  callReference: z.string().min(1).max(128).optional(),
}).superRefine((value, ctx) => {
  if (!value.locationId && !value.bagTag) ctx.addIssue({ code: 'custom', message: 'A scanned bag tag is required.' });
});
export const descriptionSchema = callRequestSchema.extend({
  generation: z.number().int().nonnegative(),
  sdp: z.string().min(1).max(65536),
});
export const candidateSchema = callRequestSchema.extend({
  generation: z.number().int().nonnegative(),
  candidate: z.strictObject({
    candidate: z.string().max(4096),
    sdpMid: z.string().max(256).nullable(),
    sdpMLineIndex: z.number().int().nonnegative().nullable(),
    usernameFragment: z.string().max(256).optional(),
  }).nullable(),
});
export const reconnectSchema = callRequestSchema.extend({
  reconnectToken: z.string().min(32).max(512),
});

export interface CallSession {
  callId: string;
  callerId: string;
  receiverId?: string;
  receiverEndpointId?: string;
  locationId?: string;
  locationName?: string;
  deskName?: string;
  state: CallState;
  generation: number;
  createdAt: number;
  ringDeadline?: number;
  queuePosition?: number;
  queueExpiresAt?: number;
  callReference?: string;
}
export type AssignedCallSession = CallSession & { receiverId: string; receiverEndpointId: string };
export const locationAvailabilitySchema = z.strictObject({ locationId: z.string().min(1).max(64), name: z.string(), availableReceivers: z.number().int().nonnegative(), busyReceivers: z.number().int().nonnegative(), offlineReceivers: z.number().int().nonnegative(), waitingCalls: z.number().int().nonnegative() });
export type LocationAvailability = z.infer<typeof locationAvailabilitySchema>;
export interface ReceiverStatus { receiverEndpointId: string; state: ReceiverState; locationId?: string; locationName?: string }
export interface WaitingCall {
  callId: string;
  callerDisplayName: string;
  callerIp: string;
  enqueuedAt: number;
  callReference?: string;
}
export type Ack<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; requestId: string } };
type Operation<T, R = undefined> = (payload: T, ack: (result: Ack<R>) => void) => void;
type Request = z.infer<typeof requestSchema>;
type CallRequest = z.infer<typeof callRequestSchema>;
type Description = z.infer<typeof descriptionSchema>;
type Candidate = z.infer<typeof candidateSchema>;
export interface ClientToServerEvents {
  'session:heartbeat': Operation<Request, { expiresAt: number }>;
  'call:sync': Operation<Request & { freshPeer: boolean }, CallSession | null>;
  'call:queue': Operation<Request, WaitingCall[]>;
  'receiver:register': Operation<z.infer<typeof receiverRegisterSchema>, ReceiverStatus>;
  'receiver:heartbeat': Operation<Request, ReceiverStatus>;
  'call:initiate': Operation<z.infer<typeof initiateSchema>, CallSession>;
  'call:accept': Operation<CallRequest, CallSession>;
  'call:reject': Operation<CallRequest>;
  'call:cancel': Operation<CallRequest>;
  'call:end': Operation<CallRequest>;
  'call:reconnect': Operation<z.infer<typeof reconnectSchema>, CallSession>;
  'call:offer': Operation<Description>;
  'call:answer': Operation<Description>;
  'call:ice-candidate': Operation<Candidate>;
  'call:restart': Operation<CallRequest, CallSession>;
  'call:connection-state': Operation<CallRequest & { generation: number; state: 'connected' | 'failed' }>;
}
export interface AcceptedCall {
  call: AssignedCallSession;
  polite: boolean;
  reconnectToken: string;
}
export interface ServerToClientEvents {
  'call:ownership-lost': () => void;
  'call:ownership-gained': () => void;
  'call:queue': (payload: { receiverEndpointId: string; calls: WaitingCall[] }) => void;
  'location:status': (locations: LocationAvailability[]) => void;
  'call:updated': (call: CallSession) => void;
  'receiver:status': (status: ReceiverStatus) => void;
  'call:incoming': (call: CallSession & { callerDisplayName: string }) => void;
  'call:accepted': (session: AcceptedCall) => void;
  'call:rejected': (payload: { callId: string }) => void;
  'call:busy': (payload: { requestId: string; receiverEndpointId: string }) => void;
  'call:timeout': (payload: { callId: string }) => void;
  'call:ended': (payload: { callId: string; reason: string }) => void;
  'call:offer': (payload: Omit<Description, 'requestId'>) => void;
  'call:answer': (payload: Omit<Description, 'requestId'>) => void;
  'call:ice-candidate': (payload: Omit<Candidate, 'requestId'>) => void;
  'call:error': (payload: { code: string; message: string; requestId: string }) => void;
}
