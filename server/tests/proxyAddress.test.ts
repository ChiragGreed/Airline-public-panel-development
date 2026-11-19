import { describe, expect, it } from 'vitest';
import { proxyAddress } from '../src/middleware/proxyAddress.js';
import { readEnv } from '../src/config/env.js';
describe('HTTPS deployment boundaries', () => {
  it('trusts a single forwarded address only from an exact configured proxy', () => {
    expect(proxyAddress('::ffff:172.30.50.3', { 'x-forwarded-for': '203.0.113.7' }, ['172.30.50.3'])).toBe('203.0.113.7');
    expect(proxyAddress('198.51.100.8', { 'x-forwarded-for': '203.0.113.7' }, ['172.30.50.3'])).toBe('198.51.100.8');
    for (const value of ['203.0.113.7, 198.51.100.8', 'invalid', '']) expect(proxyAddress('172.30.50.3', { 'x-forwarded-for': value }, ['172.30.50.3'])).toBe('172.30.50.3');
  });
  it('requires HTTPS origins for secure cookies and configured TURN for relay mode', () => {
    expect(() => readEnv({ SECURE_COOKIES: 'true' })).toThrow('HTTPS');
    expect(readEnv({ SECURE_COOKIES: 'true', APP_ORIGINS: 'https://calls.example.test' }).SECURE_COOKIES).toBe(true);
    expect(() => readEnv({ ICE_TRANSPORT_POLICY: 'relay' })).toThrow('Relay');
    expect(() => readEnv({ TRUSTED_PROXY_IPS: 'true' })).toThrow();
  });
});
