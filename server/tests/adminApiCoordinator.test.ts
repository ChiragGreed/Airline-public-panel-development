import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminApiCoordinator } from '../src/services/adminApiCoordinator.js';

const secret = 'coordination-test-secret-with-at-least-32-bytes';

function installAdminApi() {
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ code: 200, data: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('Admin API coordination client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('signs the action and exact request body for the Admin endpoint', async () => {
    const fetchMock = installAdminApi();
    const coordinator = new AdminApiCoordinator({
      baseUrl: 'https://admin.example.test/admin/',
      namespace: 'calling_app',
      instanceId: 'airline-node',
      pollMs: 1000,
      clusterSecret: secret,
    });

    await coordinator.checkSchema();

    const [url, options] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe('https://admin.example.test/admin/api/calling-app/coordination/health');
    expect(options?.method).toBe('POST');
    const body = String(options?.body);
    const payload = JSON.parse(body) as { action: string; instanceId: string; requestId: string };
    expect(payload).toMatchObject({ action: 'health', namespace: 'calling_app', instanceId: 'airline-node' });
    const headers = new Headers(options?.headers);
    const timestamp = headers.get('X-Calling-App-Timestamp');
    const nonce = headers.get('X-Calling-App-Nonce');
    expect(timestamp).toMatch(/^\d+$/);
    expect(nonce).toMatch(/^[0-9a-f-]{36}$/i);
    expect(headers.get('X-Calling-App-Signature')).toBe(createHmac('sha256', secret)
      .update(`${timestamp}\n${nonce}\nPOST\nhealth\n${body}`)
      .digest('hex'));
  });

  it('encrypts receiver identity before sending it to the shared Admin database', async () => {
    const fetchMock = installAdminApi();
    const coordinator = new AdminApiCoordinator({
      baseUrl: 'https://admin.example.test/admin/',
      namespace: 'calling_app',
      instanceId: 'inline-node',
      pollMs: 1000,
      clusterSecret: secret,
    });
    const identity = { displayName: 'Sensitive Receiver Name', role: 'RECEIVER' };

    await coordinator.registerPresence({
      receiverEndpointId: 'desk-48',
      userId: 'receiver-48',
      socketId: 'socket-1',
      state: 'ONLINE',
      identity,
    });

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      identity: { iv: string; tag: string; data: string };
    };
    expect(body.identity).toEqual(expect.objectContaining({ iv: expect.any(String), tag: expect.any(String), data: expect.any(String) }));
    expect(JSON.stringify(body)).not.toContain(identity.displayName);
  });

  it('resolves receiver location through the signed Admin API using the server-observed client address', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
      code: 200,
      data: { locationId: '48', locationName: 'L-3A' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const coordinator = new AdminApiCoordinator({
      baseUrl: 'https://admin.example.test/admin/',
      namespace: 'calling_app',
      instanceId: 'inline-node',
      pollMs: 1000,
      clusterSecret: secret,
    });

    await expect(coordinator.resolveReceiverLocation('530', '203.0.113.12'))
      .resolves.toEqual({ locationId: '48', locationName: 'L-3A' });
    const payload = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      action: string; userId: string; clientAddress: string;
    };
    expect(payload).toMatchObject({ action: 'receiver/location', userId: '530', clientAddress: '203.0.113.12' });
  });

  it('reports the rejected HTTP status without exposing the Admin response body', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('sensitive Admin diagnostics', { status: 401 })));
    const coordinator = new AdminApiCoordinator({
      baseUrl: 'https://admin.example.test/admin/',
      namespace: 'calling_app',
      instanceId: 'inline-node',
      pollMs: 1000,
      clusterSecret: secret,
    });

    await expect(coordinator.checkSchema()).rejects.toMatchObject({
      message: 'Admin coordination API rejected the request with HTTP 401',
    });
  });

  it('reports non-JSON Admin responses without exposing their body', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('<html>Airline Panel</html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    })));
    const coordinator = new AdminApiCoordinator({
      baseUrl: 'https://admin.example.test/',
      namespace: 'calling_app',
      instanceId: 'inline-node',
      pollMs: 1000,
      clusterSecret: secret,
    });

    await expect(coordinator.checkSchema()).rejects.toMatchObject({
      message: 'Admin coordination API returned a non-JSON response. Check CALLING_APP_COORDINATION_URL and Apache API routing.',
    });
  });

  it('preserves an unmapped receiver address instead of assigning a default location', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
      code: 200,
      data: null,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
    const coordinator = new AdminApiCoordinator({
      baseUrl: 'https://admin.example.test/admin/',
      namespace: 'calling_app',
      instanceId: 'inline-node',
      pollMs: 1000,
      clusterSecret: secret,
    });

    await expect(coordinator.resolveReceiverLocation('530', '203.0.113.12')).resolves.toBeNull();
  });

  it('retries a transient request with the same idempotency key and payload', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('temporary network failure'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 200, data: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }));
    vi.stubGlobal('fetch', fetchMock);
    const coordinator = new AdminApiCoordinator({
      baseUrl: 'https://admin.example.test/admin/',
      namespace: 'calling_app',
      instanceId: 'airline-node',
      pollMs: 1000,
      clusterSecret: secret,
    });

    await coordinator.touchInstance();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = fetchMock.mock.calls[0]?.[1];
    const second = fetchMock.mock.calls[1]?.[1];
    expect(first?.body).toBe(second?.body);
    expect(JSON.parse(String(first?.body)).requestId).toBe(JSON.parse(String(second?.body)).requestId);
    expect(new Headers(first?.headers).get('X-Calling-App-Nonce')).not.toBe(new Headers(second?.headers).get('X-Calling-App-Nonce'));
  });
});
