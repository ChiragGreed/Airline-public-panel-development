import { randomBytes, createCipheriv, createDecipheriv, createHash } from 'node:crypto';
import { readFile, writeFile, readdir, mkdir, lstat, mkdtemp, rm } from 'node:fs/promises';
import { resolve, relative, join, basename, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync, gunzipSync } from 'node:zlib';
import { DatabaseSync, backup } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const stamp = () => new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
function safePath(path) {
  if (typeof path !== 'string' || path.includes('\\') || path.startsWith('/') || path.includes(':') || path.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('Unsafe backup path');
  return path;
}
async function decode(archive, keyPath) {
  const envelope = JSON.parse(await readFile(archive, 'utf8'));
  if (envelope.format !== 'calling-app-backup-v1' || envelope.algorithm !== 'AES-256-GCM') throw new Error('Unsupported backup format');
  const key = Buffer.from((await readFile(keyPath, 'utf8')).trim(), 'hex');
  if (key.length !== 32) throw new Error('Invalid backup key');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
  decipher.setAAD(Buffer.from(envelope.format));
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  const payload = JSON.parse(gunzipSync(Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, 'base64')), decipher.final()])).toString('utf8'));
  const seen = new Set();
  if (!Array.isArray(payload.files)) throw new Error('Invalid backup contents');
  for (const file of payload.files) {
    safePath(file.path);
    if (seen.has(file.path)) throw new Error('Duplicate backup path');
    seen.add(file.path);
    if (hash(Buffer.from(file.contents, 'base64')) !== file.sha256) throw new Error('Backup content verification failed');
  }
  return payload;
}
async function create() {
  const id = stamp();
  const archive = join(root, 'backups', `local-private-${id}.encrypted.json`);
  const keyPath = join(root, 'secrets/backup-keys', `local-private-${id}.key`);
  const staging = await mkdtemp(join(tmpdir(), 'calling-app-backup-'));
  const files = [];
  try {
    async function collect(path) {
      const info = await lstat(path);
      if (info.isSymbolicLink()) throw new Error('Backup refuses symbolic links');
      const name = relative(root, path).split(sep).join('/');
      if (/^secrets\/(backup-keys|restored)(\/|$)/.test(name) || /(?:-wal|-shm|-journal)$/.test(name)) return;
      if (info.isDirectory()) {
        for (const entry of await readdir(path)) await collect(join(path, entry));
      } else if (info.isFile()) {
        let bytes;
        if (/\.(sqlite|db)$/.test(name)) {
          const snapshot = join(staging, `snapshot-${files.length}.sqlite`);
          const database = new DatabaseSync(path, { readOnly: true });
          try { await backup(database, snapshot); } finally { database.close(); }
          bytes = await readFile(snapshot);
        } else { bytes = await readFile(path); }
        files.push({ path: safePath(name), sha256: hash(bytes), contents: bytes.toString('base64') });
      }
    }
    for (const name of ['secrets', 'infrastructure/certs', 'local_cred.txt']) await collect(join(root, name));
    for (const name of await readdir(root)) if ((name === '.env' || name.startsWith('.env.')) && !name.endsWith('.example')) await collect(join(root, name));
    const key = randomBytes(32); const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from('calling-app-backup-v1'));
    const plaintext = gzipSync(Buffer.from(JSON.stringify({ createdAt: new Date().toISOString(), files })));
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    await mkdir(join(root, 'backups'), { recursive: true });
    await mkdir(join(root, 'secrets/backup-keys'), { recursive: true, mode: 0o700 });
    await writeFile(keyPath, key.toString('hex') + '\n', { mode: 0o600, flag: 'wx' });
    await writeFile(archive, JSON.stringify({ format: 'calling-app-backup-v1', algorithm: 'AES-256-GCM', iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64') }) + '\n', { mode: 0o600, flag: 'wx' });
    const verified = await decode(archive, keyPath);
    if (verified.files.length !== files.length) throw new Error('Backup verification failed');
    console.log(`Encrypted and verified ${files.length} files.\nArchive: ${relative(root, archive)}\nPrivate key (do not commit): ${relative(root, keyPath)}`);
  } finally {
    const checked = resolve(staging);
    if (!checked.startsWith(resolve(tmpdir()) + sep) || !basename(checked).startsWith('calling-app-backup-')) {
      console.error('Refused unsafe staging cleanup path.'); process.exitCode = 1;
    } else {
      await rm(checked, { recursive: true, force: true });
    }
  }
}
try {
  const [operation = 'create', archive, keyPath] = process.argv.slice(2);
  if (operation === 'create') await create();
  else if ((operation === 'verify' || operation === 'restore') && archive && keyPath) {
    const payload = await decode(resolve(archive), resolve(keyPath));
    if (operation === 'restore') {
      const destination = join(root, 'secrets/restored', stamp());
      await mkdir(destination, { recursive: true, mode: 0o700 });
      for (const file of payload.files) {
        const target = resolve(destination, file.path);
        if (!target.startsWith(destination + sep)) throw new Error('Unsafe restore path');
        await mkdir(resolve(target, '..'), { recursive: true, mode: 0o700 });
        await writeFile(target, Buffer.from(file.contents, 'base64'), { mode: 0o600, flag: 'wx' });
      }
      console.log(`Restored ${payload.files.length} verified files to ${relative(root, destination)}. Existing application files were not overwritten.`);
    } else console.log(`Verified ${payload.files.length} encrypted files.`);
  } else throw new Error('Use create, verify <archive> <keyfile>, or restore <archive> <keyfile>');
} catch {
  console.error('Backup operation failed. Check paths, permissions and key; encrypted content may be damaged. Sensitive details are suppressed.');
  process.exitCode = 1;
}
