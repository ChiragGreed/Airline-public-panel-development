# Local audio/video calling

Use separate browser profiles or a private window for caller and receiver. Sign in with their own accounts. The receiver registers its assigned receiver automatically; the **Verify and sign in** gesture unlocks audio before the authentication request so incoming ringing plays automatically without another button. The caller's **Request call** click also unlocks audio. A restored session after a fresh page load can still be blocked by browser autoplay policy; any click/key in the signed-in page retries unlocking, and **Enable call sounds** remains a fallback. Allow camera/microphone access. Capture supplies a real local preview; no SDP/ICE or peer connection starts until the receiver accepts. The receiver grants media permission when accepting.

After acceptance, both peers fetch authenticated `/api/calls/:callId/ice` configuration. Membership and accepted state are checked server-side. Native RTCPeerConnection transports audio/video directly, with server-assigned polite/impolite roles, offer collision handling, candidate buffering and stale generation checks. A muted local video prevents preview feedback. Remote playback has an explicit play button if browser autoplay blocks it. Connected media is indicated by the peer connection, independently of signaling status.

Microphone/camera controls toggle actual tracks. Device selectors acquire the selected hardware and replace sender tracks. Screen sharing uses getDisplayMedia and replaceTrack; stopping restores the camera. Pending capture is invalidated on cleanup and tracks from a late permission response are stopped. End/rejection/cancel/timeout close connections, remove listeners, clear timers and stop capture. Page refresh restores the same participant call from the live authenticated session through call:sync, increments negotiation generation for the fresh peer and reacquires media within the reconnect grace period. See CALL_RECOVERY.md.

## Alerts and calling wall

Caller ringback and receiver double ringing use the local Web Audio API. Bundled offline-generated WAV announcements speak the same text shown for decline and no answer; an installed local English speech voice is a fallback. No external speech service receives messages. Physical speakers/headsets and browser volume must be checked by the operator.

Set `RING_TIMEOUT_SECONDS=60` in the root `.env`; the value is whole seconds only (5–120), with 60 as the default. Restart the backend after changing it. The server converts seconds to milliseconds internally and publishes the actual deadline for the countdown, including calls promoted from the queue. At the deadline it releases the call and shows/speaks “The user is unavailable. Your call was not answered. Please try again later.” Rejection shows “Your call was declined by the receiver. Please try again later.” The video wall includes pulse/ringing/dot animations and a media-connection spinner, respects reduced-motion preferences, and displays real local/remote streams.

## Network limits

Local development uses `iceTransportPolicy=all` and no external STUN/TURN by default. Same-machine browser tests use genuine Chromium-generated test media and native host ICE candidates. Connections across NAT/firewalls require an actual configured self-hosted relay.

Set backend-only `TURN_URLS` (comma-separated turn/turns URLs) and configure either `TURN_SHARED_SECRET` for Coturn REST authentication or both `TURN_USERNAME` and `TURN_PASSWORD` for fixed credentials supplied by the TURN operator. REST credentials are short-lived and call/user-bound. Fixed credentials are delivered only after call acceptance, but remain reusable by call participants and must be rotated if exposed. `ICE_TRANSPORT_POLICY=relay` rejects missing TURN URLs or credentials. Production startup remains closed until the approved identity adapter exists. Coturn deployment/allocation, forced relay, WAF and physical target networks remain unverified.

Healthy media is preserved across a temporary signaling interruption. Reconnect rotates the capability and both peers report current connection status again. Media failures have at most two recovery attempts; only the impolite peer requests the next server generation. TURN credentials are refreshed on every negotiation generation before ICE restart. Sustained signaling loss is terminated by the server's configured reconnect grace. Forced ICE-failure recovery and large-scale/split-network behavior still need dedicated testing.

## Verification

The impolite participant renews TURN credentials one minute before expiry through an authenticated generation change. Both peers fetch fresh configuration; healthy connections reset the consecutive recovery-attempt count. Renewal timers stop on termination. Participant session heartbeats maintain idle activity, but never extend the absolute authentication expiry. The login session displays a warning during its final two minutes.

`npm run check` includes lint, strict application/tool/test types, unit/integration tests and builds. `npm run test:e2e` starts isolated servers on 5101/5180 with temporary generated identities/SQLite and independent browser contexts. It leaves the operator's 5000/5173 app and accounts alone. Run `npx playwright install chromium` if no compatible browser is installed, or set `PLAYWRIGHT_CHROMIUM_PATH` to an installed executable. Traces, screenshots and video recording are disabled to avoid retained authentication/SDP artifacts.

E2E checks genuine received audio bytes and decoded video frames in both contexts, no peer connections before acceptance, mic/camera toggles, signaling reconnect without connection replacement, hangup cleanup, real ringing oscillator starts, decline playback through decoded WAV buffers, and the full real-time 60-second unanswered-call flow. Human audibility, physical cameras, screen-share picker/restore, hardware swapping, TURN allocation and deployment devices are separate operator/infrastructure checks.

Native negotiation references: [MDN perfect negotiation](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Perfect_negotiation), [MDN ICE restart](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/restartIce).

