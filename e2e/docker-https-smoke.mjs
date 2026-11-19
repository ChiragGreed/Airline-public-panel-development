import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
const baseURL = process.env.DOCKER_APP_URL ?? 'https://localhost';
let stage = 'browser startup';
if (!baseURL.startsWith('https://')) throw new Error('Docker smoke test requires HTTPS');
// Operator-owned ignored credential note; no credentials are emitted or captured as artifacts.
const note = await readFile(new URL('../local_cred.txt', import.meta.url), 'utf8').then(value => value.replaceAll('\r\n', '\n'));
const credentials = role => {
  const section = note.split(role)[1];
  const email = section?.match(/Email: ([^\r\n]+)/)?.[1];
  const password = section?.match(/Password: ([^\r\n]+)/)?.[1];
  if (!email || !password) throw new Error('Required local account note is missing');
  return { email, password };
};
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}),
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
let receiverBrowser;
try {
  if (process.env.E2E_RECEIVER_BROWSER_PATH) receiverBrowser = await chromium.launch({ executablePath: process.env.E2E_RECEIVER_BROWSER_PATH, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const contexts = await Promise.all([browser, receiverBrowser ?? browser, browser].map(engine => engine.newContext({ baseURL, permissions: ['camera', 'microphone'], ignoreHTTPSErrors: false })));
  const [admin, receiver, caller] = await Promise.all(contexts.map(context => context.newPage()));
  if (process.env.DOCKER_TEST_RENEWAL === 'true') await caller.route('**/api/calls/*/ice', async route => {
    // Playwright request failures include authentication headers; do not emit
    // the raw error. Node must trust the local CA for this accelerated test.
    const response = await route.fetch().catch(() => undefined);
    if (!response) return route.abort('failed');
    if (!response.ok()) return route.fulfill({ response });
    // Keep the real server-signed TURN credentials, shorten only client expiry
    // metadata to exercise multiple renewal cycles without a ten-minute wait.
    const configuration = await response.json();
    await route.fulfill({ response, json: { ...configuration, expiresAt: Date.now() + 62000 } });
  });
  for (const page of [caller, receiver]) await page.addInitScript(() => {
    const NativePeer = window.RTCPeerConnection;
    window.dockerTestPeers = [];
    window.dockerNegotiation = [];
    window.RTCPeerConnection = class extends NativePeer {
      constructor(configuration) { super(configuration); window.dockerTestPeers.push(this); }
      async setLocalDescription(description) {
        window.dockerNegotiation.push(`local:${description?.type ?? 'auto'}:${this.signalingState}`);
        try { await super.setLocalDescription(description); } catch (error) { window.dockerNegotiation.push(`local-error:${error.name}`); throw error; }
      }
      async setRemoteDescription(description) {
        window.dockerNegotiation.push(`remote:${description.type}:${this.signalingState}`);
        try { await super.setRemoteDescription(description); } catch (error) { window.dockerNegotiation.push(`remote-error:${error.name}`); throw error; }
      }
      async addIceCandidate(candidate) {
        window.dockerNegotiation.push(`candidate:${candidate?.sdpMid ?? 'none'}:${candidate?.sdpMLineIndex ?? 'none'}`);
        try { await super.addIceCandidate(candidate); } catch (error) { window.dockerNegotiation.push(`candidate-error:${error.name}`); throw error; }
      }
    };
  });
  async function login(page, section, path) {
    stage = `${section.trim()} login`;
    const account = credentials(section);
    await page.goto(path);
    expect(await page.evaluate(() => window.isSecureContext)).toBe(true);
    await page.getByLabel('Email address').fill(account.email);
    await page.getByLabel('Password', { exact: true }).fill(account.password);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const code = await page.getByText('Local development OTP:').locator('strong').textContent();
    if (!code) throw new Error('Local OTP preview is required for this operator test');
    await page.getByLabel('Verification code').fill(code);
    await page.getByRole('button', { name: 'Verify and sign in' }).click();
    await expect.poll(async () => {
      const session = (await page.context().cookies()).find(cookie => cookie.name === 'calling_app_session');
      return Boolean(session?.secure && session.httpOnly && session.sameSite === 'Strict');
    }).toBe(true);
  }
  await login(admin, 'Administrator', '/admin');
  await expect(admin.getByRole('heading', { name: 'Administration', exact: true })).toBeVisible();
  await login(receiver, 'Receiver\n', '/');
  stage = 'receiver signaling';
  await expect(receiver.getByText('Signaling connected', { exact: true })).toBeVisible();
  await login(caller, 'Caller 1', '/');
  stage = 'caller signaling';
  await expect(caller.getByText('Signaling connected', { exact: true })).toBeVisible();
  expect(await caller.evaluate(async () => (await fetch('/api/admin/directory')).status)).toBe(403);
  if (process.env.DOCKER_TEST_RECOVERY === 'true') await receiver.getByRole('button', { name: 'Dummy user page', exact: true }).click();
  await caller.getByRole('button', { name: 'Request call', exact: true }).click();
  stage = 'receiver acceptance';
  let restoredId;
  if (process.env.DOCKER_TEST_RECOVERY === 'true') {
    await expect(receiver.getByRole('complementary', { name: 'Incoming call notification' })).toBeVisible();
    restoredId = await receiver.getByTestId('current-call-id').textContent();
    stage = 'ringing page recovery';
    await receiver.reload();
    await expect(receiver.getByTestId('current-call-id')).toHaveText(restoredId);
    await receiver.getByRole('button', { name: 'Accept call', exact: true }).click();
    await expect(receiver).toHaveURL(new URL('/', baseURL).href);
  } else await receiver.getByRole('button', { name: 'Accept', exact: true }).click();
  for (const page of [caller, receiver]) {
    stage = 'media connection';
    await expect(page.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 25000 });
    await expect.poll(() => page.evaluate(async () => {
      const stats = await window.dockerTestPeers.at(-1).getStats();
      let audio = false; let video = false;
      stats.forEach(item => {
        if (item.type === 'inbound-rtp' && item.kind === 'audio' && item.bytesReceived > 0) audio = true;
        if (item.type === 'inbound-rtp' && item.kind === 'video' && item.framesDecoded > 0) video = true;
      });
      let relay = false;
      stats.forEach(item => {
        if (item.type === 'transport' && item.selectedCandidatePairId) {
          const pair = stats.get(item.selectedCandidatePairId);
          relay = stats.get(pair?.localCandidateId)?.candidateType === 'relay';
        }
      });
      return { media: audio && video, relay };
    }), { timeout: 15000 }).toMatchObject({ media: true, ...(process.env.DOCKER_EXPECT_RELAY === 'true' ? { relay: true } : {}) });
  }
  if (process.env.DOCKER_TEST_RECOVERY === 'true') {
    stage = 'active page recovery';
    await receiver.reload();
    for (const page of [caller, receiver]) {
      await expect(page.getByText(`Call ID: ${restoredId}`, { exact: true })).toBeVisible();
      await expect(page.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 25000 });
      await expect.poll(() => page.evaluate(async () => {
        const stats = await window.dockerTestPeers.at(-1).getStats();
        let audio = false; let video = false;
        stats.forEach(item => { if (item.type === 'inbound-rtp' && item.kind === 'audio' && item.bytesReceived > 0) audio = true; if (item.type === 'inbound-rtp' && item.kind === 'video' && item.framesDecoded > 0) video = true; });
        return audio && video;
      })).toBe(true);
    }
  }
  if (process.env.DOCKER_TEST_RENEWAL === 'true') {
    stage = 'scheduled TURN renewal';
    await expect.poll(() => caller.evaluate(() => window.dockerNegotiation.filter(event => event === 'local:auto:stable').length), { timeout: 30000 }).toBeGreaterThanOrEqual(4);
    for (const page of [caller, receiver]) await expect(page.getByText('Audio/video connected', { exact: true })).toBeVisible({ timeout: 10000 });
    console.log('PASS: three scheduled credential renewal cycles retained connected media.');
  }
  await caller.getByRole('button', { name: 'End call', exact: true }).click();
  await expect(caller.getByRole('button', { name: 'Request call', exact: true })).toBeEnabled();
  console.log('PASS: trusted Docker HTTPS, Secure OTP sessions, admin separation, WSS signaling, genuine bidirectional audio/video and hangup.');
  if (process.env.DOCKER_TEST_RECOVERY === 'true') console.log('PASS: ringing and active receiver refresh preserve call ID and restore media.');
} catch {
  console.error(`Docker HTTPS smoke test failed at ${stage}. Sensitive browser/request errors are suppressed.`);
  for (const engine of [browser, receiverBrowser].filter(Boolean)) for (const context of engine.contexts()) for (const page of context.pages()) {
    const safe = await page.evaluate(() => ({
      peers: (window.dockerTestPeers ?? []).map(pc => ({ connection: pc.connectionState, signaling: pc.signalingState, ice: pc.iceConnectionState, gathering: pc.iceGatheringState,
        localCandidates: (pc.localDescription?.sdp.match(/^a=candidate:/gm) ?? []).length, remoteCandidates: (pc.remoteDescription?.sdp.match(/^a=candidate:/gm) ?? []).length })),
      negotiation: window.dockerNegotiation ?? [],
      errors: [...document.querySelectorAll('[role="alert"]')].map(node => node.textContent ?? '').filter(message => /^Audio\/video failed during [a-zA-Z ]+( \([a-zA-Z_]+\))?\.$/.test(message)),
    })).catch(() => null);
    if (safe) console.error(JSON.stringify(safe));
  }
  process.exitCode = 1;
} finally { await receiverBrowser?.close(); await browser.close(); }
