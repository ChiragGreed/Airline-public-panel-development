# Calling App master specification

## Mission
Build a generic self-hosted one-to-one WebRTC audio/video calling app. Product copy, source, configuration and documents use Calling App, Caller and Receiver terminology. Implement working source, meaningful tests and operational documentation; do not claim a phase complete from file existence.

## Technology and boundaries
Use strict TypeScript, React 19, Vite, Tailwind CSS, Lucide, native browser WebRTC, Express, Socket.IO, Zod and Pino. Use Node.js 24 LTS. Pin dependencies and production images, keep the npm lockfile, and validate compatibility before upgrades. Use Vitest, Testing Library, Supertest and Playwright appropriately.

Use one authoritative signaling process initially. Admission and receiver reservation are synchronous and atomic. Sessions, calls and queues are in-memory and cannot survive restart or coordinate multiple replicas. The backend forwards signaling; encrypted media flows directly or through a self-hosted Coturn relay. Exactly one caller and one receiver may exchange media in a call. No conferencing, recording, SFU, MCU, silent administrative participation or external calling service.

## Identity and authentication
CALLER chooses a permitted location and is routed server-side to an available authorized receiver desk. RECEIVER registers its server-assigned receiver endpoint and accepts/declines calls. ADMIN manages locations, receiver desks and caller/receiver accounts, plus explicitly authorized operational metadata; administrators cannot participate in media calls. Browser-selected roles, identities, receiver assignments and membership claims are never trusted.

Password login requires a short-lived, browser-bound, single-use OTP. Limit guesses and resends, rotate sessions after verification and revoke them on logout. Defaults are 1800-second absolute and idle limits. Production authentication must fail closed until an approved production provider is configured; never invent provider endpoints.

Development uses file-backed salted scrypt account hashes and local SQLite OTP. SMTP is optional through .env; Mailtrap sandbox is development-only. The authorized LOCAL_SHOW_OTP option displays generated codes only in development/database login and resend responses. Never log credentials, tokens or OTPs, or retain them in browser storage. Local users have authorizedReceiverIds and receivers have an assignedReceiverId. Account files, local .env, databases, permanent TURN secrets and certificates must be ignored by Git.

## Receiver presence and call lifecycle
1. Authenticate and register the assigned receiver endpoint; maintain heartbeat and bounded presence expiry.
2. Callers view permitted locations and request a location call with an optional callReference; the server chooses an available authorized desk.
3. Enforce one active/waiting request per caller and one active media call per receiver endpoint.
4. Available receivers receive incoming caller/reference information and accept or decline.
5. When all eligible desks at a location are busy, keep a shared waiting queue of at most ten callers with a five-minute deadline. Waiting tickets have no assigned receiver or media access. Eligible registered receivers at that location see permitted waiting metadata and may decline a ticket. Callers see positions and may leave.
6. When any eligible desk becomes available, atomically route the oldest compatible waiting request to it and start its ringing deadline. Receiver acceptance remains mandatory before media or ICE configuration.
7. RING_TIMEOUT_SECONDS in .env stores whole seconds only, allowed 5–120, default 60. The frontend uses the server-published deadline. Do not apply this ringing timeout while queued.
8. Cancellation, decline, expiry, disconnection, media failure and hangup release the appropriate state and resources without affecting unrelated active calls.

States: CREATED, QUEUED, RINGING, REJECTED, CANCELLED, TIMED_OUT, ACCEPTED, CONNECTING, CONNECTED, RECONNECTING, FAILED, ENDED. Receiver states: OFFLINE, ONLINE, RINGING, BUSY, IN_CALL, RECONNECTING.

## API and signaling
Shared Zod schemas and typed Socket.IO contracts are canonical. Validate each operation, role, endpoint permission, membership, state, request UUID and negotiation generation. Acknowledge mutations and support bounded idempotent retries. Restrict exact origins and rate-limit API/socket operations. Cookies use generic application names and secure production attributes.

Current paths: /api/auth/status, login, admin/login, verify, resend, cancel, me, logout; /api/locations/available; /api/receivers/available; /api/calls/:callId; /api/calls/:callId/ice; /health/live and /health/ready. Current receiver events are receiver:register, receiver:heartbeat and receiver:status. Call events include initiate, incoming, queue, accept, reject, cancel, end, accepted, updated, ended, rejected, timeout, error, reconnect, restart, offer, answer, ice-candidate and connection-state under the call namespace.

Authenticate every handshake, event and credential issuance. Live sessions own rotating reconnect capabilities. Reject foreign/stale signaling. Only accepted participants obtain TURN credentials. Prefer call-bound, short-lived HMAC Coturn credentials. If the TURN provider only supports fixed username/password credentials, allow them only after call acceptance and document that participants can extract and reuse them until rotated; production approval must explicitly accept this risk. Never expose permanent REST shared secrets. Use backend-observed connection IP for receiver-only queue metadata; forwarded headers require an explicitly approved proxy trust policy. Do not log IP metadata, raw ICE addresses, complete SDP or media.

