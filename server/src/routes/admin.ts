import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requestSchema } from '@calling-app/contracts';
import { locationInputSchema, deskInputSchema, userInputSchema, accountStatusSchema } from '@calling-app/contracts/admin';
import type { AuthRoutesOptions } from './auth.js';
import { cookieValue } from '../middleware/authCookies.js';
import { AuthError } from '../services/authError.js';
import { AuthRateLimiter } from '../middleware/authRateLimiter.js';
const callerPermissionsSchema = requestSchema.extend({
  authorizedReceiverIds: z.array(z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/)).min(1).max(100),
}).superRefine((value, context) => {
  if (new Set(value.authorizedReceiverIds).size !== value.authorizedReceiverIds.length) context.addIssue({ code: 'custom', message: 'Duplicate receiver desk permissions' });
});
export function adminRoutes(options: AuthRoutesOptions) {
  const router = Router(); const limits = new AuthRateLimiter();
  router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!options.service || !options.adminDirectory) throw new AuthError(503, 'ADMIN_UNAVAILABLE', 'Administration is not configured.');
      const actor = options.service.authenticate(cookieValue(req.headers.cookie, 'calling_app_session'));
      if (actor.role !== 'ADMIN') throw new AuthError(403, 'FORBIDDEN', 'Administrator access required.');
      limits.consume('admin:' + actor.userId, 60, 60000);
      if (req.method !== 'GET' && (!req.headers.origin || !options.allowedOrigins.includes(req.headers.origin) || req.get('X-Calling-App-Request') !== '1' || !req.is('application/json'))) throw new AuthError(403, 'INVALID_ORIGIN', 'Request origin is not permitted.');
      res.locals.actorId = actor.userId; next();
    } catch (error) { next(error); }
  });
  router.get('/directory', (_req, res) => res.json(options.adminDirectory!.snapshot()));
  function mutation<T extends { requestId: string }>(schema: z.ZodType<T>, action: (data: T, id: string | undefined) => Promise<unknown>, kind: string) {
    return async (req: Request, res: Response) => {
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) throw new AuthError(400, 'INVALID_REQUEST', 'Check the submitted fields and receiver assignments.');
      const id = typeof req.params.id === 'string' ? req.params.id : undefined;
      if (id && (kind === 'location' || kind === 'account' || kind === 'account-permissions') && !z.uuid().safeParse(id).success) throw new AuthError(400, 'INVALID_ID', 'Invalid item ID.');
      const actorId = String(res.locals.actorId);
      const result = await options.adminDirectory!.execute(actorId, parsed.data.requestId, req.method + req.path, parsed.data, async () => {
        const actor = options.service!.authenticate(cookieValue(req.headers.cookie, 'calling_app_session'));
        if (actor.role !== 'ADMIN') throw new AuthError(403, 'FORBIDDEN', 'Administrator access required.');
        const response = await action(parsed.data, id);
        options.adminAudit?.(kind + '.' + req.method.toLowerCase(), actorId, id, parsed.data.requestId); return response;
      });
      if (result === undefined) res.status(204).end(); else res.json(result);
    };
  }
  router.post('/locations', mutation(locationInputSchema, ({ name, address }) => options.adminDirectory!.putLocation({ name, address }), 'location'));
  router.patch('/locations/:id', mutation(locationInputSchema, ({ name, address }, id) => options.adminDirectory!.putLocation({ name, address }, id), 'location'));
  router.delete('/locations/:id', mutation(requestSchema, (_data, id) => options.adminDirectory!.remove('locations', id!), 'location'));
  router.post('/desks', mutation(deskInputSchema, ({ receiverEndpointId, locationId, name }) => options.adminDirectory!.putDesk({ receiverEndpointId, locationId, name }), 'desk'));
  router.patch('/desks/:id', mutation(deskInputSchema, ({ receiverEndpointId, locationId, name }, id) => { if (id !== receiverEndpointId) throw new AuthError(400, 'INVALID_ID', 'Desk IDs cannot be changed.'); return options.adminDirectory!.putDesk({ receiverEndpointId, locationId, name }, true); }, 'desk'));
  router.delete('/desks/:id', mutation(requestSchema, (_data, id) => options.adminDirectory!.remove('desks', id!), 'desk'));
  router.post('/users', mutation(userInputSchema, (data) => options.adminDirectory!.createUser(data), 'account'));
  router.patch('/users/:id/permissions', mutation(callerPermissionsSchema, async ({ authorizedReceiverIds }, id) => {
    const user = await options.adminDirectory!.updateCallerPermissions(id!, authorizedReceiverIds);
    options.service!.revokeUser(id!);
    options.airline?.api.revokeUser(id!);
    return user;
  }, 'account-permissions'));
  router.patch('/users/:id', mutation(accountStatusSchema, async ({ disabled }, id) => { const user = await options.adminDirectory!.status(id!, disabled); if (disabled) { options.service!.revokeUser(id!); options.airline?.api.revokeUser(id!); } return user; }, 'account'));
  return router;
}
