import { test, expect, chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from '../server/src/utils/password';
import { developmentUsersSchema } from '../server/src/integration/developmentIdentityProvider';
interface ObservedWindow extends Window { testPeers: RTCPeerConnection[]; testTracks: MediaStreamTrack[]; testTones: number[]; testSpokenSeconds: number[]; testNegotiationEvents: string[] }
const root = resolve(import.meta.dirname, '..');
const password = randomBytes(18).toString('base64url');
const ringTimeoutSeconds = Number(process.env.E2E_RING_TIMEOUT_SECONDS ?? '60');
const children: ChildProcess[] = [];
let folder: string;
let callerContext: BrowserContext; let receiverContext: BrowserContext; let caller: Page; let receiver: Page;
let receiverBrowser: Browser | undefined;
async function waitFor(url: string) {
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    try { if ((await fetch(url)).ok) return; } catch { /* startup */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Isolated test application failed to start');
}
// Isolate every scenario's state and authentication rate-limit budget.
test.beforeEach(async () => {
  folder = await mkdtemp(resolve(root, 'secrets/e2e-'));
  const hashed = await hashPassword(password);
  const users = developmentUsersSchema.parse(['caller', 'receiver', 'receiver2', 'waiting', 'waiting2', 'admin'].map((name) => ({ userId: randomUUID(), email: name + '@e2e.test', displayName: 'E2E ' + name.toUpperCase(), role: name === 'admin' ? 'ADMIN' : name.startsWith('receiver') ? 'RECEIVER' : 'CALLER', authorizedReceiverIds: name === 'admin' ? [] : name === 'receiver' ? ['e2e-receiver'] : name === 'receiver2' ? ['e2e-receiver-2'] : ['e2e-receiver', 'e2e-receiver-2'], ...(name.startsWith('receiver') ? { assignedReceiverId: name === 'receiver2' ? 'e2e-receiver-2' : 'e2e-receiver' } : {}), ...hashed })));
  await writeFile(resolve(folder, 'users.json'), JSON.stringify(users));
  const env = { ...process.env, CALLING_APP_E2E: 'true', NODE_ENV: 'development', PORT: '5101', AUTH_MODE: 'development', APP_ORIGINS: 'http://127.0.0.1:5180', DEV_USERS_FILE: resolve(folder, 'users.json'), ADMIN_DIRECTORY_FILE: resolve(folder, 'directory.json'), LOCAL_OTP_DB_FILE: resolve(folder, 'otp.sqlite'), LOCAL_SHOW_OTP: 'true', OTP_DELIVERY_MODE: 'database', RING_TIMEOUT_SECONDS: String(ringTimeoutSeconds), RECONNECT_GRACE_SECONDS: process.env.E2E_RECONNECT_GRACE_SECONDS ?? '30', TURN_URLS: '', TURN_SHARED_SECRET: '', LOG_LEVEL: 'silent', CALLING_APP_DEV_BACKEND: 'http://127.0.0.1:5101' };
  children.push(spawn(process.execPath, [resolve(root, 'node_modules/tsx/dist/cli.mjs'), 'src/index.ts'], { cwd: resolve(root, 'server'), env, stdio: 'ignore', windowsHide: true }));
  children.push(spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '5180'], { cwd: resolve(root, 'client'), env, stdio: 'ignore', windowsHide: true }));
  await waitFor('http://127.0.0.1:5101/health/ready'); await waitFor('http://127.0.0.1:5180/');
});
test.afterEach(async () => {
  const scenarioChildren = children.splice(0);
  for (const child of scenarioChildren) { child.kill(); }
  await Promise.all(scenarioChildren.map((child) => new Promise<void>((resolve) => { if (child.exitCode !== null) resolve(); else { child.once('exit', () => resolve()); setTimeout(resolve, 4000); } })));
  if (folder) await rm(folder, { recursive: true, force: true });
});
async function observe(page: Page) {
  await page.addInitScript(() => {
    const target = window as unknown as ObservedWindow; target.testPeers = []; target.testTracks = []; target.testTones = []; target.testSpokenSeconds = []; target.testNegotiationEvents = [];
    const NativeAudio = window.AudioContext;
    window.AudioContext = class extends NativeAudio {
      override createOscillator() { const node = super.createOscillator(); const start = node.start.bind(node); node.start = (when) => { target.testTones.push(node.frequency.value); start(when); }; return node; }
      override createBufferSource() { const node = super.createBufferSource(); const start = node.start.bind(node); node.start = (when, offset, duration) => { target.testSpokenSeconds.push(node.buffer?.duration ?? 0); start(when, offset, duration); }; return node; }
    };
    const Native = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends Native {
      constructor(config?: RTCConfiguration) { super(config); target.testPeers.push(this); }
      override async setLocalDescription(description?: RTCLocalSessionDescriptionInit) {
        target.testNegotiationEvents.push('local:' + (description?.type ?? 'auto') + ':' + this.signalingState);
        try { await super.setLocalDescription(description); } catch (error) { target.testNegotiationEvents.push('local-error:' + (error instanceof Error ? error.name : 'unknown')); throw error; }
      }
      override async setRemoteDescription(description: RTCSessionDescriptionInit) {
        target.testNegotiationEvents.push('remote:' + description.type + ':' + this.signalingState);
        try { await super.setRemoteDescription(description); } catch (error) { target.testNegotiationEvents.push('remote-error:' + (error instanceof Error ? error.name : 'unknown')); throw error; }
      }
      override async addIceCandidate(candidate?: RTCIceCandidateInit | null) {
        try { await super.addIceCandidate(candidate); } catch (error) { target.testNegotiationEvents.push('ice-error:' + (error instanceof Error ? error.name : 'unknown')); throw error; }
      }
    };
    const nativeCapture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => { const stream = await nativeCapture(constraints); target.testTracks.push(...stream.getTracks()); return stream; };
  });
}
async function login(page: Page, role: 'caller' | 'receiver' | 'receiver2' | 'waiting' | 'waiting2' | 'admin' | 'newreceiver' | 'newcaller') {
  await page.goto(role === 'admin' ? '/admin' : '/');
  if (role !== 'admin') {
    await expect(page.getByRole('complementary', { name: 'Login connection status' })).toContainText('Camera and microphone access granted');
    await expect(page.getByRole('button', { name: 'Retry device access' })).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => ((window as unknown as ObservedWindow).testTracks ?? []).every(track => track.readyState === 'ended'))).toBe(true);
    await page.evaluate(() => { (window as unknown as ObservedWindow).testTracks = []; });
  }
  await page.getByLabel('Email address').fill(role + '@e2e.test'); await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const code = (await page.getByText('Local development OTP:').locator('strong').textContent())!;
  await page.getByLabel('Verification code').fill(code); await page.getByRole('button', { name: 'Verify and sign in' }).click();
  if (role === 'admin') await expect(page.getByRole('heading', { name: 'Administration', exact: true })).toBeVisible();
  else await expect(page.getByText('Signaling connected', { exact: true })).toBeVisible();
}
test.beforeEach(async ({ browser }) => {
  if (process.env.E2E_RECEIVER_BROWSER_PATH) receiverBrowser = await chromium.launch({ executablePath: process.env.E2E_RECEIVER_BROWSER_PATH, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  callerContext = await browser.newContext({ permissions: ['camera', 'microphone'] }); receiverContext = await (receiverBrowser ?? browser).newContext({ permissions: ['camera', 'microphone'] });
  caller = await callerContext.newPage(); receiver = await receiverContext.newPage(); await observe(caller); await observe(receiver);
  await login(receiver, 'receiver');
  await expect(receiver.getByRole('button', { name: 'Call sounds enabled', exact: true })).toBeDisabled();
  await login(caller, 'caller');
  await expect(caller.getByRole('button', { name: 'Request call', exact: true })).toBeEnabled();
});
test.afterEach(async () => { await callerContext?.close(); await receiverContext?.close(); await receiverBrowser?.close(); receiverBrowser = undefined; });
async function requestCall() {
  await caller.getByRole('button', { name: 'Request call', exact: true }).click();
  await expect(receiver.getByRole('button', { name: 'Accept', exact: true })).toBeVisible();
  expect(await caller.evaluate(() => (window as unknown as ObservedWindow).testPeers.length)).toBe(0);
  expect(await receiver.evaluate(() => (window as unknown as ObservedWindow).testPeers.length)).toBe(0);
  await expect.poll(() => caller.evaluate(() => (window as unknown as ObservedWindow).testTones.includes(440))).toBe(true);
  await expect.poll(() => receiver.evaluate(() => (window as unknown as ObservedWindow).testTones.includes(660))).toBe(true);
}
test('accepted call receives real audio/video in both contexts, supports controls and cleans up', async () => {
  const diagnostics = caller.getByRole('complementary', { name: 'Connection diagnostics' });
  await expect(diagnostics).toContainText('Authenticated WebSocket connected');
  await expect(diagnostics).toContainText('Ready');
  await requestCall(); await receiver.getByRole('button', { name: 'Accept', exact: true }).click();
  for (const page of [caller, receiver]) {
    await expect(page.getByRole('complementary', { name: 'Connection diagnostics' })).toContainText('Call accepted');
    try { await expect(page.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 25000 }); }
    catch (error) {
      const safeStates = await Promise.all([caller, receiver].map((participant) => participant.evaluate(() => (window as unknown as ObservedWindow).testNegotiationEvents)));
      throw new Error('Media setup failed; SDP-free negotiation states: ' + JSON.stringify(safeStates), { cause: error });
    }
    await expect.poll(async () => page.evaluate(async () => {
      const pc = (window as unknown as ObservedWindow).testPeers.at(-1)!; const stats = await pc.getStats();
      let audio = false; let video = false;
      stats.forEach((item) => { if (item.type === 'inbound-rtp') { if (item.kind === 'audio' && item.bytesReceived > 0) audio = true; if (item.kind === 'video' && item.framesDecoded > 0) video = true; } });
      return audio && video;
    }), { timeout: 15000 }).toBe(true);
  }
  const tracksBeforeSelection = await caller.evaluate(() => (window as unknown as ObservedWindow).testTracks.length);
  for (const name of ['Microphone device', 'Camera device']) {
    const selector = caller.getByRole('combobox', { name });
    const selectedDevice = await selector.inputValue();
    expect(selectedDevice).not.toBe('');
    await selector.selectOption(selectedDevice);
  }
  expect(await caller.evaluate(() => (window as unknown as ObservedWindow).testTracks.length)).toBe(tracksBeforeSelection);
  await expect(caller.getByRole('alert')).toHaveCount(0);
  await caller.getByRole('button', { name: 'Mute microphone', exact: true }).click();
  expect(await caller.evaluate(() => (window as unknown as ObservedWindow).testTracks.find((track) => track.kind === 'audio')?.enabled)).toBe(false);
  await caller.getByRole('button', { name: 'Unmute microphone', exact: true }).click();
  await caller.getByRole('button', { name: 'Turn camera off', exact: true }).click();
  expect(await caller.evaluate(() => (window as unknown as ObservedWindow).testTracks.find((track) => track.kind === 'video')?.enabled)).toBe(false);
  await caller.getByRole('button', { name: 'Turn camera on', exact: true }).click();
  // A temporary HTTP/WebSocket interruption must preserve healthy WebRTC media.
  const peersBefore = await caller.evaluate(() => (window as unknown as ObservedWindow).testPeers.length);
  await callerContext.setOffline(true);
  await expect(caller.getByText('Signaling reconnecting', { exact: true })).toBeVisible();
  expect(await caller.evaluate(() => (window as unknown as ObservedWindow).testPeers.at(-1)?.connectionState)).toBe('connected');
  await callerContext.setOffline(false);
  await expect(caller.getByText('Signaling connected', { exact: true })).toBeVisible();
  await expect.poll(() => caller.evaluate(() => (window as unknown as ObservedWindow).testPeers.length)).toBe(peersBefore);
  await caller.getByRole('button', { name: 'End call', exact: true }).click();
  for (const page of [caller, receiver]) {
    await expect(page.getByText('Call ended.', { exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => { const observed = window as unknown as ObservedWindow; return observed.testPeers.every((pc) => pc.connectionState === 'closed') && observed.testTracks.every((track) => track.readyState === 'ended'); })).toBe(true);
  }
});
test('receiver restores ringing and active calls across pages and refresh with the same call ID', async () => {
  await receiver.getByRole('button', { name: 'Dummy user page', exact: true }).click();
  await expect(receiver).toHaveURL(/\/test\/dummy-user$/);
  await caller.getByRole('button', { name: 'Request call', exact: true }).click();
  const incoming = receiver.getByRole('complementary', { name: 'Incoming call notification' });
  await expect(incoming).toBeVisible();
  const id = await receiver.getByTestId('current-call-id').textContent();
  expect(id).not.toBe('None');
  await receiver.getByRole('button', { name: 'Refresh page', exact: true }).click();
  await expect(incoming).toBeVisible();
  await expect(receiver.getByTestId('current-call-id')).toHaveText(id!);
  const enableRingtone = receiver.getByRole('button', { name: 'Enable incoming ringtone' });
  if (await enableRingtone.isVisible()) await enableRingtone.click();
  await expect.poll(() => receiver.evaluate(() => (window as unknown as ObservedWindow).testTones.includes(660))).toBe(true);
  await incoming.getByRole('button', { name: 'Accept call', exact: true }).click();
  await expect(receiver).toHaveURL(/\/$/);
  for (const page of [caller, receiver]) await expect(page.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 25000 });
  await receiver.reload();
  for (const page of [caller, receiver]) {
    await expect(page.getByText(`Call ID: ${id}`, { exact: true })).toBeVisible();
    await expect(page.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 25000 });
    await expect.poll(() => page.evaluate(async () => {
      const stats = await (window as unknown as ObservedWindow).testPeers.at(-1)!.getStats();
      let audio = false; let video = false;
      stats.forEach(item => { if (item.type === 'inbound-rtp' && item.kind === 'audio' && item.bytesReceived > 0) audio = true; if (item.type === 'inbound-rtp' && item.kind === 'video' && item.framesDecoded > 0) video = true; });
      return audio && video;
    })).toBe(true);
  }
  await caller.getByRole('button', { name: 'End call', exact: true }).click();
  await expect(incoming).toHaveCount(0);
  await receiver.getByRole('button', { name: 'Another application page', exact: true }).click();
  await caller.getByRole('button', { name: 'Request call', exact: true }).click();
  await expect(incoming).toBeVisible();
  await incoming.getByRole('button', { name: 'Accept call', exact: true }).click();
  await expect(receiver).toHaveURL(/\/$/);
  for (const page of [caller, receiver]) await expect(page.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 25000 });
  await caller.getByRole('button', { name: 'End call', exact: true }).click();
  await receiver.getByRole('button', { name: 'Another application page', exact: true }).click();
  await caller.getByRole('button', { name: 'Request call', exact: true }).click();
  await expect(incoming).toBeVisible();
  await caller.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(incoming).toHaveCount(0);
  await receiver.reload(); await expect(receiver.getByText('Socket.IO: Connected', { exact: true })).toBeVisible();
  await expect(incoming).toHaveCount(0);
});

