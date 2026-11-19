import { afterEach, describe, expect, it, vi } from 'vitest';
import { LaravelStaffApi } from '../src/services/laravelStaffApi.js';

describe('Laravel staff location binding', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('validates a borrowed Inline JWT at Admin and never revokes the Inline login on Calling App logout', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      uniqid: 530,
      usrnme: 'inline-receiver',
      firnme: 'Inline',
      lstnme: 'Receiver',
      usreml: 'receiver@example.test',
      usrrol: 6,
      status: 1,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const inlineToken = 'existing-inline-panel-jwt-token';
    const verified = await staff.verifySessionToken(inlineToken);

    expect(verified).toMatchObject({
      adminUserId: '530',
      principal: {
        userId: 'laravel-staff-530',
        displayName: 'Inline Receiver',
        role: 'RECEIVER',
        assignedReceiverId: 'laravel-staff-530',
        email: 'receiver@example.test',
      },
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://admin.example.test/admin/api/user');
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'GET',
      headers: { Authorization: 'Bearer ' + inlineToken },
    });

    const challengeId = 'c65c21bf-54d8-4236-ae63-69713c50ab40';
    const sessionToken = 'calling-app-session-token';
    const binding = 'browser-bound-challenge';
    const identity = {
      userId: verified.principal.userId,
      displayName: verified.principal.displayName,
      role: 'RECEIVER' as const,
      authorizedReceiverIds: [verified.principal.assignedReceiverId!],
      assignedReceiverId: verified.principal.assignedReceiverId!,
      expiresAt: Date.now() + 60_000,
    };
    staff.keepForChallenge(challengeId, verified.principal, inlineToken, binding, Date.now() + 60_000, verified.adminUserId, false);
    staff.complete(challengeId, sessionToken, identity);
    expect(staff.adminUserIdForSession(sessionToken)).toBe('530');
    await staff.revoke(sessionToken);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retains the Admin-validated call address on the Calling App receiver session', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const validated = vi.spyOn(staff, 'resolveReceiverCallLocation')
      .mockResolvedValue({ locationId: '48', locationName: 'VR L4' });
    const principal = {
      userId: 'laravel-staff-530', displayName: 'Inline Receiver', email: 'receiver@example.test',
      role: 'RECEIVER' as const, authorizedReceiverIds: ['laravel-staff-530'], assignedReceiverId: 'laravel-staff-530',
    };
    const challengeId = 'c65c21bf-54d8-4236-ae63-69713c50ab40';
    const sessionToken = 'calling-app-session-token';
    const identity = {
      userId: principal.userId, displayName: principal.displayName, role: 'RECEIVER' as const,
      authorizedReceiverIds: ['laravel-staff-530'], assignedReceiverId: 'laravel-staff-530',
      expiresAt: Date.now() + 60_000,
    };
    staff.keepForChallenge(
      challengeId, principal, 'inline-admin-token', 'browser-binding', Date.now() + 60_000, '530', false,
      { callId: '278', clientAddress: '10.66.92.129' },
    );
    staff.complete(challengeId, sessionToken, identity);

    await expect(staff.resolveCallLocationForSession(sessionToken)).resolves.toEqual({
      locationId: '48', locationName: 'VR L4',
    });
    expect(validated).toHaveBeenCalledWith('inline-admin-token', '278', '10.66.92.129');
  });

  it('revokes the Calling App receiver session when Admin disables the Inline account', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        uniqid: 530, usrnme: 'inline-receiver', firnme: 'Inline', lstnme: 'Receiver',
        usreml: 'receiver@example.test', usrrol: 6, status: 1,
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        uniqid: 530, usrnme: 'inline-receiver', firnme: 'Inline', lstnme: 'Receiver',
        usreml: 'receiver@example.test', usrrol: 6, status: 0,
      }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const inlineToken = 'existing-inline-panel-jwt-token';
    const verified = await staff.verifySessionToken(inlineToken);
    const challengeId = 'c65c21bf-54d8-4236-ae63-69713c50ab40';
    const sessionToken = 'calling-app-session-token';
    const identity = {
      userId: verified.principal.userId,
      displayName: verified.principal.displayName,
      role: 'RECEIVER' as const,
      authorizedReceiverIds: [verified.principal.assignedReceiverId!],
      assignedReceiverId: verified.principal.assignedReceiverId!,
      expiresAt: Date.now() + 60_000,
    };
    staff.keepForChallenge(challengeId, verified.principal, inlineToken, 'browser-binding', Date.now() + 60_000, verified.adminUserId, false);
    staff.complete(challengeId, sessionToken, identity);

    await expect(staff.assertSessionActive(sessionToken, identity)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
    await expect(staff.revoke(sessionToken)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('blocks OTP completion when Admin disables the Inline account during verification', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        uniqid: 530, usrnme: 'inline-receiver', firnme: 'Inline', lstnme: 'Receiver',
        usreml: 'receiver@example.test', usrrol: 6, status: 1,
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        uniqid: 530, usrnme: 'inline-receiver', firnme: 'Receiver', lstnme: 'Disabled',
        usreml: 'receiver@example.test', usrrol: 6, status: 0,
      }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const verified = await staff.verifySessionToken('existing-inline-panel-jwt-token');
    const challengeId = 'c65c21bf-54d8-4236-ae63-69713c50ab40';
    staff.keepForChallenge(challengeId, verified.principal, 'existing-inline-panel-jwt-token', 'binding', Date.now() + 60_000, verified.adminUserId, false);

    await expect(staff.assertChallengeActive(challengeId)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(staff.hasChallenge(challengeId)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retains the Admin-authenticated user ID for post-login workstation lookup', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      code: 200,
      data: {
        user: {
          id: 530,
          userId: '00079562',
          name: 'Inline Receiver',
          email: 'receiver@example.test',
          role: 6,
          location: 48,
          locationName: 'L-3A',
        },
        token: 'upstream-token-with-sufficient-length',
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const verified = await staff.verifyPassword('00079562', 'not-logged');
    expect(verified.adminUserId).toBe('530');
    expect(verified).not.toHaveProperty('location');

    const challengeId = 'c65c21bf-54d8-4236-ae63-69713c50ab40';
    const binding = 'browser-bound-challenge';
    const sessionToken = 'calling-app-session-token';
    const identity = {
      userId: verified.principal.userId,
      displayName: verified.principal.displayName,
      role: 'RECEIVER' as const,
      authorizedReceiverIds: [verified.principal.assignedReceiverId!],
      assignedReceiverId: verified.principal.assignedReceiverId!,
      expiresAt: Date.now() + 60_000,
    };
    staff.keepForChallenge(challengeId, verified.principal, verified.token, binding, Date.now() + 60_000, verified.adminUserId);
    staff.complete(challengeId, sessionToken, identity);

    expect(staff.adminUserIdForSession(sessionToken)).toBe('530');
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://admin.example.test/admin/api/login');
    expect(JSON.stringify(fetchMock.mock.calls[0]?.[1])).not.toContain('locationId');
  });

  it('uses the dev Admin root /api/login endpoint for receiver password verification', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      code: 200,
      data: {
        user: { id: 530, userId: 'CNLT4367', name: 'Inline Receiver', email: 'receiver@example.test', role: 6 },
        token: 'upstream-token-with-sufficient-length',
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const staff = new LaravelStaffApi('https://dev-admin.gmrdial.com/');

    await expect(staff.verifyPassword('CNLT4367', 'not-logged')).resolves.toMatchObject({
      adminUserId: '530',
      principal: { role: 'RECEIVER', assignedReceiverId: 'laravel-staff-530' },
    });

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://dev-admin.gmrdial.com/api/login');
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'CNLT4367', password: 'not-logged' }),
    });
  });

  it('does not invent a location when the authenticated Admin response omits it', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      code: 200,
      data: {
        user: { id: 531, userId: 'staff-531', name: 'Receiver', email: 'receiver@example.test', role: 6 },
        token: 'upstream-token-with-sufficient-length',
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');
    const verified = await staff.verifyPassword('staff-531', 'not-logged');

    expect(verified).not.toHaveProperty('location');
  });

  it('resolves an Inline call location using the authenticated staff token and call ID', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      code: 200,
      data: { locationId: '48', locationName: 'L-3A' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const staff = new LaravelStaffApi('https://admin.example.test/admin/');

    await expect(staff.resolveReceiverCallLocation('inline-session-token', '166147', '203.0.113.12'))
      .resolves.toEqual({ locationId: '48', locationName: 'L-3A' });
    expect(String(fetchMock.mock.calls[0]?.[0]))
      .toBe('https://admin.example.test/admin/api/calling-app/receiver-call/166147?clientAddress=203.0.113.12');
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'GET',
      headers: { Authorization: 'Bearer inline-session-token' },
    });
  });

});
