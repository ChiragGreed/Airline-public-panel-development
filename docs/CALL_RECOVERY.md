# Receiver notifications and page recovery

The existing Calling App shell keeps `OperationalWorkspace` mounted while navigating between participant pages. Its existing authenticated Socket.IO connection, media hooks and ringtone service are reused. This repository contains the generic Calling App. Integrating the notification into another application's shell requires that application's source and authentication contract.

## Supported flow

Sign in as Receiver, then choose **Dummy user page** or open `/test/dummy-user`. Initiate a call from an authorized Caller in another browser/profile. The floating notification shows the caller, reference, ringing status and original call ID. It remains available after a receiver page refresh within the configured grace period. **Accept call** uses the same server call, stops ringing, accepts it and navigates to the existing calling page `/` without reloading or replacing the socket. **Reject call** ends ringing. The **Another application page** link exercises the same behavior at `/test/another-page`.

The dummy page uses the actual signed-in user and live signaling. It displays connection state, call state, call ID, refresh/navigation controls and the existing bounded diagnostic event panel. It does not create a mock identity or simulated signaling authority.

The floating alert is shared across authenticated participant routes. The separate `/admin` portal remains excluded from media and receiver operations. Separate participants must use separate browser profiles because their authentication cookies differ.

## Backend synchronization

`call:sync` accepts a request ID and `freshPeer` flag. The server derives the caller/receiver from the authenticated session, looks up that participant's current call, validates current membership/receiver assignment and processes expiry before returning a snapshot. No client-supplied user, role or call ID selects the restored call. A ringing call is re-emitted with its original ID and deadline; cancelled, expired or terminal calls return no active call.

Receiver disconnect during ringing preserves the reservation for `RECONNECT_GRACE_SECONDS`, bounded by the original `RING_TIMEOUT_SECONDS` deadline. Caller cancellation and caller disconnect still cancel ringing. Location queues retain their FIFO position while the reservation is held. Acceptance, rejection, expiry or grace timeout releases it and dispatches eligible waiting callers.

For an accepted call, a fresh page reinitializes native WebRTC using a new negotiation generation and the existing call ID. The surviving participant restarts ICE through the existing generation-update path. TURN usernames include the call generation, and the surviving peer refreshes its ICE configuration before each restart; this prevents old allocations from exhausting the same username's quota during refresh recovery. The existing per-user and total TURN allocation limits remain unchanged. A temporary socket interruption in the same mounted page retains healthy media and does not create a fresh peer. Accepted-call-only ICE configuration, membership checks, deterministic polite/impolite roles and bounded recovery remain enforced.

This is the existing single in-memory authority. There is no Redis in this repository. Backend/container restart revokes sessions and loses active calls and queues; these changes do not make state restart-safe or distributed.

## Multiple receiver tabs

Up to five tabs may share one authenticated Receiver session. One tab owns registration and media; other tabs observe incoming-call/state notifications without receiving offers, answers, ICE candidates or reconnect credentials. Observers cannot send media signaling. The tab accepting a ringing call atomically takes ownership; simultaneous acceptance succeeds once. The previous owner releases its devices and peer connection. Observer tabs periodically synchronize and can claim ownership if the prior owner disappears. Every operation rechecks the live session; logout/disable revokes observer connections as well.

## Audio and desktop notifications

Ringing uses the existing looping audio service. Browser autoplay rules may prevent sound after a refresh: click **Enable incoming ringtone**, or interact with the page to unlock audio. No browser policy is bypassed. Clicking Accept stops the tone before device preparation and server acceptance.

The alert offers **Enable desktop notifications** when browser permission has not been decided. When permission is already granted and the receiver page is hidden, a desktop notification uses the call ID as its tag to avoid duplicate entries. It closes on call completion, component cleanup or page departure. Clicking it focuses the app; acceptance stays in the authenticated application. Browsers/OS policy may suppress desktop delivery; the in-app alert remains available. Physical OS notification presentation is separate from automated notification-lifecycle verification.

## Verify locally with CMD

Long calls send authenticated participant heartbeats and renew configured TURN credentials before expiry. Absolute login expiry still ends calls; sign in again when the session expires. Transport outages beyond the configured grace still terminate the call.

For the Docker smoke test's accelerated TURN renewal scenario, run these additional CMD commands before starting the smoke script. The test retains real server-signed credentials and shortens only client expiry metadata. Node uses the installed system certificate trust; TLS verification remains enabled.

```cmd
set "NODE_OPTIONS=--preserve-symlinks --preserve-symlinks-main --use-system-ca"
set "DOCKER_EXPECT_RELAY=true"
set "DOCKER_TEST_RECOVERY=false"
set "DOCKER_TEST_RENEWAL=true"
node e2e/docker-https-smoke.mjs
```

```cmd
cd /d D:\AI_PROJECT\PVR
set "NODE_OPTIONS=--preserve-symlinks --preserve-symlinks-main"
set "PLAYWRIGHT_CHROMIUM_PATH=C:\Users\AlokKumar\AppData\Local\ms-playwright\chromium-1243\chrome-win64\chrome.exe"
set "E2E_RECEIVER_BROWSER_PATH=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
set "E2E_RING_TIMEOUT_SECONDS=15"
node C:\nvm4w\nodejs\node_modules\npm\bin\npm-cli.js run test:e2e
```

These executable paths are workstation-specific. On other installations use the normal npm launcher and installed Playwright/Edge paths. Each browser scenario provisions isolated accounts and backend/frontend processes, with real browser test media. Tests do not disable authentication or rate limits. Use physical camera/microphone and separate approved networks to verify actual device and deployed TURN behavior.

Local runtime adjustment on 14 October 2026: this workspace's ignored .env and .env.docker now use RECONNECT_GRACE_SECONDS=120 to tolerate the previously reported approximately 90-second outage. The committed templates retain their 30-second default. The supported range is 5–120 seconds; original ringing deadlines still apply. Native configuration takes effect on backend restart. Longer outages, expired authentication or backend restart cannot resume a terminal call. Connection diagnostics now include allowlisted WebSocket disconnect reasons.
