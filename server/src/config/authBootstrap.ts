import type { Logger } from 'pino';
import type { Env } from './env.js';
import { DevelopmentIdentityProvider } from '../integration/developmentIdentityProvider.js';
import { SmtpOtpSender } from '../services/emailOtpSender.js';
import { AuthService } from '../services/authService.js';
import type { AuthRoutesOptions } from '../routes/auth.js';
import { LocalOtpDatabase } from '../services/localOtpDatabase.js';
import { iceConfiguration } from '../services/iceConfiguration.js';
import { AdminDirectory } from '../services/adminDirectory.js';
import { AirlineApi } from '../services/airlineApi.js';
import { LaravelStaffApi } from '../services/laravelStaffApi.js';
export async function createAuthOptions(env: Env, logger: Logger): Promise<AuthRoutesOptions> {
  const smtpConfigured = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD && env.SMTP_FROM);
  const options: AuthRoutesOptions = {
    mediaConfiguration: (call, identity) => iceConfiguration(env, call, identity),
    allowedOrigins: env.APP_ORIGINS,
    secureCookies: env.SECURE_COOKIES || env.NODE_ENV === 'production',
    trustedProxyIps: env.TRUSTED_PROXY_IPS,
    otpTtlSeconds: env.OTP_TTL_SECONDS,
    sessionTtlSeconds: env.SESSION_TTL_SECONDS,
    emailDelivery: env.OTP_DELIVERY_MODE === 'database' ? 'database' : smtpConfigured ? env.SMTP_HOST === 'sandbox.smtp.mailtrap.io' ? 'mailtrap' : 'smtp' : 'unconfigured',
  };
  const staffBaseUrl = env.LARAVEL_STAFF_API_BASE_URL || env.AIRLINE_API_BASE_URL;
  if (staffBaseUrl) options.staff = new LaravelStaffApi(staffBaseUrl);
  if (env.AUTH_MODE === 'disabled' || (env.OTP_DELIVERY_MODE === 'smtp' && !smtpConfigured)) {
    logger.info('Login unavailable until identity and selected OTP transport are configured');
    return options;
  }
  try {
    const provider = await DevelopmentIdentityProvider.fromFile(env.DEV_USERS_FILE, env.NODE_ENV);
    if (env.AIRLINE_API_BASE_URL && env.AIRLINE_API_ENCRYPTION_KEY) {
      options.airline = { api: new AirlineApi(env.AIRLINE_API_BASE_URL, env.AIRLINE_API_ENCRYPTION_KEY) };
    }
    const sender = env.OTP_DELIVERY_MODE === 'database' ? new LocalOtpDatabase(env.LOCAL_OTP_DB_FILE, env.NODE_ENV) : new SmtpOtpSender(env);
    if (env.NODE_ENV === 'development' && env.LOCAL_SHOW_OTP && sender instanceof LocalOtpDatabase) {
      options.localCodePreview = (id) => sender.previewCode(id);
    }
    options.service = new AuthService(provider, sender, {
      otpTtlSeconds: env.OTP_TTL_SECONDS, sessionTtlSeconds: env.SESSION_TTL_SECONDS, sessionIdleSeconds: env.SESSION_IDLE_SECONDS,
    }, (event, userId) => logger.info({ event, userId, result: event.includes('rejected') || event.includes('failed') ? 'failure' : 'success' }, 'Authentication audit'));
    logger.info({ delivery: env.OTP_DELIVERY_MODE, airlinePanelEnabled: Boolean(options.airline) }, 'Development password and OTP verification enabled');
    try {
      options.adminDirectory = await AdminDirectory.load(env.ADMIN_DIRECTORY_FILE, env.DEV_USERS_FILE, provider, env.NODE_ENV);
      options.adminAudit = (action, actorId, targetId, requestId) => logger.info({ event: 'admin.' + action, actorId, targetId, requestId }, 'Administration audit');
    } catch { logger.error('Administration unavailable: check the directory file.'); }
  } catch {
    // Never log parsing errors containing identity records or SMTP credentials.
    logger.error('Development authentication unavailable: check the users file and selected OTP transport');
  }
  return options;
}
