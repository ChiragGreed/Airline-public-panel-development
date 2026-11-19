import { randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { z } from 'zod';
import { userRoleSchema } from '@calling-app/contracts';
import { developmentUsersSchema, developmentUserSchema } from '../src/integration/developmentIdentityProvider.js';
import { hashPassword } from '../src/utils/password.js';

if (process.env.NODE_ENV === 'production') throw new Error('Development provisioning forbidden in production');
if (!process.stdin.isTTY) throw new Error('Run interactively; passwords must not be passed as command-line arguments.');
let muted = false;
const output = new Writable({
  write(chunk, _encoding, callback) {
    if (!muted) process.stdout.write(chunk);
    callback();
  },
});
const prompt = createInterface({ input: process.stdin, output, terminal: true });
async function secret(label: string) {
  process.stdout.write(label);
  muted = true;
  try { return await prompt.question(''); }
  finally { muted = false; process.stdout.write('\n'); }
}
try {
  const email = z.email().max(254).parse((await prompt.question('Email: ')).trim().toLowerCase());
  const displayName = z.string().min(1).max(100).parse((await prompt.question('Display name: ')).trim());
  const role = userRoleSchema.parse((await prompt.question('Role (CALLER / RECEIVER / ADMIN): ')).trim().toUpperCase());
  const authorizedReceiverIds = (await prompt.question('Allowed receiver IDs (comma-separated): ')).split(',').map((id) => id.trim()).filter(Boolean);
  const assignedReceiverId = role === 'RECEIVER' ? (await prompt.question('Assigned receiver ID: ')).trim() : undefined;
  const password = z.string().min(12).max(128).parse(await secret('Password (12–128 characters, hidden): '));
  if (password !== await secret('Confirm password (hidden): ')) throw new Error('Passwords do not match');
  const path = resolve(import.meta.dirname, '../../secrets/dev-users.json');
  let users: z.infer<typeof developmentUsersSchema> = [];
  try { users = developmentUsersSchema.parse(JSON.parse(await readFile(path, 'utf8'))); }
  catch (error) { if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw new Error('Existing users file is invalid; refusing to overwrite it', { cause: error }); }
  if (users.some((user) => user.email === email)) throw new Error('Account already exists; refusing to overwrite it');
  const user = developmentUserSchema.parse({
    userId: randomUUID(), email, displayName, role, authorizedReceiverIds,
    ...(assignedReceiverId ? { assignedReceiverId } : {}), ...await hashPassword(password),
  });
  const updated = developmentUsersSchema.parse([...users, user]);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(updated, null, 2) + '\n', { mode: 0o600 });
  console.log('Development account created. Restart the backend to load updated accounts.');
} catch (error) {
  // Zod errors can include input details; never print the error object.
  console.error(error instanceof z.ZodError ? 'Invalid account input. Check email, role, receiver assignment and password length.' : error instanceof Error ? error.message : 'Account creation failed');
  process.exitCode = 1;
} finally { prompt.close(); }

