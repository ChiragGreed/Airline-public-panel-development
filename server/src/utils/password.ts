import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
export const scryptOptions = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, Buffer.from(salt, 'hex'), 64, scryptOptions, (error, key) => {
      if (error) reject(error); else resolve(key);
    });
  });
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return { salt, passwordHash: (await derive(password, salt)).toString('hex') };
}
export async function verifyPassword(password: string, salt: string, passwordHash: string) {
  const key = await derive(password, salt);
  const expected = Buffer.from(passwordHash, 'hex');
  return expected.length === key.length && timingSafeEqual(expected, key);
}
