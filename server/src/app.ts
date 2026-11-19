import express from 'express';
import { proxyAddress } from './middleware/proxyAddress.js';
import helmet from 'helmet';
import { authRoutes, type AuthRoutesOptions } from './routes/auth.js';
import { AuthError } from './services/authError.js';
import { operationsRoutes } from './routes/operations.js';
import type { ReceiverManager } from './services/receiverManager.js';
import type { CallManager } from './services/callManager.js';
export function createApp(authOptions: AuthRoutesOptions = {
  allowedOrigins: ['http://127.0.0.1:5173'], secureCookies: false,
  otpTtlSeconds: 300, sessionTtlSeconds: 1800, emailDelivery: 'unconfigured',
}, operations?: {
  receivers: ReceiverManager;
  calls: CallManager;
  routeCallOperation?: (actor: import('@calling-app/contracts').Identity, operation: string, callId: string, data: unknown, local: () => unknown) => Promise<unknown>;
}) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, _res, next) => {
    Object.defineProperty(req, 'ip', { value: proxyAddress(req.socket.remoteAddress, req.headers, authOptions.trustedProxyIps) });
    next();
  });
  app.use(helmet());
  app.use(express.json({ limit: '16kb' }));
  app.use('/api/auth', authRoutes(authOptions));
  if (operations) app.use('/api', operationsRoutes(authOptions.service, operations.receivers, operations.calls, authOptions.mediaConfiguration, authOptions.adminDirectory, authOptions.airline?.api, authOptions.staff, authOptions.allowedOrigins, authOptions.coordinator, operations.routeCallOperation));
  app.get('/health/live', (_req, res) => {
    res.json({ status: 'ok' });
  });
  // Readiness covers configured authentication and signaling, never media reachability.
  app.get('/health/ready', (_req, res) => {
    if (operations && authOptions.service) { res.json({ status: 'ready' }); return; }
    res.status(503).json({ status: 'not_ready' });
  });
  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resource not found' } });
  });
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof AuthError) {
      if (error.status === 429) res.setHeader('Retry-After', '60');
      res.status(error.status).json({ error: { code: error.code, message: error.message } });
      return;
    }
    const invalidJson = error instanceof SyntaxError;
    res.status(invalidJson ? 400 : 500).json({
      error: { code: invalidJson ? 'INVALID_JSON' : 'INTERNAL_ERROR', message: 'Request could not be processed' },
    });
  });
  return app;
}
