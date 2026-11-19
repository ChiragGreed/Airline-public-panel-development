import { createHmac } from 'node:crypto';
import type { CallSession, Identity } from '@calling-app/contracts';
import type { Env } from '../config/env.js';
type IceEnvironment = Pick<Env, 'TURN_URLS' | 'TURN_SHARED_SECRET' | 'NODE_ENV'> & Partial<Pick<Env, 'ICE_TRANSPORT_POLICY' | 'TURN_USERNAME' | 'TURN_PASSWORD'>>;
export function iceConfiguration(env: IceEnvironment, call: CallSession, identity: Identity, now = Date.now()) {
  const staticUsername = env.TURN_USERNAME ?? '';
  const staticPassword = env.TURN_PASSWORD ?? '';
  const hasStaticUsername = staticUsername.length > 0;
  const hasStaticPassword = staticPassword.length > 0;
  if (hasStaticUsername !== hasStaticPassword) throw new Error('Static TURN authentication requires both username and password');
  const hasStaticCredentials = hasStaticUsername && hasStaticPassword;
  if (hasStaticCredentials && env.TURN_SHARED_SECRET) throw new Error('Configure either static TURN credentials or a shared secret, not both');
  const hasTurnCredentials = hasStaticCredentials || env.TURN_SHARED_SECRET.length > 0;
  if ((env.NODE_ENV === 'production' || env.ICE_TRANSPORT_POLICY === 'relay') && (!env.TURN_URLS.length || !hasTurnCredentials)) throw new Error('Approved TURN configuration required');
  if (env.TURN_URLS.length && !hasTurnCredentials) throw new Error('TURN credentials required');
  const expiresAt = hasStaticCredentials ? null : now + 600000;
  const username = hasStaticCredentials ? '' : Math.floor(expiresAt! / 1000) + ':' + call.callId + ':' + call.generation + ':' + identity.userId;
  const credentialUsername = hasStaticCredentials ? staticUsername : username;
  const credentialPassword = hasStaticCredentials ? staticPassword : createHmac('sha1', env.TURN_SHARED_SECRET).update(username).digest('base64');
  return {
    iceServers: env.TURN_URLS.length ? [{ urls: env.TURN_URLS, username: credentialUsername, credential: credentialPassword }] : [],
    iceTransportPolicy: env.NODE_ENV === 'production' || env.ICE_TRANSPORT_POLICY === 'relay' ? 'relay' as const : 'all' as const,
    expiresAt,
  };
}
