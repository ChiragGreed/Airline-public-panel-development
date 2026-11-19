# Architecture and module boundaries
Local development: Caller and Receiver browsers -> Vite proxy -> one authoritative Node.js signaling service. Native browser media uses direct host ICE where reachable; Node.js never carries audio/video.
Planned production: browsers -> approved HTTPS/WSS ingress -> the same signaling authority, with self-hosted Coturn for encrypted DTLS-SRTP relay where required. Reverse-proxy/WAF and network-zone boundaries depend on the chosen deployment.

- client/src: presentation, media hooks, API and signaling adapters.
- server/src/config: validated environment configuration.
- server/src/integration: approved identity adapter boundary.
- server/src/services: receiver presence, atomic admission, call lifecycle, accepted-call TURN credentials (short-lived HMAC preferred; fixed provider credentials supported) and audits.
- server/src/services/adminDirectory.ts: development-only serialized location/desk storage and account provisioning, with immediate identity-provider updates; admin routes enforce verified administrator access.
- server/src/socket: authenticated Socket.IO routing.
- shared/src: Zod payload schemas and typed events consumed by both ends.
- infrastructure: implemented Nginx, Coturn, certificates and operational scripts.
- e2e: independent Chromium contexts exercising real browser media APIs/test media and local signaling.

The server must bind sender and receiver identity to verified sessions; payloads may not override it.
All state changes require an acknowledgement with a request ID; retry deduplication is a backend responsibility.
Accepted notifications assign deterministic polite/impolite roles. Negotiation generations reject stale signaling.
Media negotiation and TURN issuance must be gated on receiver acceptance.
Schema validation alone is not authorization. Socket and ICE routes validate current sessions, call membership, permissions and state. Local development uses native host ICE; approved Coturn deployment is still required for separate networks.

Single-instance in-memory state cannot survive process restart and cannot coordinate multiple replicas.
Production authentication details, receiver assignments, DNS, certificates, WAF upgrade policy,
TURN addresses, NAT mappings, destination restrictions and retention requirements remain external inputs.

Docker deployment separates TLS/static frontend, private backend including authoritative signaling, and dedicated TURN. Backend state remains single-instance; signaling cannot be independently replicated. Exact proxy IP trust is opt-in and forwarded addresses must be a single validated IP. See DOCKER_DEPLOYMENT.md for topology and ports.

Dev location routing uses the persisted admin directory as the authoritative location-to-desk map. One CallManager synchronously owns desk/user reservations and unassigned per-location queues. Least-recently-routed selection balances available eligible desks; oldest-compatible dispatch preserves permissions. Location/queue views are scoped and deduplicated. See LOCATION_ROUTING.md.
