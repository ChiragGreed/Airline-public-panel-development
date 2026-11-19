import type { IncomingHttpHeaders } from 'node:http';
import type { Identity } from '@calling-app/contracts';
import type { AuthService } from '../services/authService.js';
import { cookieValue } from '../middleware/authCookies.js';
/** Socket.IO must revalidate session expiry and authorization for every event, too. */
export function authenticateSocket(headers: IncomingHttpHeaders, auth: AuthService, allowedOrigins: readonly string[]): Identity {
  if (!headers.origin || !allowedOrigins.includes(headers.origin)) throw new Error('UNAUTHORIZED_ORIGIN');
  return auth.authenticate(cookieValue(headers.cookie, 'calling_app_session'));
}
