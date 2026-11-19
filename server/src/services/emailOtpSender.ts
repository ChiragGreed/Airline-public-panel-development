import nodemailer from 'nodemailer';
import type { Env } from '../config/env.js';
export interface OtpEmailSender {
  sendCode(email: string, code: string, expiresInSeconds: number, context?: OtpContext): Promise<void>;
  verifyCode?(challengeId: string, code: string): boolean;
  removeCode?(challengeId: string): void;
  prune?(): void;
  close?(): void;
}
export interface OtpContext { challengeId: string; expiresAt: number }
export class SmtpOtpSender implements OtpEmailSender {
  private readonly transport;
  constructor(private readonly env: Env) {
    if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD || !env.SMTP_FROM) {
      throw new Error('SMTP configuration incomplete');
    }
    this.transport = nodemailer.createTransport({
      host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE,
      requireTLS: !env.SMTP_SECURE,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
      tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
      logger: false, debug: false, disableFileAccess: true, disableUrlAccess: true,
    });
  }
  async sendCode(email: string, code: string, expiresInSeconds: number) {
    const message = await this.transport.sendMail({
      from: this.env.SMTP_FROM, to: email, subject: 'Your Calling App sign-in verification code',
      text: 'Your Calling App sign-in code is ' + code + '.\n\nIt expires in ' + Math.ceil(expiresInSeconds / 60) + ' minutes. Use it only for the sign-in you started.\n\nIf you did not request this code, ignore this email.',
    });
    if (!message.accepted?.length || message.rejected?.length) throw new Error('EMAIL_NOT_ACCEPTED');
  }
}
