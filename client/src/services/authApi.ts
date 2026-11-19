import { z } from 'zod';
import {
  authStatusSchema, authIdentitySchema, loginChallengeSchema,
  type AuthIdentity, type LoginChallenge,
} from '@calling-app/contracts/auth';
import { apiPath } from './appPath';

const inlineHandoffSchema = z.object({
  handoffToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  expiresAt: z.number().int(),
});
export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) { super(message); }
}
async function api<T>(path: string, schema: z.ZodType<T>, body?: unknown, signal?: AbortSignal, bearerToken?: string): Promise<T> {
  const response = await fetch(apiPath('/api/auth/' + path), {
    method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin',
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json', 'X-Calling-App-Request': '1' }),
      ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), ...(signal ? { signal } : {}),
  });
  if (!response.ok) {
    const failure = z.object({ error: z.object({ code: z.string(), message: z.string() }) }).safeParse(await response.json().catch(() => null));
    throw new ApiError(response.status, failure.success ? failure.data.error.code : 'REQUEST_FAILED', failure.success ? failure.data.error.message : 'Request failed. Try again.');
  }
  if (response.status === 204) return schema.parse(undefined);
  return schema.parse(await response.json());
}
export const authApi = {
  status: (signal?: AbortSignal) => api('status', authStatusSchema, undefined, signal),
  me: (signal?: AbortSignal): Promise<AuthIdentity> => api('me', authIdentitySchema, undefined, signal),
  login: (email: string, password: string): Promise<LoginChallenge> => api('login', loginChallengeSchema, { email, password }),
  airlineLogin: (username: string, password: string): Promise<LoginChallenge> => api('airline/login', loginChallengeSchema, { username, password }),
  staffLogin: (username: string, password: string, callId?: string): Promise<LoginChallenge> => api('staff/login', loginChallengeSchema, { username, password, ...(callId ? { callId } : {}) }),
  inlineStaffHandoff: (token: string, callId?: string, clientAddress?: string) => api(
    'staff/handoff', inlineHandoffSchema,
    callId && clientAddress ? { callId, clientAddress } : {},
    undefined, token,
  ),
  inlineStaffSession: (handoffToken: string): Promise<LoginChallenge> => api('staff/handoff/session', loginChallengeSchema, { handoffToken }),
  airlineVerify: (challengeId: string, code: string): Promise<AuthIdentity> => api('airline/verify', authIdentitySchema, { challengeId, code }),
  airlineResend: (challengeId: string): Promise<LoginChallenge> => api('airline/resend', loginChallengeSchema, { challengeId }),
  adminLogin: (email: string, password: string): Promise<LoginChallenge> => api('admin/login', loginChallengeSchema, { email, password }),
  verify: (challengeId: string, code: string): Promise<AuthIdentity> => api('verify', authIdentitySchema, { challengeId, code }),
  resend: (challengeId: string): Promise<LoginChallenge> => api('resend', loginChallengeSchema, { challengeId }),
  cancel: () => api('cancel', z.undefined(), {}),
  logout: () => api('logout', z.undefined(), {}),
};
