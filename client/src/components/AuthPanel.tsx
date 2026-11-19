import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, LockKeyhole, Mail, LogOut, Eye, EyeOff } from 'lucide-react';
import type { AuthIdentity, LoginChallenge } from '@calling-app/contracts/auth';
import { ApiError, authApi } from '../services/authApi';
import { OperationalWorkspace } from './OperationalWorkspace';
import { unlockCallAudio } from '../services/callAudio';

export function AuthPanel({ adminLogin = false, receiverOnly = false, inlineCallId, inlineClientAddress }: { adminLogin?: boolean; receiverOnly?: boolean; inlineCallId?: string | undefined; inlineClientAddress?: string | undefined }) {
  const embeddedReceiver = receiverOnly && new URLSearchParams(window.location.search).get('mode') === 'inline';
  const [identity, setIdentity] = useState<AuthIdentity | null>(null);
  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [status, setStatus] = useState<{ enabled: boolean; emailDelivery: string; airlineEnabled?: boolean | undefined; staffEnabled?: boolean | undefined } | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const [callerLogin, setCallerLogin] = useState(!receiverOnly);
  const [airlineChallenge, setAirlineChallenge] = useState(false);
  const airlineOtpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const inlineSessionStarting = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const authStatus = await authApi.status(controller.signal);
        if (controller.signal.aborted) return;
        setStatus(authStatus);
        if (authStatus.enabled && !embeddedReceiver) {
          const inlineToken = receiverOnly ? window.localStorage.getItem('token') : null;
          try {
            if ((inlineCallId && window.localStorage.getItem('token')) || inlineToken) {
              throw new ApiError(401, 'INLINE_HANDOFF_REQUIRED', 'Verify the Inline receiver handoff for this call.');
            }
            const user = await authApi.me(controller.signal);
            if (!controller.signal.aborted && (!receiverOnly || user.role === 'RECEIVER')) setIdentity(user);
          }
          catch (failure) {
            if (!(failure instanceof ApiError && failure.status === 401)) throw failure;
            if (receiverOnly && inlineToken) {
              setPending(true);
              try {
                const handoff = await authApi.inlineStaffHandoff(inlineToken, inlineCallId, inlineClientAddress);
                const nextChallenge = await authApi.inlineStaffSession(handoff.handoffToken);
                if (!controller.signal.aborted) {
                  setChallenge(nextChallenge); setAirlineChallenge(false); setCode(''); setClock(Date.now());
                  setNotice('Inline session verified. Enter the verification code before receiver access.');
                }
              } catch (sessionFailure) {
                if (!controller.signal.aborted) setError(sessionFailure instanceof Error ? sessionFailure.message : 'Inline session could not be verified.');
              } finally {
                if (!controller.signal.aborted) setPending(false);
              }
            }
          }
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Unable to load sign-in.');
      } finally { if (!controller.signal.aborted) setLoading(false); }
    };
    void load();
    return () => controller.abort();
  }, [embeddedReceiver, inlineCallId, inlineClientAddress]);
  useEffect(() => {
    if (!embeddedReceiver) return;
    let active = true;
    const announceReady = () => window.parent.postMessage({ type: 'calling-app:inline-ready' }, window.location.origin);
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.source !== window.parent || event.origin !== window.location.origin || !event.data || typeof event.data !== 'object') return;
      const message = event.data as { type?: unknown; handoffToken?: unknown };
      if (message.type === 'calling-app:inline-retry') {
        inlineSessionStarting.current = false;
        announceReady();
        return;
      }
      if (message.type !== 'calling-app:inline-handoff' || typeof message.handoffToken !== 'string'
        || !/^[A-Za-z0-9_-]{43}$/.test(message.handoffToken) || inlineSessionStarting.current || !active) return;
      inlineSessionStarting.current = true;
      setPending(true); setError(''); setNotice('');
      void authApi.inlineStaffSession(message.handoffToken).then((nextChallenge) => {
        if (!active) return;
        setChallenge(nextChallenge); setAirlineChallenge(false); setCode(''); setClock(Date.now());
        window.parent.postMessage({ type: 'calling-app:inline-session-started' }, event.origin);
      }).catch((failure: unknown) => {
        if (!active) return;
        setError(failure instanceof Error ? failure.message : 'Inline session could not be verified.');
        window.parent.postMessage({ type: 'calling-app:inline-session-failed' }, event.origin);
        inlineSessionStarting.current = false;
      }).finally(() => { if (active) setPending(false); });
    };
    window.addEventListener('message', onMessage);
    announceReady();
    const timer = window.setInterval(announceReady, 750);
    return () => { active = false; clearInterval(timer); window.removeEventListener('message', onMessage); };
  }, [embeddedReceiver]);
  useEffect(() => {
    if (!challenge && !identity) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [challenge, identity]);
  useEffect(() => {
    if (identity && clock >= identity.expiresAt) {
      setIdentity(null);
      setNotice('Your session has expired. Sign in again.');
    }
  }, [clock, identity]);
  useEffect(() => {
    if (!identity) return;
    const check = async () => {
      try { setIdentity(await authApi.me()); }
      catch (failure) {
        if (failure instanceof ApiError && failure.status === 401) {
          setIdentity(null); setNotice('Your session has ended. Sign in again.');
        }
      }
    };
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, [identity]);
  async function perform(action: () => Promise<void>) {
    if (pending) return;
    setPending(true); setError(''); setNotice('');
    try { await action(); }
    catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Sign-in failed. Try again.');
      if (failure instanceof ApiError && ['INVALID_CHALLENGE', 'EMAIL_UNAVAILABLE'].includes(failure.code)) {
        setChallenge(null); setCode('');
      }
    } finally { setPending(false); }
  }
  const secondsLeft = challenge ? Math.max(0, Math.ceil((challenge.expiresAt - clock) / 1000)) : 0;
  const resendWait = challenge ? Math.max(0, Math.ceil((challenge.resendAfter - clock) / 1000)) : 0;
  const loginConfigured = Boolean(status?.enabled && (adminLogin || (callerLogin ? status.airlineEnabled : status.staffEnabled)));
  return (
    <section id="sign-in" className={'auth-panel-shell app-surface scroll-mt-6 rounded-2xl border p-6' + (!adminLogin && callerLogin && !identity ? ' airline-auth-card' : '')} aria-labelledby="access-title">
      <div className={!adminLogin && callerLogin && !identity ? 'airline-auth-title' : 'flex items-center gap-3'}>
        {(!callerLogin || adminLogin || identity || challenge) && (identity ? <CheckCircle2 className="app-accent" aria-hidden="true" /> : <LockKeyhole className="app-muted" aria-hidden="true" />)}
        {!adminLogin && callerLogin && !identity && !challenge && <p className="airline-auth-kicker">ILHBS PORTAL - AIRLINES</p>}
        <h2 id="access-title" className="font-semibold">{identity ? 'Signed in securely' : challenge ? airlineChallenge ? 'Verify Airline Panel login' : status?.emailDelivery === 'database' ? 'Verify login code' : 'Verify your email' : embeddedReceiver ? 'Connect to Inline session' : adminLogin ? 'Administrator sign in' : callerLogin ? 'Login to ILHBS Portal' : 'Receiver sign in'}</h2>
      </div>
      {loading ? <p className="app-muted mt-4" role="status">Checking sign-in availability…</p> : identity && receiverOnly && identity.role !== 'RECEIVER' ? (
        <div className="mt-4">
          <p className="auth-error" role="alert">This browser session belongs to a caller. Sign out before opening the Inline receiver desk.</p>
          <button className="auth-button mt-4 rounded-lg border px-4 py-3 text-sm" disabled={pending} onClick={() => void perform(async () => { await authApi.logout(); setIdentity(null); })}>Sign out of caller session</button>
        </div>
      ) : identity ? (
        <div className="workspace-shell mt-4">
          <div className="identity-summary">
            <div><p className="identity-name">{identity.displayName}</p><p className="app-muted mt-1 text-sm">{identity.role === 'ADMIN' ? 'Administrator' : identity.role === 'RECEIVER' ? 'Receiver' : 'Caller'} account</p></div>
            <span className="identity-verified"><CheckCircle2 size={15} aria-hidden="true" /> Verified</span>
          </div>
          {identity.expiresAt - clock <= 120000 && <p className="app-notice mt-3 text-sm" aria-live="polite">Your sign-in session expires in {Math.max(0, Math.ceil((identity.expiresAt - clock) / 60000))} minutes. Calls end when it expires; sign in again to continue.</p>}
          {identity.role === 'ADMIN' ? <p className="auth-error mt-4" role="alert">Administrator accounts do not sign in to the Calling App.</p> : <OperationalWorkspace identity={identity} />}
          <button className="auth-button mt-5 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm" disabled={pending} onClick={() => void perform(async () => { await authApi.logout(); setIdentity(null); setChallenge(null); setCode(''); })}>
            <LogOut size={16} aria-hidden="true" /> {pending ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      ) : receiverOnly && embeddedReceiver && !challenge ? (
        <p className="app-muted mt-4 text-sm leading-6" role="status">{status?.enabled === false ? 'Receiver sign-in is unavailable. Contact the Calling App administrator.' : status?.staffEnabled === false ? 'Inline receiver integration is not configured on the Calling App backend.' : pending ? 'Validating your Inline session with Admin…' : 'Waiting for your signed-in Inline Panel session…'}</p>
      ) : loginConfigured ? challenge ? (
        <form key="verification" className={'mt-4 max-w-md space-y-4' + (airlineChallenge ? ' airline-verification-form' : '')} onSubmit={(event) => { event.preventDefault(); if (!adminLogin) void unlockCallAudio(); void perform(async () => { setIdentity(await (airlineChallenge ? authApi.airlineVerify : authApi.verify)(challenge.challengeId, code)); setChallenge(null); setAirlineChallenge(false); setCode(''); }); }}>
          <p className="app-muted text-sm leading-6"><Mail size={16} className="mr-2 inline" aria-hidden="true" />{airlineChallenge ? 'Enter the four-digit code sent to the email registered with Airline Panel.' : status?.emailDelivery === 'database' ? 'Enter the six-digit code from the local database for ' + challenge.maskedEmail + '.' : 'Enter the six-digit code sent to ' + challenge.maskedEmail + '.'}</p>
          {!airlineChallenge && (challenge.developmentCode ? <p className="app-notice rounded-lg border p-4">Local development OTP: <strong className="text-xl tracking-widest">{challenge.developmentCode}</strong></p> : status?.emailDelivery === 'database' && <p className="app-muted text-sm">Local mode skips email. Read your code with <code>npm run auth:otp -- your-email</code>.</p>)}
          {!airlineChallenge && status?.emailDelivery === 'mailtrap' && <p className="app-muted text-sm">Development email is captured in your Mailtrap sandbox inbox.</p>}
          {airlineChallenge ? <p className="block text-sm font-medium">Verification code</p> : <label htmlFor="verification-code" className="block text-sm font-medium">Verification code</label>}
          {airlineChallenge ? <div className="airline-otp-inputs" role="group" aria-label="Four-digit verification code">
            {Array.from({ length: 4 }, (_, index) => <input key={index} ref={(node) => { airlineOtpRefs.current[index] = node; }} aria-label={'Verification digit ' + (index + 1)} autoFocus={index === 0} className="auth-input" type="text" inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'} maxLength={1} value={code[index] ?? ''} onChange={(event) => { const digit = event.target.value.replace(/\D/g, '').slice(-1); const digits = code.split(''); digits[index] = digit; setCode(digits.join('').slice(0, 4)); if (digit && index < 3) airlineOtpRefs.current[index + 1]?.focus(); }} onKeyDown={(event) => { if (event.key === 'Backspace' && !code[index] && index > 0) airlineOtpRefs.current[index - 1]?.focus(); }} onPaste={(event) => { const digits = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4); if (digits) { event.preventDefault(); setCode(digits); airlineOtpRefs.current[Math.min(digits.length, 3)]?.focus(); } }} />)}
          </div> : <input id="verification-code" name="verificationCode" autoFocus required className="auth-input mt-2 block w-full rounded-lg border px-4 py-3 text-xl tracking-widest" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} />}
          <p className="app-muted text-sm">{secondsLeft > 0 ? 'Code expires in ' + Math.floor(secondsLeft / 60) + ':' + String(secondsLeft % 60).padStart(2, '0') : 'Code expired. Start a new sign-in.'}</p>
          <button className="auth-primary w-full rounded-lg px-4 py-3 font-medium" disabled={pending || secondsLeft === 0 || code.length !== (airlineChallenge ? 4 : 6)}>{pending ? 'Please wait…' : 'Verify and sign in'}</button>
          <div className="flex flex-wrap gap-4 text-sm">
            <button type="button" className="app-accent underline underline-offset-4 disabled:opacity-50" disabled={pending || resendWait > 0 || secondsLeft === 0} onClick={() => void perform(async () => { setChallenge(await (airlineChallenge ? authApi.airlineResend : authApi.resend)(challenge.challengeId)); setCode(''); setClock(Date.now()); setNotice('A new verification code is available.'); })}>{resendWait > 0 ? 'Resend in ' + resendWait + 's' : 'Resend code'}</button>
            <button type="button" className="app-muted underline underline-offset-4" disabled={pending} onClick={() => void perform(async () => {
              await authApi.cancel(); setChallenge(null); setAirlineChallenge(false); setCode('');
              if (embeddedReceiver) {
                inlineSessionStarting.current = false;
                window.parent.postMessage({ type: 'calling-app:inline-retry' }, window.location.origin);
              }
            })}>{embeddedReceiver ? 'Restart verification' : 'Back to sign in'}</button>
          </div>
        </form>
      ) : (
        <form key="password" className={'mt-4 max-w-md space-y-4' + (!adminLogin && callerLogin ? ' airline-password-form' : '')} onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const email = String(data.get('email') ?? '');
          const username = String(data.get('username') ?? '');
          const password = String(data.get('password') ?? '');
          setShowPassword(false);
          void perform(async () => {
            try {
              const useAirline = !adminLogin && callerLogin;
              const nextChallenge = adminLogin ? await authApi.adminLogin(email, password) : useAirline ? await authApi.airlineLogin(username, password) : callerLogin ? await authApi.login(email, password) : await authApi.staffLogin(username, password, inlineCallId);
              setChallenge(nextChallenge);
              setAirlineChallenge(useAirline); setClock(Date.now());
            }
            finally { const input = form.elements.namedItem('password'); if (input instanceof HTMLInputElement) input.value = ''; }
          });
        }}>
          {(!callerLogin || adminLogin) && <p className="app-muted text-sm leading-6">{adminLogin ? 'Use your dedicated administrator account.' : 'Sign in at your assigned Inline workstation. Its location is resolved from the Admin system mapping.'} A verification code is required for every login.</p>}
          {adminLogin ? <label className="block text-sm font-medium">Email address<input className="auth-input mt-2 block w-full rounded-lg border px-4 py-3" name="email" type="email" autoComplete="username" maxLength={254} required disabled={pending} /></label> : callerLogin ? <label className="airline-login-field"><span className="sr-only">Airline Panel username</span><input className="auth-input block w-full rounded-lg border px-4" name="username" autoComplete="username" maxLength={100} placeholder="Username" aria-label="Airline Panel username" required disabled={pending} /></label> : <label className="block text-sm font-medium">ILHBS staff username<input className="auth-input mt-2 block w-full rounded-lg border px-4 py-3" name="username" autoComplete="username" maxLength={100} required disabled={pending} /></label>}
          <div>
            <label htmlFor="login-password" className={callerLogin && !adminLogin ? 'sr-only' : 'block text-sm font-medium'}>Password</label>
            <div className="relative mt-2">
              <input id="login-password" className={'auth-input block w-full rounded-lg border px-4' + (callerLogin && !adminLogin ? '' : ' py-3')} name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder={callerLogin && !adminLogin ? 'Password' : undefined} maxLength={128} required disabled={pending} />
              {(!callerLogin || adminLogin) && <button type="button" className="app-muted absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 focus-visible:outline-2 focus-visible:outline-offset-2" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} aria-controls="login-password" disabled={pending} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button>}
            </div>
          </div>
          {!adminLogin && callerLogin && <label className="airline-show-password"><input type="checkbox" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} disabled={pending} />Show Password</label>}
          <button className="auth-primary flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 font-medium" disabled={pending}>{pending ? 'Sending verification code…' : callerLogin && !adminLogin ? 'Sign In' : 'Continue'}<ArrowRight size={16} aria-hidden="true" /></button>
          {!adminLogin && callerLogin && <p className="airline-forgot-help">Forgot Password?</p>}
          {!adminLogin && !receiverOnly && <button type="button" className="app-accent mt-3 text-sm underline underline-offset-4" onClick={() => { setCallerLogin(value => !value); setError(''); }}>{callerLogin ? 'Receiver sign in' : 'Airline Panel sign in'}</button>}
        </form>
      ) : (
        <>
          <p className="app-muted mt-4 text-center text-sm leading-6">{!adminLogin && callerLogin && status?.enabled && !status.airlineEnabled ? 'Airline Panel sign-in is disabled. Configure the server-side Airline API URL and encryption key, then restart the backend.' : !adminLogin && !callerLogin && status?.enabled && !status.staffEnabled ? 'ILHBS staff sign-in is disabled. Configure AIRLINE_API_BASE_URL or its LARAVEL_STAFF_API_BASE_URL override, then restart the backend.' : 'Sign-in is currently unavailable. Please contact your system administrator.'}</p>
          {!adminLogin && !receiverOnly && status?.enabled && <button type="button" className="app-accent mt-3 w-full text-sm underline underline-offset-4" onClick={() => setCallerLogin(value => !value)}>{callerLogin ? 'Receiver sign in' : 'Airline Panel sign in'}</button>}
        </>
      )}
      {error && <p className="auth-error mt-4 text-sm" role="alert">{error}</p>}
      {notice && <p className="app-accent mt-4 text-sm" role="status">{notice}</p>}
    </section>
  );
}