test('receiver tabs share ringing notifications but only the accepting tab owns media', async () => {
  const otherTab = await receiverContext.newPage(); await observe(otherTab); await otherTab.goto('/test/dummy-user');
  try {
    await expect(otherTab.getByText('Socket.IO: Connected', { exact: true })).toBeVisible();
    await caller.getByRole('button', { name: 'Request call', exact: true }).click();
    for (const tab of [receiver, otherTab]) await expect(tab.getByRole('complementary', { name: 'Incoming call notification' })).toBeVisible();
    await otherTab.getByRole('button', { name: 'Accept call', exact: true }).click();
    for (const tab of [caller, otherTab]) await expect(tab.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 25000 });
    await expect(receiver.getByRole('complementary', { name: 'Incoming call notification' })).toHaveCount(0);
    expect(await receiver.evaluate(() => (window as unknown as ObservedWindow).testPeers.length)).toBe(0);
    await caller.getByRole('button', { name: 'End call', exact: true }).click();
  } finally { await otherTab.close(); }
});

test('reconnect after grace expiry clears stale acceptance and releases the old media', async () => {
  test.setTimeout(120000);
  await requestCall(); await receiver.getByRole('button', { name: 'Accept', exact: true }).click();
  for (const page of [caller, receiver]) await expect(page.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 25000 });
  await callerContext.setOffline(true);
  await expect(caller.getByText('Signaling reconnecting', { exact: true })).toBeVisible();
  await expect(receiver.getByText('Signaling reconnection timed out', { exact: true })).toBeVisible({ timeout: Number(process.env.E2E_RECONNECT_GRACE_SECONDS ?? '30') * 1000 + 5000 });
  await callerContext.setOffline(false);
  await expect(caller.getByText('Signaling connected', { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(caller.getByText('The previous call ended while signaling was disconnected. You can start a new call.', { exact: true })).toBeVisible();
  await expect(caller.getByText('Call accepted. Connecting audio and video.', { exact: true })).toHaveCount(0);
  await expect(caller.getByRole('button', { name: 'End call', exact: true })).toHaveCount(0);
  expect(await caller.evaluate(() => (window as unknown as ObservedWindow).testPeers.every(pc => pc.connectionState === 'closed'))).toBe(true);
});

test('receiver decline shows the caller a clear message and releases captured devices', async () => {
  await requestCall(); await receiver.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(caller.getByText('Your call was declined by the receiver. Please try again later.', { exact: true })).toBeVisible();
  await expect.poll(() => caller.evaluate(() => (window as unknown as ObservedWindow).testSpokenSeconds.some((duration) => duration > 3))).toBe(true);
  expect(await caller.evaluate(() => (window as unknown as ObservedWindow).testTracks.every((track) => track.readyState === 'ended'))).toBe(true);
});
test('unanswered call enforces the configured seconds deadline then shows user unavailable', async () => {
  const started = Date.now(); await requestCall();
  await expect(caller.getByText('The user is unavailable. Your call was not answered. Please try again later.', { exact: true })).toBeVisible({ timeout: (ringTimeoutSeconds + 10) * 1000 });
  expect(Date.now() - started).toBeGreaterThanOrEqual(ringTimeoutSeconds * 1000);
  await expect(receiver.getByRole('button', { name: 'Accept', exact: true })).not.toBeVisible();
  expect(await caller.evaluate(() => (window as unknown as ObservedWindow).testSpokenSeconds.some((duration) => duration > 3))).toBe(true);
});
test('busy receiver queues callers, shows corner metadata, allows leaving, and promotes the next real call', async ({ browser }) => {
  const firstContext = await browser.newContext({ permissions: ['camera', 'microphone'] }); const secondContext = await browser.newContext({ permissions: ['camera', 'microphone'] });
  try {
    await requestCall(); await receiver.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(receiver.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 25000 });
    const first = await firstContext.newPage(); const second = await secondContext.newPage(); await observe(first); await observe(second);
    await login(first, 'waiting'); await first.getByRole('button', { name: 'Request call', exact: true }).click();
    await expect(first.getByText('Queue position: 1', { exact: true })).toBeVisible();
    const panel = receiver.getByRole('complementary', { name: 'Waiting calls' });
    await expect(panel.getByText('E2E WAITING', { exact: true })).toBeVisible(); await expect(panel.getByText('127.0.0.1', { exact: true })).toBeVisible();
    expect(await first.evaluate(() => (window as unknown as ObservedWindow).testPeers.length)).toBe(0);
    expect(await first.evaluate(() => (window as unknown as ObservedWindow).testTracks.length)).toBe(0);
    expect(await first.evaluate(() => (window as unknown as ObservedWindow).testSpokenSeconds.some((duration) => duration > 3))).toBe(true);
    await login(second, 'waiting2'); await second.getByRole('button', { name: 'Request call', exact: true }).click();
    await expect(second.getByText('Queue position: 2', { exact: true })).toBeVisible();
    await first.getByRole('button', { name: 'Leave queue', exact: true }).click();
    await expect(second.getByText('Queue position: 1', { exact: true })).toBeVisible();
    await expect(panel.getByText('E2E WAITING', { exact: true })).not.toBeVisible();
    await expect(receiver.getByText('Audio/video connected', { exact: true })).toBeVisible();
    await caller.getByRole('button', { name: 'End call', exact: true }).click();
    await expect(receiver.getByRole('button', { name: 'Accept', exact: true })).toBeVisible();
    await expect(receiver.getByText('Incoming call from E2E WAITING2', { exact: true }).first()).toBeVisible();
    await expect(panel).not.toBeVisible(); expect(await second.evaluate(() => (window as unknown as ObservedWindow).testPeers.length)).toBe(0);
    await receiver.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(second.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 25000 });
    await expect.poll(async () => second.evaluate(async () => {
      const stats = await (window as unknown as ObservedWindow).testPeers.at(-1)!.getStats(); let video = false; let audio = false;
      stats.forEach((item) => { if (item.type === 'inbound-rtp') { if (item.kind === 'video' && item.framesDecoded > 0) video = true; if (item.kind === 'audio' && item.bytesReceived > 0) audio = true; } });
      return video && audio;
    })).toBe(true);
    await second.getByRole('button', { name: 'End call', exact: true }).click();
  } finally { await firstContext.close(); await secondContext.close(); }
});
test('admin manages locations/desks and creates immediately usable caller/receiver accounts without media access', async ({ browser }) => {
  const adminContext = await browser.newContext(); const newReceiverContext = await browser.newContext({ permissions: ['camera', 'microphone'] }); const newCallerContext = await browser.newContext({ permissions: ['camera', 'microphone'] });
  try {
    const page = await adminContext.newPage(); await observe(page); await login(page, 'admin');
    await page.getByLabel('Location name', { exact: true }).fill('Remote Office'); await page.getByLabel('Location address').fill('Building B');
    await page.getByRole('button', { name: 'Create location', exact: true }).click(); await expect(page.getByText('Location saved.', { exact: true })).toBeVisible();
    await page.getByRole('combobox', { name: 'Desk location', exact: true }).selectOption({ label: 'Remote Office' }); await page.getByLabel('Desk name', { exact: true }).fill('Office Desk A'); await page.getByLabel('Desk ID', { exact: true }).fill('office-desk-a');
    await page.getByRole('button', { name: 'Create desk', exact: true }).click(); await expect(page.getByText('Receiver desk saved.', { exact: true })).toBeVisible();
    const create = async (name: 'newreceiver' | 'newcaller', role: 'RECEIVER' | 'CALLER') => {
      await page.getByLabel('Account display name').fill(name); await page.getByLabel('Account email').fill(name + '@e2e.test'); await page.getByLabel('Initial password', { exact: true }).fill(password); await page.getByRole('combobox', { name: 'Account role', exact: true }).selectOption(role);
      if (role === 'RECEIVER') await page.getByRole('combobox', { name: 'Assigned receiver desk', exact: true }).selectOption({ label: 'Remote Office / Office Desk A' });
      else await page.getByRole('checkbox', { name: 'Remote Office / Office Desk A' }).check();
      await page.getByRole('button', { name: 'Create account', exact: true }).click(); await expect(page.getByText('Account created. The user can sign in now; no restart required.', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Initial password', { exact: true })).toHaveValue('');
    };
    await create('newreceiver', 'RECEIVER'); await create('newcaller', 'CALLER');
    expect(await page.evaluate(() => (window as unknown as ObservedWindow).testPeers.length)).toBe(0); expect(await page.evaluate(() => (window as unknown as ObservedWindow).testTracks.length)).toBe(0);
    const denied = await caller.request.get('/api/admin/directory'); expect(denied.status()).toBe(403);
    const newReceiver = await newReceiverContext.newPage(); const newCaller = await newCallerContext.newPage(); await observe(newReceiver); await observe(newCaller);
    await login(newReceiver, 'newreceiver'); await login(newCaller, 'newcaller');
    await expect(newCaller.getByRole('option', { name: 'Remote Office ? 1 available / 0 busy / 0 offline', exact: true })).toBeAttached();
    await newCaller.getByRole('button', { name: 'Request call', exact: true }).click(); await newReceiver.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(newCaller.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 25000 });
    await newCaller.getByRole('button', { name: 'End call', exact: true }).click();
    await page.getByRole('button', { name: 'Disable newcaller', exact: true }).click(); await expect(page.getByText('Account disabled and sessions revoked.', { exact: true })).toBeVisible();
    await expect.poll(async () => (await newCaller.request.get('/api/auth/me')).status()).toBe(401);
  } finally { await Promise.allSettled([adminContext.close(), newReceiverContext.close(), newCallerContext.close()]); }
});


test('location routes concurrent calls to two desks and promotes its queue to whichever receiver becomes free', async ({ browser }) => {
  const receiver2Context = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const secondContext = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const queuedContext = await browser.newContext({ permissions: ['camera', 'microphone'] });
  try {
    const receiver2 = await receiver2Context.newPage(); const second = await secondContext.newPage(); const queued = await queuedContext.newPage();
    for (const page of [receiver2, second, queued]) await observe(page);
    await login(second, 'waiting'); await login(queued, 'waiting2');
    await expect(caller.getByLabel('Location', { exact: true })).toBeVisible();
    await requestCall(); await receiver.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(caller.getByText('Audio/video connected', { exact: true })).toBeVisible();
    await login(receiver2, 'receiver2');
    await expect(receiver2.getByText('Receiver status: ONLINE', { exact: true })).toBeVisible();
    await second.getByRole('button', { name: 'Request call', exact: true }).click();
    await expect(receiver2.getByRole('button', { name: 'Accept', exact: true })).toBeVisible();
    await receiver2.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(second.getByText('Audio/video connected', { exact: true })).toBeVisible();
    await queued.getByRole('button', { name: 'Request call', exact: true }).click();
    await expect(queued.getByRole('button', { name: 'Leave queue', exact: true })).toBeVisible();
    expect(await queued.evaluate(() => (window as unknown as ObservedWindow).testPeers.length)).toBe(0);
    await expect(receiver.getByRole('complementary', { name: 'Waiting calls' })).toBeVisible();
    await expect(receiver2.getByRole('complementary', { name: 'Waiting calls' })).toBeVisible();
    await receiver2.getByRole('button', { name: 'End call', exact: true }).click();
    await expect(receiver2.getByRole('button', { name: 'Accept', exact: true })).toBeVisible();
    await expect(queued.getByRole('status').filter({ hasText: /^Calling receiver$/ })).toBeVisible();
    await expect(receiver.getByText('Audio/video connected', { exact: true })).toBeVisible();
    await receiver2.getByRole('button', { name: 'Accept', exact: true }).click();
    for (const page of [queued, receiver2]) {
      await expect(page.getByText('Audio/video connected', { exact: true })).toBeVisible();
      await expect.poll(() => page.evaluate(async () => {
        const stats = await (window as unknown as ObservedWindow).testPeers.at(-1)!.getStats(); let audio = false; let video = false;
        stats.forEach(item => { if (item.type === 'inbound-rtp' && item.kind === 'audio' && item.bytesReceived > 0) audio = true; if (item.type === 'inbound-rtp' && item.kind === 'video' && item.framesDecoded > 0) video = true; });
        return audio && video;
      })).toBe(true);
    }
    await queued.getByRole('button', { name: 'End call', exact: true }).click();
    await caller.getByRole('button', { name: 'End call', exact: true }).click();
  } finally { await Promise.allSettled([receiver2Context.close(), secondContext.close(), queuedContext.close()]); }
});
