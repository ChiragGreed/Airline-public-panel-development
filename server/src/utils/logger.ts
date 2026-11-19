import pino from 'pino';
export function createLogger(level: string) {
  return pino({
    level,
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', 'password', 'token', 'code', 'otp', 'binding', 'passwordHash', 'salt', 'SMTP_PASSWORD', 'reconnectToken', 'credential', 'sdp', 'candidate'],
      censor: '[REDACTED]',
    },
  });
}
