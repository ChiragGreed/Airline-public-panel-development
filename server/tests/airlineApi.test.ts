import { afterEach, describe, expect, it, vi } from 'vitest';
import { AirlineApi } from '../src/services/airlineApi.js';

describe('Airline VR call handoff', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('accepts a legacy Inline notification result from the Admin handoff endpoint', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
      code: 200,
      message: 'Calling App request sent to Inline.',
      data: { bagtag: '0098929989', formSaved: true, callId: 481, notificationCreated: true },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const airline = new AirlineApi('https://admin.example.test/', '12345678901234567890123456789012');
    airline.attach('calling-session', 'airline-user', 'upstream-token', 1800);

    await expect(airline.submitForm(
      'calling-session',
      Buffer.from('multipart form body'),
      'multipart/form-data; boundary=calling-app-test',
    )).resolves.toEqual({
      bagtag: '0098929989',
      formSaved: true,
      callId: 481,
      notificationCreated: true,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://admin.example.test/airline/proceedForCallingApp');
  });

  it('accepts the older form-saved response without inventing a call ID or notification status', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
      bagtag: '0098929989',
      formSaved: true,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
    const airline = new AirlineApi('https://admin.example.test/', '12345678901234567890123456789012');
    airline.attach('calling-session', 'airline-user', 'upstream-token', 1800);

    await expect(airline.submitForm(
      'calling-session',
      Buffer.from('multipart form body'),
      'multipart/form-data; boundary=calling-app-test',
    )).resolves.toEqual({
      bagtag: '0098929989',
      formSaved: true,
    });
  });

  it('routes from Admin physicalCheckLocationId instead of a different VR location', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
      code: 200,
      data: {
        BaggageInformationResponse: {
          uniqid: 3296242,
          tagNumber: '0098769271',
          vrLocationId: 56,
          vrLocationName: 'Detected location',
          physicalCheckLocationId: 48,
          physicalCheckLocationName: 'L-3A',
        },
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const airline = new AirlineApi('https://ilhbs-app.dialit.co.in/admin/', '12345678901234567890123456789012');
    airline.attach('calling-session', 'airline-user', 'upstream-token', 1800);

    const baggage = await airline.scan('calling-session', '0098769271');

    expect(baggage).toMatchObject({
      physicalCheckLocationId: 48,
      physicalCheckLocationName: 'L-3A',
      vrLocationId: 48,
      vrLocationName: 'L-3A',
    });
    expect(airline.locationForScannedBag('calling-session', '0098769271')).toEqual({
      locationId: '48',
      locationName: 'L-3A',
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://ilhbs-app.dialit.co.in/admin/airline/scanBagtag');
  });
});
