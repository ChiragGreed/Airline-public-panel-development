# Receiver presence and call signaling

One authenticated caller and one assigned receiver communicate through a single Socket.IO service. The Node.js service forwards signaling only; native browser audio/video and accepted-call ICE credential issuance are implemented. See [media workflow and limits](WEBRTC.md).

## Local workflow
Create separate CALLER and RECEIVER accounts with npm run auth:user. Assign the same receiver ID to the caller's permitted list and to the receiver's permitted list/assigned receiver. Login in separate browser profiles or independent contexts because sessions use same-origin cookies. Use database OTP inspection for each account. Callers have one active signaling socket. Receivers may have up to five authenticated tabs, with one media-owning socket and observer tabs.

The receiver automatically registers its server-owned receiver ID and sends heartbeats every 20 seconds. Callers fetch /api/receivers/available and receive status notifications only for assigned receivers. An offline or busy receiver cannot be called. The caller may include an optional call reference. The receiver receives the caller identity/reference and accepts or rejects. Either participant can end an accepted call; callers cancel unanswered calls.

Acceptance starts authorized native media setup. The UI distinguishes ringing, media connecting, actual peer connection status and signaling reconnects.

## Enforced behavior
- Exact-origin checks and live session cookies at handshake and before every event.
- Bound receiver registration/heartbeat; one registered socket per identity/receiver.
- Synchronous receiver reservation and per-participant admission; busy receivers accept a bounded FIFO waiting queue. Duplicate active/waiting requests receive ALREADY_IN_CALL. See [waiting queues](WAITING_QUEUE.md).
- Acknowledgements for every installed mutation. Identical successful request retries are cached for 60 seconds within a connection; changed input with the same request ID is rejected. Stores are bounded.
- SDP/ICE forwards only after acceptance, only between actual participants, with the current server generation and both participants present. Simultaneous offers are forwarded for the future client's perfect-negotiation implementation.
- Only the receiver accepts/rejects, only the caller cancels ringing, and only participants end accepted calls. Admin identities cannot join.
- Ring timeout defaults to 60 seconds. Disconnect during ringing cancels immediately. Accepted calls retain a 30-second signaling reconnect grace, then fail and release the reservation.
- Reconnect requires a live participant session plus an identity-bound secret, which rotates on success. Generation restart invalidates stale signaling.
- Ended metadata is retained in memory for five minutes. Call logs include IDs, event and state, without SDP, ICE candidates or call references.
- CONNECTED is set only after independent reports from both participants. It is a reported operational state, not independently verified media evidence.

Receiver heartbeat timeout is 60 seconds. RING_TIMEOUT_SECONDS and RECONNECT_GRACE_SECONDS are configurable. Backend readiness requires configured authentication and attached operational managers; it does not verify relay or media connectivity.

## Verification and limits
Manager tests exercise roles, receiver binding, visibility, atomic admission, state transitions, timeout, cancellation/rejection, signaling permissions, generations and reconnect secrets. Real Socket.IO tests use independent clients over a local HTTP/WebSocket listener to verify notification delivery, duplicate handling, busy rejection, pre-acceptance denial, cross-call denial, origin/cookie denial and logout revalidation.

Independent Chromium contexts exercise native local audio/video using browser test media. TURN allocation, WAF upgrades and target-network tests remain unverified. Receiver refresh restores pending/accepted calls through authenticated call:sync within the original ring deadline and reconnect grace. Observer tabs see ringing/state but cannot send media signaling or receive media credentials; acceptance atomically selects one owner. In-memory calls and idempotency caches do not survive a server restart and do not coordinate multiple instances.