## Native media and user experience
Separate media lifecycle hooks from visual components. Use getUserMedia, getDisplayMedia, RTCPeerConnection, replaceTrack and optional getStats. Gate negotiation on acceptance. Implement server-assigned polite/impolite perfect negotiation, rollback/collision handling, bounded early-message and candidate queues, generation rejection and bounded ICE recovery. Preserve healthy media through temporary signaling loss. Production ICE defaults to relay and requires approved self-hosted TURN configuration; local development can use host ICE.

Provide real local/remote video, responsive layout, camera/microphone controls, device selectors, screen sharing and camera restoration, clear connection status, permission errors and a hangup action. Stop tracks from late permission responses and clean up peer connections, listeners, timers and audio resources on termination, logout and unmount, including React Strict Mode replay.

Provide light/dark themes, accessible labels and show/hide password control. Caller Request call and receiver login verification gestures unlock audio. Incoming receiver ringing plays automatically after login. Restored pages retain an explicit fallback when browser autoplay policy requires interaction. Use local tones and bundled spoken decline/unavailable/queue messages, without external speech processing. Show calling/loading animations and a compact waiting panel; respect reduced motion. Do not equate signaling connectivity with working media.

## Deployment and production prerequisites
Implement pinned, non-root multi-stage images and Compose profiles for integrated, development, application-only and separate TURN hosting. Provide HTTPS ingress, same-authority internal/public routing if needed, WebSocket forwarding and private backend access. Configure Coturn UDP/TCP/TLS, REST authentication, relay ranges, NAT/public mapping and destination restrictions. Mount secrets/certificates read-only and document health/readiness, restart and shutdown. Reverse-proxy/WAF integration is deployment-specific.

Required inputs: approved identity claims/provider, receiver access/assignment rules, DNS and certificates, proxy trust/routing, relay interfaces/NAT mapping, firewall approvals, retention and operational ownership. Keep dependent production paths closed while completing independent local work.

## Ordered delivery phases
1. Repository/architecture: strict workspaces, real shared contracts, health and fail-closed baseline.
2. Backend: authentication, receiver presence, atomic lifecycle/queues, validated signaling, TURN issuance, safe auditing and rate limits.
3. WebRTC: capture, acceptance-gated negotiation, media/device/display lifecycle, connection recovery and cleanup.
4. React: caller/receiver workflows, alerts, video/controls, accessibility, themes and errors.
5. Infrastructure: Docker, Compose, HTTPS ingress, Coturn, network/firewall/proxy documentation and validation where available.
6. Testing/security: meaningful backend/UI coverage, independent real-browser test media, real relay allocation/forced-relay verification, authorization/secrets/origin/retention review.
7. Delivery: exact inventory, executed commands/results, current workflows, limitations, prerequisites and acceptance evidence.

Run npm run lint, npm run typecheck, npm test, npm run build and npm run check after phases. Browser tests must use independent contexts and actual browser-generated media, not simulated application media. Verify unauthorized roles, identity forgery, expired sessions, cross-call signaling, concurrency, queues, retries, timers, reconnects, audio, devices and resource cleanup. Physical network, relay, TLS ingress and device tests are BLOCKED or NOT TESTED until executed.

## Acceptance evidence
Report each criterion as PASS, FAIL, BLOCKED or NOT TESTED; PASS requires executed evidence and must state its tested environment.

| ID | Requirement |
|---|---|
| AC-01 | Caller application loads over approved HTTPS ingress |
| AC-02 | Receiver authenticates through approved production identity |
| AC-03 | Receiver maintains secure signaling |
| AC-04 | Caller sees allowed available receivers |
| AC-05 | Caller initiates a call |
| AC-06 | Receiver receives incoming notification |
| AC-07 | Receiver accepts/declines |
| AC-08 | Configured unanswered-call timeout is enforced |
| AC-09 | One active call per receiver with bounded FIFO waiting |
| AC-10 | Unauthorized signaling is denied |
| AC-11 | Two-way audio works |
| AC-12 | Two-way video works |
| AC-13 | Camera/microphone controls work |
| AC-14 | Screen sharing and restoration work |
| AC-15 | Forced TURN-relayed calling succeeds |
| AC-16 | Target reverse-proxy/WAF routing supports signaling |
| AC-17 | No public direct access to receiver devices is needed |
| AC-18 | Temporary signaling interruption preserves healthy media |
| AC-19 | ICE failure recovery succeeds |
| AC-20 | Termination releases media/resources |
| AC-21 | Permitted call metadata is safely audited |
| AC-22 | Production images build |
| AC-23 | Compose profiles validate |
| AC-24 | Automated tests pass |
| AC-25 | Production/security/network documentation is complete |
| AC-26 | Actual target-network and physical-device tests are recorded |
