// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthPanel } from '../src/components/AuthPanel';
import { ApiError, authApi } from '../src/services/authApi';
vi.mock('../src/components/OperationalWorkspace', () => ({ OperationalWorkspace: () => null }));
vi.mock('../src/services/authApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/authApi')>();
  return { ...actual, authApi: { status: vi.fn(), me: vi.fn(), login: vi.fn(), inlineStaffHandoff: vi.fn(), inlineStaffSession: vi.fn(), verify: vi.fn(), resend: vi.fn(), cancel: vi.fn(), logout: vi.fn() } };
});
const challenge = { challengeId: 'ea92b663-afd7-4a4b-a511-6f204f0a2ab6', maskedEmail: 'c***@example.test', expiresAt: Date.now() + 300000, resendAfter: Date.now() - 1000 };
const identity = { userId: 'test-user', displayName: 'Caller Test', role: 'CALLER' as const, authorizedReceiverIds: ['receiver-1'], expiresAt: Date.now() + 1800000 };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.status).mockResolvedValue({ enabled: true, emailDelivery: 'mailtrap', airlineEnabled: true });
  vi.mocked(authApi.me).mockRejectedValue(new ApiError(401, 'UNAUTHENTICATED', 'Sign in'));
});
afterEach(cleanup);
afterEach(() => localStorage.clear());
async function login(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Receiver sign in' }));
  await user.type(await screen.findByLabelText('Email address'), 'caller@example.test');
  await user.type(screen.getByLabelText('Password'), 'test-only-password');
  await user.click(screen.getByRole('button', { name: 'Continue' }));
}
describe('login screens', () => {
  it('exchanges the signed-in Inline token for a server-verified receiver handoff', async () => {
    localStorage.setItem('token', 'existing-inline-panel-token');
    vi.mocked(authApi.status).mockResolvedValue({ enabled: true, emailDelivery: 'mailtrap', staffEnabled: true });
    vi.mocked(authApi.inlineStaffHandoff).mockResolvedValue({ handoffToken: 'A'.repeat(43), expiresAt: Date.now() + 60000 });
    vi.mocked(authApi.inlineStaffSession).mockResolvedValue(challenge);

    render(<AuthPanel receiverOnly inlineCallId="166147" inlineClientAddress="10.66.92.129" />);

    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeTruthy();
    expect(authApi.inlineStaffHandoff).toHaveBeenCalledWith('existing-inline-panel-token', '166147', '10.66.92.129');
    expect(authApi.inlineStaffSession).toHaveBeenCalledWith('A'.repeat(43));
    expect(screen.queryByLabelText('ILHBS staff username')).toBeNull();
  });

  it('starts Inline handoff from the standalone receiver page without a call ID', async () => {
    localStorage.setItem('token', 'existing-inline-panel-token');
    vi.mocked(authApi.status).mockResolvedValue({ enabled: true, emailDelivery: 'mailtrap', staffEnabled: true });
    vi.mocked(authApi.inlineStaffHandoff).mockResolvedValue({ handoffToken: 'B'.repeat(43), expiresAt: Date.now() + 60000 });
    vi.mocked(authApi.inlineStaffSession).mockResolvedValue(challenge);

    render(<AuthPanel receiverOnly />);

    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeTruthy();
    expect(authApi.inlineStaffHandoff).toHaveBeenCalledWith('existing-inline-panel-token', undefined, undefined);
    expect(authApi.inlineStaffSession).toHaveBeenCalledWith('B'.repeat(43));
    expect(screen.queryByLabelText('ILHBS staff username')).toBeNull();
  });

  it('shows only receiver credentials when opened in receiver-only mode', async () => {
    vi.mocked(authApi.status).mockResolvedValue({ enabled: true, emailDelivery: 'mailtrap', staffEnabled: true });

    render(<AuthPanel receiverOnly />);

    expect(await screen.findByLabelText('ILHBS staff username')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Airline Panel sign in' })).toBeNull();
    expect(screen.queryByLabelText('Airline Panel username')).toBeNull();
  });

  it('does not restore a caller session into the receiver-only page', async () => {
    vi.mocked(authApi.status).mockResolvedValue({ enabled: true, emailDelivery: 'mailtrap', staffEnabled: true });
    vi.mocked(authApi.me).mockResolvedValue(identity);

    render(<AuthPanel receiverOnly />);

    expect(await screen.findByLabelText('ILHBS staff username')).toBeTruthy();
    expect(screen.queryByText('Caller Test')).toBeNull();
  });

  it('displays the opt-in local code and submits it for verification without storing it', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.status).mockResolvedValue({ enabled: true, emailDelivery: 'database', airlineEnabled: true });
    vi.mocked(authApi.login).mockResolvedValue({ ...challenge, developmentCode: '084321' });
    vi.mocked(authApi.verify).mockResolvedValue(identity);
    render(<AuthPanel />); await login(user);
    expect(await screen.findByText('084321')).toBeTruthy();
    await user.type(screen.getByLabelText('Verification code'), '084321');
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }));
    expect(await screen.findByText('Caller Test')).toBeTruthy();
    expect(screen.queryByText('084321')).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
  it('completes password, mandatory code verification and logout without storing secrets', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockResolvedValue(challenge);
    vi.mocked(authApi.verify).mockResolvedValue(identity);
    vi.mocked(authApi.logout).mockResolvedValue(undefined);
    render(<AuthPanel />);
    await login(user);
    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeTruthy();
    expect(screen.queryByText('Caller Test')).toBeNull();
    await user.type(screen.getByLabelText('Verification code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }));
    expect(await screen.findByText('Caller Test')).toBeTruthy();
    expect(authApi.verify).toHaveBeenCalledWith(challenge.challengeId, '123456');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByLabelText('Password')).toBeTruthy();
  });
  it('clears passwords when primary verification fails', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockRejectedValue(new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.'));
    render(<AuthPanel />);
    await login(user);
    expect((await screen.findByRole('alert')).textContent).toContain('incorrect');
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
  });
  it('shows the unavailable status when local password login is not configured', async () => {
    vi.mocked(authApi.status).mockResolvedValue({ enabled: false, emailDelivery: 'unconfigured' });
    render(<AuthPanel />);
    expect(await screen.findByText(/currently unavailable/)).toBeTruthy();
    expect(screen.queryByLabelText('Password')).toBeNull();
  });
  it('explains when Airline Panel sign-in is missing server configuration', async () => {
    vi.mocked(authApi.status).mockResolvedValue({ enabled: true, airlineEnabled: false, emailDelivery: 'database' });
    render(<AuthPanel />);
    expect(await screen.findByText(/AIRLINE_API_BASE_URL and AIRLINE_API_ENCRYPTION_KEY/)).toBeTruthy();
    expect(screen.queryByLabelText('Airline Panel username')).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Receiver sign in' }));
    expect(await screen.findByLabelText('Email address')).toBeTruthy();
  });
  it('clears an invalid verification challenge and returns to password login', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockResolvedValue(challenge);
    vi.mocked(authApi.verify).mockRejectedValue(new ApiError(401, 'INVALID_CHALLENGE', 'Verification expired.'));
    render(<AuthPanel />); await login(user);
    await user.type(await screen.findByLabelText('Verification code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }));
    expect(await screen.findByLabelText('Password')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('expired');
  });
  it('resends a code and clears the obsolete input', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockResolvedValue(challenge);
    vi.mocked(authApi.resend).mockResolvedValue({ ...challenge, resendAfter: Date.now() + 60000 });
    render(<AuthPanel />); await login(user);
    await user.type(await screen.findByLabelText('Verification code'), '123');
    await user.click(screen.getByRole('button', { name: 'Resend code' }));
    await waitFor(() => expect((screen.getByLabelText('Verification code') as HTMLInputElement).value).toBe(''));
    expect(authApi.resend).toHaveBeenCalledWith(challenge.challengeId);
    expect(screen.getByRole('status').textContent).toContain('new verification code is available');
  });
  it('restores the server session without repeating login', async () => {
    vi.mocked(authApi.me).mockResolvedValue(identity);
    render(<AuthPanel />);
    expect(await screen.findByText('Caller Test')).toBeTruthy();
    expect(screen.queryByLabelText('Password')).toBeNull();
  });
});
