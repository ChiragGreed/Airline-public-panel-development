import { z } from 'zod';
import { isIP } from 'node:net';
import { readFileSync } from 'node:fs';
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  SECURE_COOKIES: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  TRUSTED_PROXY_IPS: z.string().default('').transform(value => value.split(',').map(item => item.trim()).filter(Boolean)).pipe(z.array(z.string().refine(value => isIP(value) !== 0, 'Use exact proxy IPs'))),
  ICE_TRANSPORT_POLICY: z.enum(['all', 'relay']).default('all'),
  TURN_SHARED_SECRET_FILE: z.string().default(''),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent']).default('info'),
  AUTH_MODE: z.enum(['disabled', 'development']).default('development'),
  DEV_USERS_FILE: z.string().default('../secrets/dev-users.json'),
  ADMIN_DIRECTORY_FILE: z.string().default('../secrets/admin-directory.json'),
  AIRLINE_API_BASE_URL: z.union([z.url().refine(value => new URL(value).protocol === 'https:' || process.env.NODE_ENV !== 'production', 'Airline API must use HTTPS'), z.literal('')]).default(''),
  AIRLINE_API_ENCRYPTION_KEY: z.string().default(''),
  LARAVEL_STAFF_API_BASE_URL: z.union([z.url().refine(value => new URL(value).protocol === 'https:' || process.env.NODE_ENV !== 'production', 'Laravel staff API must use HTTPS'), z.literal('')]).default(''),
  CALLING_APP_COORDINATION_URL: z.union([z.url().refine(value => new URL(value).protocol === 'https:' || process.env.NODE_ENV !== 'production', 'Calling App coordination API must use HTTPS'), z.literal('')]).default(''),
  CALLING_APP_NODE_ID: z.union([z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/), z.literal('')]).default(''),
  CALLING_APP_CLUSTER_SECRET: z.string().default(''),
  CALLING_APP_COORDINATION_NAMESPACE: z.string().regex(/^[a-zA-Z0-9_-]{1,32}$/).default('calling_app'),
  CALLING_APP_COORDINATION_POLL_MS: z.coerce.number().int().min(250).max(5000).default(1000),
  OTP_DELIVERY_MODE: z.enum(['database', 'smtp']).default('database'),
  LOCAL_OTP_DB_FILE: z.string().default('../secrets/local-auth.sqlite'),
  LOCAL_SHOW_OTP: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  RING_TIMEOUT_SECONDS: z.coerce.number().int().min(5).max(120).default(60),
  TURN_URLS: z.string().default('').transform((value) => value.split(',').map((item) => item.trim()).filter(Boolean)).pipe(z.array(z.string().regex(/^turns?:[^\s]+$/))),
  TURN_SHARED_SECRET: z.string().default(''),
  TURN_USERNAME: z.string().default(''),
  TURN_PASSWORD: z.string().default(''),
  RECONNECT_GRACE_SECONDS: z.coerce.number().int().min(5).max(120).default(30),
  APP_ORIGINS: z.string().default('http://127.0.0.1:5173,http://localhost:5173')
    .transform((value) => value.split(',').map((origin) => origin.trim()))
    .pipe(z.array(z.url().refine((value) => new URL(value).origin === value, 'Use exact origins without paths')).min(1)),
  SMTP_HOST: z.string().default('sandbox.smtp.mailtrap.io'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(2525),
  SMTP_SECURE: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  SMTP_USER: z.string().default(''),
  SMTP_PASSWORD: z.string().default(''),
  SMTP_FROM: z.union([z.email(), z.literal('')]).default(''),
  OTP_TTL_SECONDS: z.coerce.number().int().min(120).max(600).default(300),
  SESSION_TTL_SECONDS: z.coerce.number().int().min(300).max(3600).default(1800),
  SESSION_IDLE_SECONDS: z.coerce.number().int().min(60).max(1800).default(1800),
});
export function readEnv(source: NodeJS.ProcessEnv) {
  const env = envSchema.parse(source);
  if (env.NODE_ENV === 'production') {
    throw new Error('Production startup disabled: approved production authentication adapter is not implemented.');
  }
  if (Boolean(env.AIRLINE_API_BASE_URL) !== Boolean(env.AIRLINE_API_ENCRYPTION_KEY)) throw new Error('Configure both Airline API settings or neither');
  const coordinationUrl = env.CALLING_APP_COORDINATION_URL || env.LARAVEL_STAFF_API_BASE_URL || env.AIRLINE_API_BASE_URL;
  const coordinationConfigured = Boolean(env.CALLING_APP_NODE_ID || env.CALLING_APP_CLUSTER_SECRET || env.CALLING_APP_COORDINATION_URL);
  if (coordinationConfigured && (!env.CALLING_APP_NODE_ID || !coordinationUrl)) throw new Error('Configure CALLING_APP_NODE_ID and an Admin API base URL to enable shared coordination');
  if (coordinationConfigured && Buffer.byteLength(env.CALLING_APP_CLUSTER_SECRET, 'utf8') < 32) throw new Error('Shared API coordination requires a CALLING_APP_CLUSTER_SECRET of at least 32 characters');
  if (!coordinationConfigured && env.CALLING_APP_CLUSTER_SECRET) throw new Error('CALLING_APP_CLUSTER_SECRET requires CALLING_APP_NODE_ID');
  if (env.AIRLINE_API_ENCRYPTION_KEY && Buffer.byteLength(env.AIRLINE_API_ENCRYPTION_KEY, 'utf8') !== 32) throw new Error('Airline API encryption key must be 32 bytes');
  if (env.TURN_SHARED_SECRET_FILE) {
    if (env.TURN_SHARED_SECRET) throw new Error('Configure only one TURN secret source');
    env.TURN_SHARED_SECRET = readFileSync(env.TURN_SHARED_SECRET_FILE, 'utf8').trim();
    if (env.TURN_SHARED_SECRET.length < 32) throw new Error('TURN secret file must contain at least 32 characters');
  }
  const hasStaticTurnUsername = env.TURN_USERNAME.length > 0;
  const hasStaticTurnPassword = env.TURN_PASSWORD.length > 0;
  if (hasStaticTurnUsername !== hasStaticTurnPassword) throw new Error('Static TURN authentication requires both TURN_USERNAME and TURN_PASSWORD');
  const hasStaticTurnCredentials = hasStaticTurnUsername && hasStaticTurnPassword;
  if (hasStaticTurnCredentials && env.TURN_SHARED_SECRET) throw new Error('Configure either static TURN credentials or a TURN shared secret, not both');
  if ((hasStaticTurnCredentials || env.TURN_SHARED_SECRET) && !env.TURN_URLS.length) throw new Error('TURN credentials require TURN_URLS');
  if (env.TURN_URLS.length && !hasStaticTurnCredentials && !env.TURN_SHARED_SECRET) throw new Error('TURN_URLS require TURN credentials');
  if (env.ICE_TRANSPORT_POLICY === 'relay' && (!env.TURN_URLS.length || (!hasStaticTurnCredentials && !env.TURN_SHARED_SECRET))) throw new Error('Relay policy requires TURN URLs and credentials');
  if (env.SECURE_COOKIES && env.APP_ORIGINS.some(origin => !origin.startsWith('https://'))) throw new Error('Secure cookie mode requires HTTPS origins');
  return env;
}
export type Env = ReturnType<typeof readEnv>;
