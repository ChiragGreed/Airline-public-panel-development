import { createHash } from 'node:crypto';
import { AuthError } from '../services/authError.js';
interface Bucket { count: number; expiresAt: number }
export class AuthRateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  constructor(private readonly now: () => number = Date.now) {}
  consume(key: string, limit: number, windowMs: number) {
    this.prune();
    const digest = createHash('sha256').update(key).digest('hex');
    let bucket = this.buckets.get(digest);
    if (!bucket) {
      if (this.buckets.size >= 10000) throw new AuthError(429, 'RATE_LIMITED', 'Too many requests. Try again later.');
      bucket = { count: 0, expiresAt: this.now() + windowMs };
      this.buckets.set(digest, bucket);
    }
    bucket.count++;
    if (bucket.count > limit) throw new AuthError(429, 'RATE_LIMITED', 'Too many requests. Try again later.');
  }
  prune() {
    for (const [key, bucket] of this.buckets) if (bucket.expiresAt <= this.now()) this.buckets.delete(key);
  }
}
