import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
if (process.env.NODE_ENV === 'production' || process.env.OTP_DELIVERY_MODE !== 'database') throw new Error('OTP inspection requires local database mode');
const email = process.argv[2]?.trim().toLowerCase();
if (!email) throw new Error('Usage: npm run auth:otp -- user@example.test');
const path = resolve(process.env.LOCAL_OTP_DB_FILE ?? '../secrets/local-auth.sqlite');
if (!existsSync(path)) throw new Error('No local OTP database. Start the backend and submit your password first.');
const db = new DatabaseSync(path, { readOnly: true });
try {
  const record = db.prepare('SELECT code, expires_at FROM login_otp WHERE email = ? AND expires_at > ? ORDER BY expires_at DESC LIMIT 1').get(email, Date.now());
  if (!record) throw new Error('No active code for this account. Submit your password first.');
  console.log('Local development OTP:', record.code);
  console.log('Expires:', new Date(Number(record.expires_at)).toISOString());
} finally { db.close(); }
