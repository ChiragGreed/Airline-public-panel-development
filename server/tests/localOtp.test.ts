import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { LocalOtpDatabase } from '../src/services/localOtpDatabase.js';
import { AuthService } from '../src/services/authService.js';
import { readEnv } from '../src/config/env.js';
import { createAuthOptions } from '../src/config/authBootstrap.js';
import pino from 'pino';
const folders: string[] = [];
afterEach(() => { for (const path of folders.splice(0)) rmSync(path, { recursive: true, force: true }); });
describe('local database verification', () => {
  it.each([
    ['development', 'true', true], ['development', 'false', false], ['test', 'true', false],
  ] as const)('gates local preview for environment %s and flag %s', async (nodeEnv, preview, enabled) => {
    const folder = mkdtempSync(join(tmpdir(), 'calling-app-otp-')); folders.push(folder);
    const users = join(folder, 'users.json'); const path = join(folder, 'auth.sqlite');
    writeFileSync(users, JSON.stringify([{ userId: randomUUID(), displayName: 'Local', email: 'local@example.test', role: 'CALLER', authorizedReceiverIds: [], salt: '0'.repeat(32), passwordHash: '0'.repeat(128), disabled: false }]));
    const options = await createAuthOptions(readEnv({ NODE_ENV: nodeEnv, LOCAL_SHOW_OTP: preview, AUTH_MODE: 'development', OTP_DELIVERY_MODE: 'database', DEV_USERS_FILE: users, ADMIN_DIRECTORY_FILE: join(folder, 'directory.json'), LOCAL_OTP_DB_FILE: path, SMTP_USER: '', SMTP_PASSWORD: '' }), pino({ level: 'silent' }));
    expect(options.service).toBeDefined();
    expect(options.adminDirectory).toBeDefined();
    expect(options.emailDelivery).toBe('database');
    expect(existsSync(path)).toBe(true);
    expect(Boolean(options.localCodePreview)).toBe(enabled);
    options.service?.close();
  });
  it('writes a real SQLite code, verifies it once and never returns it from login', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'calling-app-otp-')); folders.push(folder);
    const path = join(folder, 'auth.sqlite'); const sender = new LocalOtpDatabase(path, 'test');
    const principal = { userId: randomUUID(), displayName: 'Local User', email: 'local@example.test', role: 'CALLER' as const, authorizedReceiverIds: ['receiver-1'] };
    const auth = new AuthService({ verifyPassword: async () => principal }, sender, { otpTtlSeconds: 300, sessionTtlSeconds: 1800, sessionIdleSeconds: 900 });
    const login = await auth.login(principal.email, 'test-input', 'test-ip');
    const db = new DatabaseSync(path, { readOnly: true });
    const record = db.prepare('SELECT code FROM login_otp WHERE challenge_id = ?').get(login.challenge.challengeId);
    expect(typeof record?.code).toBe('string');
    expect(login.challenge).not.toHaveProperty('code');
    const session = auth.verify(login.challenge.challengeId, login.binding, String(record?.code), 'test-ip');
    expect(auth.authenticate(session.token).userId).toBe(principal.userId);
    expect(db.prepare('SELECT code FROM login_otp').get()).toBeUndefined();
    expect(() => auth.verify(login.challenge.challengeId, login.binding, String(record?.code), 'test-ip')).toThrow();
    db.close(); auth.close();
  });
  it('uses the database as an authoritative verifier, not only the in-memory digest', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'calling-app-otp-')); folders.push(folder);
    const path = join(folder, 'auth.sqlite'); const sender = new LocalOtpDatabase(path, 'test');
    const auth = new AuthService({ verifyPassword: async () => ({ userId: randomUUID(), displayName: 'Local', email: 'local@example.test', role: 'CALLER', authorizedReceiverIds: [] }) }, sender, { otpTtlSeconds: 300, sessionTtlSeconds: 1800, sessionIdleSeconds: 900 });
    const login = await auth.login('local@example.test', 'test-input', 'ip');
    const db = new DatabaseSync(path);
    const record = db.prepare('SELECT code FROM login_otp').get();
    db.prepare('DELETE FROM login_otp').run();
    expect(() => auth.verify(login.challenge.challengeId, login.binding, String(record?.code), 'ip')).toThrow('Code is incorrect');
    db.close(); auth.close();
  });
  it('expires, rotates and removes local records', async () => {
    let now = 1000; const sender = new LocalOtpDatabase(':memory:', 'test', () => now);
    await sender.sendCode('local@example.test', '123456', 300, { challengeId: 'first', expiresAt: 2000 });
    await sender.sendCode('local@example.test', '654321', 300, { challengeId: 'first', expiresAt: 2000 });
    expect(sender.verifyCode('first', '123456')).toBe(false);
    expect(sender.verifyCode('first', '654321')).toBe(true);
    await sender.sendCode('local@example.test', '123456', 300, { challengeId: 'second', expiresAt: 2000 });
    now = 2000; expect(sender.verifyCode('second', '123456')).toBe(false);
    sender.close();
  });
  it('blocks local-mode construction and production startup', () => {
    expect(() => new LocalOtpDatabase(':memory:', 'production')).toThrow('forbidden');
    expect(() => readEnv({ NODE_ENV: 'production', OTP_DELIVERY_MODE: 'database' })).toThrow('Production startup disabled');
  });
});
