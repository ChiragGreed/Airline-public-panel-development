// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { CallSession } from '@calling-app/contracts';
import { FloatingIncomingCall } from '../src/components/FloatingIncomingCall';
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it('deduplicates desktop notifications by call and closes them when ringing ends', () => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const close = vi.fn(); const created = vi.fn();
  class DesktopNotification {
    static permission = 'granted';
    onclick = null;
    close = close;
    constructor(...args: unknown[]) { created(...args); }
  }
  vi.stubGlobal('Notification', DesktopNotification);
  const call = { callId: 'existing-call', state: 'RINGING' } as CallSession;
  const props = { call, caller: 'Caller', pending: false, connected: true, soundsEnabled: true, accept: vi.fn(), reject: vi.fn(), enableSounds: vi.fn() };
  const view = render(<FloatingIncomingCall {...props} />);
  view.rerender(<FloatingIncomingCall {...props} call={{ ...call }} />);
  expect(created).toHaveBeenCalledTimes(1);
  expect(created).toHaveBeenCalledWith('Incoming Calling App call', { body: 'Incoming call from Caller', tag: 'existing-call' });
  view.unmount(); expect(close).toHaveBeenCalledOnce();
});
