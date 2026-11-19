import { afterEach, describe, expect, it, vi } from 'vitest';
import { scanBagtag, submitAirlineForm } from '../src/services/airlineApi';

describe('Airline form response compatibility', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('accepts the older Admin response without treating absent call metadata as an error', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
      bagtag: '0098929989',
      formSaved: true,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })));

    await expect(submitAirlineForm(new FormData())).resolves.toEqual({
      bagtag: '0098929989',
      formSaved: true,
    });
  });

  it('uses the scanBagtag route for Airline baggage lookups', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
      uniqid: 3296242,
      tagNumber: '0098769271',
      physicalCheckLocationId: 48,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(scanBagtag('0098769271')).resolves.toMatchObject({
      tagNumber: '0098769271',
      physicalCheckLocationId: 48,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('/api/airline/scanBagtag');
  });
});
