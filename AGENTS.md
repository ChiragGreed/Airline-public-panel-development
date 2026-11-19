# Calling App agent instructions

## Mission and scope
Build a generic one-caller-to-one-receiver WebRTC Calling App. Use generic Calling App, Caller and Receiver naming consistently in product copy, source, configuration and documentation. The specification is in [docs/MASTER_PROMPT.md](docs/MASTER_PROMPT.md). Preserve working authentication, media, waiting queues and authorization while evolving the implementation. Follow the user's current requested phase; do not claim later phases are complete because directories exist.

The current requested work includes password authentication followed by mandatory OTP verification, light/dark themes, local database OTP with email disabled, optional Mailtrap SMTP through .env, and continued receiver/call development. Future work must continue from the actual repository state, preserve working code, and update docs/DELIVERY.md with evidence.
Administration includes persistent locations/desks and caller/receiver provisioning. Enforce live ADMIN sessions and origin validation, serialize persistence, deduplicate request IDs, never return password material, and revoke sessions/challenges on disable. Administrators cannot access media; local file administration is forbidden in production.

## Required engineering rules
- Inspect the workspace and relevant instructions before changes. This directory is the repository root; do not create a duplicate nested repository.
- Create real source, configuration and tests. Do not implement fake calls, simulated media, placeholder identity endpoints or tests that pass without exercising behavior.
- Use strict TypeScript, React 19, Vite, Tailwind CSS, Lucide, native browser WebRTC, Express, Socket.IO, Zod and Pino. Use Vitest, Testing Library, Supertest and Playwright where appropriate.
- Pin dependencies and production container images; commit the npm lockfile. Verify version compatibility before upgrades.
- Keep one authoritative signaling instance initially. In-memory admission must be synchronous and atomic before asynchronous work. Do not claim distributed or restart-safe state.
- Bind user, role and receiver identity to authenticated server sessions. Never trust a client-supplied identity, role, receiver assignment or participant membership.
- Exactly two authorized media participants per call. No conference rooms, SFU, MCU, external calling SaaS, recording or silent admin participation.
- User-authorized busy-receiver queues supersede busy-call rejection: admit bounded FIFO waiting requests without adding media participants; automatically ring the next caller after the active call ends. Only the assigned receiver sees waiting names/references and server-observed connection IPs. Never trust client IP claims or forwarded headers without an approved proxy trust boundary; do not log IP metadata.
- Validate every REST/signaling operation, call membership, permissions, state, request ID and negotiation generation. Acknowledge mutations and implement bounded idempotent retry handling.
- No media negotiation or TURN credentials before receiver acceptance. Assign deterministic polite/impolite roles server-side.
- Production authentication must fail closed. Isolated development authentication must never run in production. Do not invent production identity-provider endpoints.
- Login requires both a verified password and a short-lived, browser-bound, single-use email code. Never expose OTPs through API responses, browser storage or logs. Limit guesses and resends; rotate sessions after verification and revoke them on logout.
- Mailtrap Email Sandbox is authorized for development only. Store SMTP credentials in ignored local .env; never commit them. Production must use an approved identity provider and approved email delivery service.
- The user explicitly authorized skipping email in local mode: OTP_DELIVERY_MODE=database stores codes in ignored SQLite for direct local inspection and verification. Production must reject this mode. Do not expose codes through public APIs or server logs. SMTP remains available as an opt-in mode.
- The user subsequently authorized temporary on-screen OTP display locally. LOCAL_SHOW_OTP=true allows the generated code in password-verified login/resend responses only when NODE_ENV=development and database delivery is selected. Keep it out of logs and persistent browser storage; disable the flag to restore CLI-only inspection. No fixed universal OTP.
- Never commit passwords, permanent TURN secrets, private certificates or real production endpoints. Never put secrets in Vite variables.
- Never log tokens, credentials, complete SDP, raw sensitive ICE addresses or media. Audit permitted metadata with correlation IDs and retention controls.
- Production ICE defaults to relay. Keep healthy media alive through temporary signaling interruptions. Clean up all tracks, listeners, timers, peer connections and call state on termination.
- Run appropriate lint, type checks, tests and build after each phase. Fix failures before advancing; report blocked checks accurately.
- Ordinary reversible engineering work does not require repeated confirmation. Ask only for unavailable decisions or genuinely required permissions.

