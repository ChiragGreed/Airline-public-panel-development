import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { readEnv } from '../src/config/env.js';
describe('foundation server', () => {
  it('reads the ringing deadline in whole seconds and rejects milliseconds or unit suffixes', () => {
    expect(readEnv({ RING_TIMEOUT_SECONDS: '30' }).RING_TIMEOUT_SECONDS).toBe(30);
    for (const value of ['60000', '30.5', '60s', '0']) expect(() => readEnv({ RING_TIMEOUT_SECONDS: value })).toThrow();
  });
  it('exposes minimal liveness', async () => {
    const response = await request(createApp()).get('/health/live');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
  it('does not claim application readiness', async () => {
    expect((await request(createApp()).get('/health/ready')).status).toBe(503);
  });
  it('has no unauthenticated receiver API', async () => {
    expect((await request(createApp()).get('/api/receivers/available')).status).toBe(404);
  });
  it('fails closed in production', () => {
    expect(() => readEnv({ NODE_ENV: 'production' })).toThrow('Production startup disabled');
  });
  it('rejects invalid ports', () => {
    expect(() => readEnv({ PORT: '0' })).toThrow();
  });
  it('requires an instance ID and shared secret when Admin API coordination is configured', () => {
    const adminApi = 'https://admin.example.test/admin/';
    expect(() => readEnv({ CALLING_APP_COORDINATION_URL: adminApi, CALLING_APP_NODE_ID: 'airline-node' })).toThrow('CALLING_APP_CLUSTER_SECRET');
    expect(() => readEnv({ CALLING_APP_COORDINATION_URL: adminApi, CALLING_APP_CLUSTER_SECRET: 'x'.repeat(32) })).toThrow('CALLING_APP_NODE_ID');
    expect(readEnv({
      CALLING_APP_COORDINATION_URL: adminApi,
      CALLING_APP_NODE_ID: 'airline-node',
      CALLING_APP_CLUSTER_SECRET: 'x'.repeat(32),
    }).CALLING_APP_COORDINATION_NAMESPACE).toBe('calling_app');
    expect(() => readEnv({ CALLING_APP_NODE_ID: 'receiver-node', CALLING_APP_CLUSTER_SECRET: 'x'.repeat(32) })).toThrow('Admin API base URL');
  });
});
