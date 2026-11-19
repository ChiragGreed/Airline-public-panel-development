import { Router } from 'express';
import { z } from 'zod';
import type { AuthService } from '../services/authService.js';
import type { ReceiverManager } from '../services/receiverManager.js';
import type { CallManager } from '../services/callManager.js';
import { cookieValue } from '../middleware/authCookies.js';
import { AuthError } from '../services/authError.js';
import { AuthRateLimiter } from '../middleware/authRateLimiter.js';
import { callStateSchema } from '@calling-app/contracts';
const callSessionSchema = z.object({
  callId: z.uuid(), callerId: z.string().min(1), receiverId: z.string().optional(),
  receiverEndpointId: z.string().optional(), locationId: z.string().optional(),
  locationName: z.string().optional(), deskName: z.string().optional(), state: callStateSchema,
  generation: z.number().int().nonnegative(), createdAt: z.number(),
  ringDeadline: z.number().optional(), queuePosition: z.number().int().positive().optional(),
  queueExpiresAt: z.number().optional(), callReference: z.string().optional(),
}).transform(({ receiverId, receiverEndpointId, locationId, locationName, deskName, ringDeadline, queuePosition, queueExpiresAt, callReference, ...call }) => ({
  ...call,
  ...(receiverId ? { receiverId } : {}),
  ...(receiverEndpointId ? { receiverEndpointId } : {}),
  ...(locationId ? { locationId } : {}),
  ...(locationName ? { locationName } : {}),
  ...(deskName ? { deskName } : {}),
  ...(ringDeadline !== undefined ? { ringDeadline } : {}),
  ...(queuePosition !== undefined ? { queuePosition } : {}),
  ...(queueExpiresAt !== undefined ? { queueExpiresAt } : {}),
  ...(callReference ? { callReference } : {}),
}));
export function operationsRoutes(auth: AuthService | undefined, receivers: ReceiverManager, calls: CallManager, configuration?: import('./auth.js').AuthRoutesOptions['mediaConfiguration'], directory?: import('../services/adminDirectory.js').AdminDirectory, airline?: import('../services/airlineApi.js').AirlineApi, staff?: import('../services/laravelStaffApi.js').LaravelStaffApi, allowedOrigins: readonly string[] = [], coordinator?: import('../services/adminApiCoordinator.js').AdminApiCoordinator, routeCallOperation?: (actor: import('@calling-app/contracts').Identity, operation: string, callId: string, data: unknown, local: () => unknown) => Promise<unknown>) {
  const router = Router(); const limits = new AuthRateLimiter();
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  const actor = (cookie: string | undefined) => {
    if (!auth) throw new AuthError(503, 'AUTH_UNAVAILABLE', 'Authentication unavailable.');
    return auth.authenticate(cookieValue(cookie, 'calling_app_session'));
  };
  router.get('/locations/available', (req, res) => {
    const identity = actor(req.headers.cookie); limits.consume('api:' + identity.userId, 120, 60000);
    res.json(calls.locations(identity));
  });
  router.get('/receivers/available', (req, res) => {
    const identity = actor(req.headers.cookie); limits.consume('api:' + identity.userId, 120, 60000);
    res.json(receivers.available(identity).map((item) => ({ ...item, ...directory?.labels(item.receiverEndpointId) })));
  });
  router.get('/calls/:callId', async (req, res) => {
    const identity = actor(req.headers.cookie); limits.consume('api:' + identity.userId, 120, 60000);
    const parsed = z.uuid().safeParse(req.params.callId);
    if (!parsed.success) throw new AuthError(400, 'INVALID_CALL', 'Invalid call ID.');
    const result = await (routeCallOperation
      ? routeCallOperation(identity, 'call:get', parsed.data, { callId: parsed.data }, () => calls.get(identity, parsed.data))
      : calls.get(identity, parsed.data));
    res.json(result);
  });
  router.get('/calls/:callId/ice', async (req, res) => {
    const identity = actor(req.headers.cookie); limits.consume('ice:' + identity.userId, 20, 60000);
    const id = z.uuid().safeParse(req.params.callId);
    if (!id.success) throw new AuthError(400, 'INVALID_CALL', 'Invalid call ID.');
    const call = callSessionSchema.parse(await (routeCallOperation
      ? routeCallOperation(identity, 'call:authorize-media', id.data, { callId: id.data }, () => calls.authorizeMedia(identity, id.data))
      : calls.authorizeMedia(identity, id.data)));
    if (!configuration) throw new AuthError(503, 'ICE_UNAVAILABLE', 'Media configuration unavailable.');
    res.json(configuration(call, identity));
  });
  router.post('/airline/scanBagtag', async (req, res) => {
    if (!req.headers.origin || !allowedOrigins.includes(req.headers.origin) || req.get('X-Calling-App-Request') !== '1' || !req.is('application/json')) throw new AuthError(403, 'INVALID_ORIGIN', 'Request origin is not permitted.');
    const identity = actor(req.headers.cookie);
    if (identity.role !== 'CALLER' || !airline) throw new AuthError(403, 'FORBIDDEN', 'Airline baggage lookup is available to signed-in callers.');
    limits.consume('airline:' + identity.userId, 20, 60000);
    const parsed = z.object({ tagNumber: z.string().trim().min(1).max(32).regex(/^[a-zA-Z0-9-]+$/) }).safeParse(req.body);
    if (!parsed.success) throw new AuthError(400, 'INVALID_REQUEST', 'Enter a valid bag tag.');
    res.json(await airline.scan(cookieValue(req.headers.cookie, 'calling_app_session'), parsed.data.tagNumber));
  });
  router.post('/airline/bag-location-availability', (req, res) => {
    if (!req.headers.origin || !allowedOrigins.includes(req.headers.origin) || req.get('X-Calling-App-Request') !== '1' || !req.is('application/json')) throw new AuthError(403, 'INVALID_ORIGIN', 'Request origin is not permitted.');
    const identity = actor(req.headers.cookie);
    if (identity.role !== 'CALLER' || !airline || !staff) throw new AuthError(403, 'FORBIDDEN', 'Bag location lookup is available to signed-in Airline callers.');
    limits.consume('airline-location:' + identity.userId, 60, 60000);
    const parsed = z.object({ tagNumber: z.string().trim().min(1).max(32).regex(/^[a-zA-Z0-9-]+$/) }).strict().safeParse(req.body);
    if (!parsed.success) throw new AuthError(400, 'INVALID_REQUEST', 'Scan a valid bag tag first.');
    const mapped = airline.locationForScannedBag(cookieValue(req.headers.cookie, 'calling_app_session'), parsed.data.tagNumber);
    res.json(calls.locationForMappedBag(identity, mapped.locationId, mapped.locationName));
  });
  router.post('/airline/form', async (req, res) => {
    if (!req.headers.origin || !allowedOrigins.includes(req.headers.origin) || req.get('X-Calling-App-Request') !== '1') throw new AuthError(403, 'INVALID_ORIGIN', 'Request origin is not permitted.');
    const identity = actor(req.headers.cookie);
    if (identity.role !== 'CALLER' || !airline) throw new AuthError(403, 'FORBIDDEN', 'Airline form submission is available to signed-in callers.');
    limits.consume('airline-form:' + identity.userId, 10, 15 * 60000);
    const contentType = req.get('Content-Type') ?? '';
    if (!/^multipart\/form-data;\s*boundary=/.test(contentType)) throw new AuthError(400, 'INVALID_REQUEST', 'Submit the Airline form with its required documents.');
    const contentLength = Number(req.get('Content-Length') ?? 0);
    if (contentLength > 11 * 1024 * 1024) throw new AuthError(413, 'UPLOAD_TOO_LARGE', 'The two documents must be 5 MB or smaller each.');
    const chunks: Buffer[] = []; let size = 0;
    for await (const chunk of req) {
      const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += part.length;
      if (size > 11 * 1024 * 1024) throw new AuthError(413, 'UPLOAD_TOO_LARGE', 'The two documents must be 5 MB or smaller each.');
      chunks.push(part);
    }
    const result = await airline.submitForm(cookieValue(req.headers.cookie, 'calling_app_session'), Buffer.concat(chunks), contentType);
    res.json(result);
  });
  return router;
}