## Repository ownership boundaries
- client/src/hooks: media, device and screen-share lifecycle, independent of visual components.
- client/src/components: caller lobby, receiver dashboard, incoming alert, video layout and controls.
- client/src/services: authenticated API and typed signaling transport.
- client/src/store: explicit UI call state transitions.
- server/src/integration: approved identity adapter and isolated development provider.
- server/src/middleware: authentication, authorization, rate limiting and safe errors.
- server/src/services: receiver registry, atomic call admission, lifecycle, TURN issuance and audits.
- server/src/socket: authenticated typed event routing; shared/src is the canonical contract.
- infrastructure: Nginx, Coturn, secrets/certificate handling and operational scripts.
- server/tests, client/tests, shared/tests, e2e: meaningful automated verification.
- docs: architecture, deployment, firewall, security, identity integration and verification evidence.

## Ordered task checklist
Only mark an item complete after implementation and its appropriate verification.

### Phase 1: repository and architecture
- Inspect existing files and preserve working code.
- Establish npm workspaces, strict TypeScript, React/Vite shell, Express bootstrap and lint/test/build commands.
- Define shared Zod payloads, roles, identities, receiver/call states and typed Socket.IO events.
- Document public, internal and media paths, module boundaries and missing enterprise inputs.
- Verify foundation schemas, minimal health responses and production fail-closed behavior.

### Phase 2: backend
- Implement approved authentication adapter and secure isolated development authentication with expiring sessions.
- Authorize caller receiver visibility and receiver receiver binding; secure reconnect credentials and expiry.
- Implement registration, heartbeat, presence expiry, authorized subscriptions and offline handling.
- Implement all specified call-state transitions, atomic receiver reservation, concurrent-call rejection, ringing timeout, cancellation, rejection, termination and bounded retention.
- Implement all typed events from the master brief with Zod validation, acknowledgements, retry deduplication, per-operation authorization and stale-message rejection.
- Implement accepted-call-only HMAC Coturn credentials, structured audit events, safe API/socket rate limiting, restricted origins and health/readiness.
- Verify unauthorized roles, forged identities, expired tokens, cross-call signaling, concurrency, timers, reconnects, rate limits and audits.

### Phase 3: native WebRTC engine
- Implement useWebRTC.ts, useMediaDevices.ts and useScreenShare.ts using native browser APIs.
- Gate media negotiation on acceptance and retrieve call-specific authorized ICE configuration.
- Implement perfect negotiation, collision handling, candidate queueing, generations, renegotiation, bounded ICE restarts and recovery.
- Implement camera/microphone constraints and fallbacks, device replacement and display-track restoration.
- Separate signaling reconnects from media recovery; refresh credentials when appropriate.
- Monitor connection states and optional getStats diagnostics without retaining sensitive addresses.
- Verify hangup/permission-failure cleanup and React Strict Mode lifecycle behavior.

### Phase 4: React workflows
- Implement authenticated caller lobby, authorized receiver selector, preview/devices, initiation, ringing and cancellation.
- Implement authenticated receiver dashboard, assigned identity, incoming caller/reference display and accept/reject.
- Implement remote/local video, responsive layout, mute/camera/screen-share controls and end-call action.
- Implement clear connection/reconnect/failure indicators, errors, accessibility and device selectors.
- Verify frontend behavior with React Testing Library and real browser workflows where required.

