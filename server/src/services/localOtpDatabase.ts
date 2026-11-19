import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import type { OtpEmailSender, OtpContext } from './emailOtpSender.js';
/** Explicitly local-only: raw codes are inspectable by a developer via the DB CLI. */
export class LocalOtpDatabase implements OtpEmailSender {
  private readonly db: DatabaseSync;
  constructor(path: string, nodeEnv: string, private readonly now: () => number = Date.now) {
    if (nodeEnv === 'production') throw new Error('Local database OTP mode forbidden in production');
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA busy_timeout = 5000; CREATE TABLE IF NOT EXISTS login_otp (challenge_id TEXT PRIMARY KEY, email TEXT NOT NULL, code TEXT NOT NULL, expires_at INTEGER NOT NULL)');
    if (path !== ':memory:') chmodSync(path, 0o600);
    // Challenges are process-bound, so persisted codes from older boots cannot authenticate.
    this.db.exec('DELETE FROM login_otp');
  }
  async sendCode(email: string, code: string, _ttl: number, context?: OtpContext) {
    if (!context) throw new Error('OTP challenge context required');
    this.prune();
    this.db.prepare('INSERT OR REPLACE INTO login_otp VALUES (?, ?, ?, ?)').run(context.challengeId, email, code, context.expiresAt);
  }
  verifyCode(id: string, code: string): boolean {
    this.prune();
    const record = this.db.prepare('SELECT code FROM login_otp WHERE challenge_id = ?').get(id);
    if (!record || typeof record.code !== 'string') return false;
    const given = Buffer.from(code); const expected = Buffer.from(record.code);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
    this.removeCode(id);
    return true;
  }
  removeCode(id: string) { this.db.prepare('DELETE FROM login_otp WHERE challenge_id = ?').run(id); }
  previewCode(id: string): string | undefined {
    this.prune();
    const row = this.db.prepare('SELECT code FROM login_otp WHERE challenge_id = ?').get(id);
    return typeof row?.code === 'string' ? row.code : undefined;
  }
  prune() { this.db.prepare('DELETE FROM login_otp WHERE expires_at <= ?').run(this.now()); }
  close() { this.db.close(); }
}
