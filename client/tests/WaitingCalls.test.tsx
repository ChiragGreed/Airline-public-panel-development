// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WaitingCalls } from '../src/components/WaitingCalls';
afterEach(cleanup);
describe('compact receiver waiting calls', () => {
  it('shows minimal metadata and declines the selected waiting call', async () => {
    const decline = vi.fn(); const user = userEvent.setup();
    render(<WaitingCalls calls={[{ callId: 'waiting-id', callerDisplayName: 'Caller operator', callerIp: '192.0.2.10', enqueuedAt: Date.now() - 20000, callReference: 'ref-123' }]} connected pending={false} decline={decline} />);
    expect(screen.getByRole('complementary', { name: 'Waiting calls' })).toBeTruthy();
    expect(screen.getByText('192.0.2.10')).toBeTruthy(); expect(screen.getByText('Reference: ref-123')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Decline waiting call from Caller operator' }));
    expect(decline).toHaveBeenCalledWith('waiting-id');
  });
  it('hides the panel when empty and disables mutation during reconnect', () => {
    const { rerender } = render(<WaitingCalls calls={[]} connected={false} pending={false} decline={() => {}} />);
    expect(screen.queryByRole('complementary')).toBeNull();
    rerender(<WaitingCalls calls={[{ callId: 'id', callerDisplayName: 'Caller', callerIp: 'Unknown', enqueuedAt: Date.now() }]} connected={false} pending={false} decline={() => {}} />);
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  });
});