### Phase 5: Docker and infrastructure
- Create multi-stage frontend/backend Dockerfiles, non-root execution, dockerignore files and pinned images.
- Create docker-compose.yml, docker-compose.dev.yml, docker-compose.app.yml and docker-compose.turn.yml.
- Support separate physical application/TURN hosts and explicit zone boundaries; the existing WAF remains externally managed.
- Implement public/internal HTTPS ingress reaching the same authority, WebSocket upgrade forwarding and configurable hostnames.
- Implement Coturn UDP/TCP/TLS, short-lived REST authentication, relay ranges, external-IP/NAT mapping and restricted peer destinations.
- Mount secrets/certificates read-only; keep backend port 5000 private; configure health, restart, readiness dependencies and shutdown.
- Document split DNS, TLS, WAF requirements, approved source networks, management paths and firewall matrix.
- Validate Compose, image builds, startup, health, routing and upgrades when the Docker environment is available.

### Phase 6: security and testing
- Complete backend coverage for every scenario listed in the master brief.
- Complete frontend coverage for incoming calls, permissions, device controls, status and resource cleanup.
- Implement independent-context Playwright tests using genuine browser test media; verify accepted calling, rejection, concurrent admission, third-party denial, hangup and reconnect.
- Verify TURN authentication/allocation and forced-relay calls when an actual configured relay is available.
- Review all authorization paths, rate limits, secrets, origin checks, audit retention and dependency risks.
- Mark physical WAF, internal-network firewall, public mobile network and internal-network-device tests BLOCKED or NOT TESTED until executed.

### Phase 7: production readiness and delivery
- Review concurrency, leaks, reconnect behavior, stale state, relay reachability, boundaries and fail-closed production settings.
- Finish ARCHITECTURE.md, DEPLOYMENT.md, DOCKER_DEPLOYMENT.md, NETWORK_REQUIREMENTS.md, FIREWALL_MATRIX.md, WAF_INTEGRATION.md, SECURITY.md, IDENTITY_INTEGRATION.md, TEST_PLAN.md and TROUBLESHOOTING.md.
- Publish exact changed-file inventory, executed commands/results, supported workflows, known limitations, deployment prerequisites and remaining integration inputs.
- Report every AC-01 through AC-26 from the master brief as PASS, FAIL, BLOCKED or NOT TESTED. PASS requires executed evidence, not source existence.

## Verification commands
Use Node.js 24 LTS. Standard local commands:

```sh
npm install
npm run lint
npm run typecheck
npm test
npm run build
npm run check
```

Windows PowerShell may block npm.ps1; use npm.cmd. If the machine's npm symlink cannot resolve its Administrator-profile target, report the toolchain issue and use Node's standard symlink-preservation flags only where access is permitted. Do not alter machine security settings or dependency resolution with --force or --legacy-peer-deps.

After infrastructure implementation, validate each documented Compose profile and execute genuine browser and relay tests. Never assert physical internal-network validation without results.

## Enterprise inputs still required
Approved identity API/SSO contract and role claims; receiver assignments and caller permissions; public/internal DNS and certificates; WAF topology and WebSocket rules; TURN interfaces, NAT/public mapping and destination allowlists; firewall approvals; session/audit retention and operational ownership.

Proceed with independent authorized work when inputs are missing. Document assumptions, keep dependent production paths closed, and identify exactly which verification requires the missing input.

Admin password login must use `/api/auth/admin/login` and accept only server-verified ADMIN identities. Regular `/api/auth/login` accepts CALLER/RECEIVER only. Keep `/admin` visibly separate and never promote an existing participant session when switching pages.

Deployment uses separate frontend TLS ingress, backend with one authoritative signaling instance, and dedicated TURN host. Never split signaling into an independent process without coordinated session/call state. Keep production authentication fail-closed; only exact configured proxy IPs may forward a single validated client address. Keep certificate keys/CA keys, Docker environments and data out of Git/build contexts.

Current branch work: stable/desk-routing preserves the previous implementation; dev implements server-selected location routing. Calls are initiated by locationId, queued tickets remain unassigned, and one synchronous authority dispatches the oldest compatible caller to an available permitted desk. Do not grant desk permissions from client-supplied locations or queue visibility. Queues are bounded per location and survive individual receiver disconnects. Keep media acceptance/membership checks and working call recovery intact.
