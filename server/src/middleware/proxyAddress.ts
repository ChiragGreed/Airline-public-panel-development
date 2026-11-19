import { isIP } from 'node:net';
import type { IncomingHttpHeaders } from 'node:http';
const normalize = (ip: string) => ip.startsWith('::ffff:') ? ip.slice(7) : ip;
// The final trusted ingress must overwrite X-Forwarded-For with one validated address.
export function proxyAddress(remote: string | undefined, headers: IncomingHttpHeaders, trusted: readonly string[] = []): string {
  const peer = normalize(remote ?? 'unknown');
  const forwarded = headers['x-forwarded-for'];
  if (trusted.map(normalize).includes(peer) && typeof forwarded === 'string' && isIP(forwarded)) return normalize(forwarded);
  return peer;
}
