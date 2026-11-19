# Latest update: Allow call acceptance with one available media device · 6 November 2026

Receiver media capture now tries camera and microphone together, then microphone-only, then camera-only when a device is missing, busy, or unavailable. This prevents a missing microphone from blocking a camera-only receiver call, and a missing camera from blocking an audio-only call. Browser permission denials remain explicit; if neither device can be opened, media setup still fails and the receiver must connect/enable a device before accepting.

- Media capture fallback regression tests: PASS (4).
- Workspace typecheck, targeted lint, and Calling App production build: PASS.
- Actual receiver hardware/browser behavior: NOT TESTED.

# Latest update: Add standalone receiver sign-in page · 6 November 2026

Added a dedicated `/1to1callingapp/receiver` route that displays only the receiver sign-in form, without the Airline caller option. It rejects restoration of a non-receiver Calling App session into the receiver-only page. Receiver authentication continues to use the configured Admin staff validation and required OTP; no credentials are embedded in the frontend.

- Receiver-only route, form, existing-session role handling, and URL-IP handoff regression tests: see current verification.
- Calling App typecheck and production build: PASS.
- Live Admin authentication, OTP delivery, and receiver registration: NOT TESTED.

# Latest update: Validate legacy receiver URL address before location use · 5 November 2026

The Calling App recognizes `/videoCall/Inline/{vrdataId}/{clientIPv4}` and keeps the supplied URL intact after parsing it. Receiver socket registration now sends that call ID and address to the backend. Admin's protected receiver-call endpoint validates the active role-6 session and checks the exact URL address against `allsys.systip` and the call's permitted location before assigning receiver presence. When a URL address is supplied, a failed lookup is reported and does not fall back to the proxy-observed address. The existing session-bound handoff validation remains supported; without a URL address the existing trusted server-observed address path is retained.

The URL IP remains a browser-supplied claim; Admin's call/location check limits it to the active call's allowed location but does not prove that the browser is physically at that workstation. Do not use this as device authentication. The IP path can appear in WAF/web-server access logs, so deployment owners must redact the path or enforce short retention. The application does not log the candidate address.

- Added validation for legacy route parsing, one-use handoff issuance/consumption, registration-time URL call/address submission, and Admin revalidation before location assignment.
- Excluded the Admin receiver-call validation request from request-payload/IP audit storage; application logs do not include the candidate address.
- Focused handoff/auth/URL tests, Calling App typecheck/build, Inline React production build, and PHP syntax checks: PASS.
- Admin `route:list` validation: BLOCKED by an existing `AuthController` class loading error during Laravel boot.
- Live Admin endpoint, WAF routing, URL log redaction, and deployed end-to-end receiver call: NOT TESTED.

# Latest update: Target the dev Admin receiver login endpoint · 3 November 2026

The dev Inline panel's Admin login endpoint is `POST https://dev-admin.gmrdial.com/api/login`. Calling App receiver login intentionally continues through its own `/api/auth/staff/login` route; the backend proxies to the Admin API and checks role 6. Configuring `LARAVEL_STAFF_API_BASE_URL=https://dev-admin.gmrdial.com/` makes the upstream request target the exact endpoint shown in DevTools. The Admin URL is not called directly by the browser, so the Admin token remains server-side. Workstation location is checked after OTP authentication when the receiver socket registers.

- Regression test confirms receiver password verification targets `https://dev-admin.gmrdial.com/api/login`.
- Live dev Admin authentication and workstation lookup: NOT TESTED.

Set `LARAVEL_STAFF_API_BASE_URL=https://dev-admin.gmrdial.com/` in the environment of the running Calling App backend and restart it. Keep the existing matching security, Admin workstation lookup, and OTP requirements configured; do not set the variable to the full `/api/login` path.

# Latest update: Correct receiver IP-to-location mapping source · 4 November 2026

The receiver's system location must be determined by matching the server-observed workstation IP to Admin `allsys.systip`, then resolving that row's `locatn` reference to `lcntab` for the canonical location ID and name. The signed Admin coordination API is the trusted server-to-server transport for this lookup, not a different location source. The Calling App uses the returned location only after successful staff validation and OTP, during receiver socket registration.

The checked-in schema shows `allsys.systip` and `allsys.locatn`, plus the canonical `lcntab` location fields. The Laravel coordination controller is not in this workspace; the server must be configured with signed coordination and its `receiver/location` action must perform this `allsys`-to-`lcntab` lookup. The latest receiver screenshot explicitly reports that Admin workstation lookup is not configured, so it has not yet reached the IP mapping query. The receiver registration UI avoids sending heartbeats before registration succeeds, preserving the actual location-lookup error instead of replacing it with “Register the assigned receiver first.”

- Corrected `receiver/location` contract documentation to require `allsys.systip` → `allsys.locatn` → `lcntab`.
- Workspace typecheck, targeted lint, and focused signaling tests: see verification after this update.
- Focused signaling/auth location tests: PASS (6); workspace typecheck and targeted ESLint: PASS.
- Live Admin IP lookup and receiver availability: NOT TESTED; the screenshot indicates coordination is currently not configured in the running Calling App backend.

# Latest update: Authenticate receiver before workstation location check · 3 November 2026

Opening a legacy Inline notification link with an existing valid Inline session now starts the Calling App receiver verification flow without first requiring an `allsys` location match. Password/Admin-session validation and the required OTP establish the Calling App receiver session first. On authenticated socket registration, the backend validates the live Admin staff session, resolves the server-observed workstation IP through signed Admin coordination, then registers the receiver at that location. A missing/unavailable location is reported in the signed-in receiver workspace and blocks call visibility/acceptance; it does not bypass location authorization or grant access from the notification's call ID. The OTP requirement remains in force.

- Regression coverage: receiver password login and Inline-session exchange can begin/complete authentication without location lookup; signaling then maps the authenticated Admin user and server-observed address before receiver presence is registered, and rejects registration when no mapping exists.
- Focused receiver auth tests: PASS (5); Laravel staff API and signaling tests: PASS (17).
- Inline notification handoff UI test: PASS (1); client production build and workspace typecheck: PASS.
- Full auth test file: 30 passed; 3 existing admin-login route tests fail because `/api/auth/admin/login` returns 404.
- Backend typecheck, targeted ESLint, and backend build: PASS.
- Live Admin `lcntab` lookup, notification delivery, and real call/media: NOT TESTED.

# Latest update: Resolve Inline receiver by workstation IP before call routing · 3 November 2026

The Inline notification login previously asked Admin to compare a `vrdata` call location with the workstation location before allowing receiver sign-in. That blocked login when the legacy call row had an outdated or different `usrlcn`, even though the receiver was logging in on a workstation mapped in `allsys`. Notification-link sign-in now treats the numeric call ID as a navigation reference only and resolves the authenticated receiver's location from the server-observed workstation IP through Admin's signed `receiver/location` coordination API. Once signed in, the Calling App independently enforces receiver membership and matching location before showing or accepting any call; no client-supplied or call-derived location is trusted.

- Regression coverage: notification-link sign-in uses the authenticated staff identity and trusted workstation IP, ignores the call ID for location lookup, and refuses login if signed workstation lookup is not configured.
- Laravel staff API tests: PASS.
- Backend typecheck, changed-file lint, and build: PASS.
- Broader auth tests: 30 passed; 3 pre-existing admin-login route tests fail because `/api/auth/admin/login` returns 404.
- The Laravel Admin source is not present in this Calling App checkout. Live `allsys` lookup, production proxy address, and native call delivery are NOT TESTED.

Deploy the changed Calling App backend and configure signed Admin coordination on it using the Admin API base URL, a unique node ID, and the same cluster secret configured in Admin. Ensure Admin's coordination migration/API is deployed, the Calling App ingress has the exact proxy IP in `TRUSTED_PROXY_IPS`, and the workstation's observed IP maps to the intended location in `allsys`. Do not deploy or rely on the per-call `receiver-call/{callId}` lookup for receiver sign-in.

# Latest update: Route Airline calls to Admin-mapped receiver sessions · 3 November 2026

The Airline call failed with “No receiver is currently registered at the verified physical-check location” because the Calling App was looking up Airline call targets in its separate local desk directory. Inline receiver availability is actually bound to the receiver's Admin-verified workstation location from `allsys`; a location such as `48` need not exist in that local desk directory. Verified Airline call admission and availability now use only live receiver sessions whose server-validated location matches the physical-check location. The same location binding is used for queued-call visibility and dispatch, so busy calls remain queued and go to the next registered receiver at that location. Normal configured desk routing remains unchanged.

- Regression coverage: verifies availability, ringing, waiting-queue visibility, and automatic dispatch at Admin location `48` when the local desk directory has no location `48`.
- Focused location-routing tests: PASS (12 tests); backend typecheck, changed-file lint, and backend build: PASS.
- Live Admin `allsys` mapping, production receiver presence, and real call/media: NOT TESTED.

Deploy the changed Calling App backend. Confirm Airline and Inline sessions use the same authoritative signaling instance, or that coordination is configured to synchronize authenticated receiver presence and its Admin-resolved location. No Admin `allsys` change is implied by this code change.

# Latest update: Reuse Inline session for legacy notification links · 3 November 2026

The Inline notification opens the Calling App at `/videoCall/Inline/{vrdataId}` in a separate tab. That route now extracts the numeric `vrdata` ID and, when there is no active Calling App receiver session, reuses the already signed-in Inline JWT from same-origin `localStorage` through the authenticated `/api/user` validation flow. The existing token is sent only in the Authorization header; it is not added to the URL or copied into Calling App storage. The existing email OTP remains mandatory.

The reported `This call is not assigned to the receiver workstation location` error exposed a location-source mismatch: new `vrdata.usrlcn` rows were written from the bag's detected `vrlocation`, while Airline routing uses Admin's physical-check mapping. Call creation now derives the `vrdata`/notification location with `Location::isForPhychkId($bag->locatn)`. On a legacy notification link, Admin authenticates the receiver token, looks up the active `vrdata` row by ID, recomputes the canonical physical-check location from its bag, and compares that with the workstation IP's `allsys` mapping. If they match, it repairs the old call's `usrlcn` and pending notification destination before returning the location. The URL ID alone cannot authenticate a receiver or grant call access. This URL-specific lookup does not require the shared coordination secret; shared presence between separate Calling App server instances still does.

- Calling App lint and typecheck: PASS.
- Focused regression tests: PASS (7 tests across auth, Laravel API adapter, receiver UI, and route parsing).
- Admin PHP syntax checks: PASS for `VirtualReunionController.php`, `VirtualReunionPublicController.php`, and `routes/api.php`.
- Live deployed `vrdata`/`allsys` lookup, existing Inline token reuse, OTP, receiver availability, and media: NOT TESTED.

Deploy the changed Calling App frontend/backend and Admin `VirtualReunionController.php` plus `routes/api.php`. The Inline panel already stores its active JWT on the same origin; no token is added to the notification URL. The receiver must still complete the configured OTP step unless an existing verified Calling App session is already active.

# Latest update: Bind Inline receiver to Admin workstation location · 2 November 2026

The Airline caller is routed to its verified physical-check location (`physicalCheckLocationId=48`). The receiver must join from its assigned Inline workstation, whose trusted client IP is mapped to a location by Admin's `allsys` table. A receiver bag scan reports where the bag was detected (the reported `56`); it is not the receiver's location and must not change receiver presence. Removed the Calling App receiver bag-scan endpoint/UI and the Inline Blade scan-forwarding bridge. Both staff password login and Inline-session exchange now require a successful Admin workstation lookup; if no mapping exists, login fails before OTP and any upstream token is discarded. Socket registration joins only the stored Admin-resolved location and returns that assignment to the receiver UI.

- Regression coverage asserts location `48` is retained from the Admin `allsys` lookup, receiver registration reports that system location, and unmapped staff login is rejected without creating an OTP challenge or retaining the upstream token.
- `npm.cmd run lint`, `npm.cmd run typecheck`, and `npm.cmd run build`: PASS.
- Focused backend run: 51 passed; 3 existing Admin-login tests fail because `/api/auth/admin/login` returns 404. Focused `AuthPanel.test.tsx`: 2 passed, 6 existing tests fail because they search for stale receiver email-login controls. These failures are not in the location-binding changes.
- PHP syntax check for the changed Inline Blade view: PASS.
- Production trusted client IP, matching Admin `allsys.systip` → `allsys.locatn` → `lcntab` mapping, receiver online status, and a live call/media: NOT TESTED.

Deploy the changed Calling App frontend/backend and the Inline Admin Blade view that previously forwarded bag scans. On production, confirm the receiver workstation's trusted IP maps in Admin `allsys` to the same configured Calling App location as the Airline bag's physical-check mapping (48 in the supplied example). The receiver should no longer scan a bag to become available. No Admin baggage transformer or bag-scan API change is required for receiver availability.

# Latest update: Use Admin Airline scanBagtag for scans · 2 November 2026

The Airline caller now uses the Calling App's `/api/airline/scanBagtag` endpoint, which forwards to the existing Airline-authenticated Admin endpoint `https://ilhbs-app.dialit.co.in/admin/airline/scanBagtag`. Configure `AIRLINE_API_BASE_URL=https://ilhbs-app.dialit.co.in/admin/` on the Calling App backend; it appends `airline/scanBagtag`. The result continues to use the verified physical-check location for call routing.

- Airline scan route and API regression tests: PASS (5 tests across 2 suites), including the Calling App route name, Admin endpoint path, and physical-check location precedence.
- Calling App lint, typecheck, and production build: PASS.
- Live Admin authorization, baggage lookup, and Airline-to-Inline call: NOT TESTED.

Changed: Calling App Airline scan client, route, upstream service and test; and this delivery record. No Admin code change is needed for this endpoint.

# Latest update: Route Airline calls by physical-check location · 2 November 2026

Aligned Airline and Inline receiver routing to Admin's physical-check mapping. The Admin Airline baggage response now exposes the same physical-check location ID/name derived from the bag's detected location; the Calling App prefers `physicalCheckLocationId` over any different `vrLocationId` and uses that verified value for both the displayed location and server-side call routing. The Inline receiver scan uses the same Admin `Location::isForPhychkId` mapping. Before admitting an Airline call, the backend refreshes authorized receiver presence from the Admin coordination API so a receiver who just joined on another Calling App node is visible.

- Regression test confirms a bag with `vrLocationId=56` and `physicalCheckLocationId=48` is routed to location `48`.
- Focused tests: PASS (4 files, 28 tests); `npm.cmd run lint`, `npm.cmd run typecheck`, and `npm.cmd run build`: PASS.
- PHP syntax checks for the updated Admin baggage transformer and receiver-scan API: PASS.
- Production receiver presence at location 48 and live call/media: NOT TESTED.

# Latest update: Airline call handoff and Inline URL compatibility · 30 October 2026

The Airline submit now first persists the legacy Admin `vrdata` row and Inline `pshntf` notification using the bag's Admin-verified `vrloc`. After that succeeds, the Calling App starts a separate native Socket.IO call using the original scanned bag tag; the server resolves its location again and limits routing to desks configured at that location. The native call ID is distinct from the legacy Admin notification ID. The caller's view switches to the call/queue screen when signaling acknowledges the call, and a signaling failure can be retried without resubmitting the Admin form.

The legacy notification URL is now built from Admin's `CALLING_APP_URL` setting (the Calling App origin and any mounted base path), then `/videoCall/Inline/{legacyId}`. The SPA maps that legacy Inline URL to its receiver-only `/inline` route, and the receiver workspace remains visible after sign-in. Configure `CALLING_APP_URL` in the Admin application's ignored `.env` to the deployed Calling App base URL, without a trailing slash; it must match `CALLING_APP_BASE_PATH` and the Calling App host. Production requires HTTPS. The Calling App defaults to `/1to1callingapp/` when `CALLING_APP_BASE_PATH` is unset. The Admin checkout used for this change does not yet have `CALLING_APP_URL` configured, so set it before testing the handoff. Clear/rebuild Laravel's config cache after changing it. The URL's legacy ID is only a notification reference, not a WebRTC call ID.

- Focused client/server tests: PASS (5 files, 23 tests), covering old notification URL routing, legacy Admin response compatibility, verified location routing, queue promotion and forged client-location rejection.
- `npm.cmd run lint`, `npm.cmd run typecheck`, and `npm.cmd run build`: PASS.
- PHP syntax checks for the Admin handoff controller and `config/services.php`: PASS.
- Full `npm.cmd test`: 134 passed, 14 failed across 3 files (administrator/auth route expectations return HTTP 404; AuthPanel tests expect stale login labels/configuration copy). `npm.cmd run check` therefore remains blocked at its test step; lint, typecheck and build pass.
- Production FK metadata showed `vrdata.chckby` references `usrtab` and `vrdata.usrlcn` references `lcntab`; the handoff supplies the Admin system actor for `chckby` and the bag's verified mapped location for `usrlcn`.
- Database-backed handoff test, live API request, Inline notification receipt, deployed receiver availability, and real WebRTC call: NOT TESTED.

# Receiver location resolution during staff sign-in · 29 October 2026

The staff login response's `location` was not trusted for receiver assignment. Receiver sign-in resolves the authenticated active role-6 Admin user against the Calling App backend's observed client address through the signed Admin coordination API. The address uses the existing exact-IP `TRUSTED_PROXY_IPS` boundary; Admin must match it in `allsys.systip` and resolve that row's `locatn` reference to `lcntab`. Socket registration automatically joins a valid Admin-mapped location. An unmapped address remains unassigned rather than falling back to Admin's default location or trusting browser-supplied location data.

- Receiver location lookup and socket auto-join regression tests: PASS (14 tests across 3 focused suites); focused trusted-address staff-login test: PASS.
- `npm.cmd run typecheck`, targeted ESLint, and `npm.cmd run build`: PASS.
- PHP syntax checks for the updated Admin coordination controller and feature test: PASS.
- Admin feature test execution remains BLOCKED locally by the missing SQLite PDO driver.
- The broader targeted auth test file still has 3 failures in existing `/api/auth/admin/login` expectations (HTTP 404); the new trusted-address receiver-login test passes.
- Live Admin IP mapping, production proxy configuration, deployed receiver availability, and WebRTC call: NOT TESTED.

Changed: Calling App Laravel staff API, auth routes, Admin API coordination client, signaling registration, focused tests, Admin coordination controller/feature test, `COORDINATION_API.md`, and this delivery record.

# Latest update: Admin API-backed multi-node coordination · 29 October 2026

Replaced Calling App direct MySQL coordination with a signed server-to-server Laravel Admin API client. The Admin API uses the Admin application's existing database connection for expiring backend leases, receiver presence/location, call ownership, and encrypted cross-node signaling events. Calling App nodes no longer need database URLs or SQL credentials. Bag-to-VR-location mapping continues to come from the existing Admin `scanBagtag` API; the Calling App keeps only the transient receiver/socket state needed to route accepted WebRTC calls.

Added the Admin coordination controller, HMAC authentication middleware, dedicated SQL migration, API route, and log suppression for high-frequency internal polls. The existing Airline `/proceedForVR` endpoint creates a legacy VR record and notification; it is not the native Calling App WebRTC signaling transport. The Calling App uses the new coordination API for live cross-node presence and event routing.

- `npm.cmd test -- --run server/tests/app.test.ts server/tests/adminApiCoordinator.test.ts server/tests/signaling.test.ts server/tests/locationRouting.test.ts`: PASS (4 files, 26 tests).
- `npm.cmd run typecheck`: PASS.
- `npm.cmd run build`: PASS (shared, backend and frontend production builds).
- Targeted ESLint on changed Calling App TypeScript: PASS.
- PHP syntax checks for the new Admin API, middleware, migration, route, config and feature test: PASS.
- `php artisan test --filter=CallingAppCoordinationTest`: BLOCKED because local PHP has no SQLite PDO driver (`could not find driver`).
- Full `npm.cmd test`: 116 passed, 14 failed across AuthPanel, administrator and authentication tests; focused coordination, signaling and location-routing tests pass.
- Admin database migration, live signed API calls, receiver availability across deployed nodes, and live WebRTC call: NOT TESTED.

Deployment steps are in [COORDINATION_API.md](COORDINATION_API.md). Apply the Admin migration once, configure the same secret and namespace on both Calling App backends, and give each backend a unique node ID. Availability is not validated on the live servers yet.

# Latest update: Inline receiver scan bridge recovery · 28 October 2026

## Inline receiver join handshake and location mapping · 28 October 2026

Fixed a race where the embedded receiver could announce readiness before the ILHBS Blade bridge had installed its message listener. The Blade bridge now retries a same-origin readiness handshake for a bounded period, and the receiver acknowledges retries. Successful `scanBaggage` responses can supply the bag tag when the request body does not; the bridge handles both XHR and Fetch. The Laravel receiver scan resolves the join location with the same physical-check mapping as the caller baggage view.

- PHP lint for the Laravel controller and Blade view: PASS.
- Inline bridge JavaScript syntax and runtime check for readiness retry plus nested scan response forwarding: PASS.
- Calling App client lint, type-check, and production build: PASS.
- Live receiver scan endpoint, receiver join, and cross-session availability: NOT TESTED; the supplied response was from the regular ILHBS `scanBaggage` endpoint, not `/api/receiver/scan-bag`.

Changed: `admin/resources/views/admin/dashboard/incharge.blade.php`, `admin/app/Http/Controllers/Api/BagageController.php`, `client/src/components/OperationalWorkspace.tsx`, and `docs/DELIVERY.md`. The receiver scan route in `admin/routes/api.php` must also be present in the deployed Laravel application.

# Latest update: Airline caller sign-in design · 26 October 2026

### Laravel Airline upstream URL clarification · 27 October 2026

Confirmed Laravel Airline requests are made server-side relative to `AIRLINE_API_BASE_URL`; Laravel registers them under `/admin/airline/`, so configure the base with `/admin/`. The current workspace `.env` already has that path. The dated `21-10-2026` checkout `.env` has no `AIRLINE_API_BASE_URL`, and the C: Apache checkout could not be inspected from this workspace. The browser uses root Calling App API paths (`/api/auth/...`) while the frontend remains mounted under `/1to1callingapp/`. Updated `.env.example`, Vite root-path proxying, deployment and authentication documentation to state that split; the bearer token remains server-side.

### Root API URLs while hosting the UI under a subpath · 27 October 2026

Changed frontend REST, health, and Socket.IO URLs to the origin root, leaving static assets and the Inline route under `CALLING_APP_BASE_PATH`. Airline sign-in now appears in DevTools at `/api/auth/airline/login`; the server-side Laravel calls remain under the configured `/admin/airline/...` base. Updated Vite development proxy routes and documented Apache reverse-proxy mappings required to send Calling App API prefixes to Node before Laravel's general API fallback.

- `npm.cmd run build`: PASS (shared, server, client TypeScript and production builds).
- Apache VirtualHost changes and public browser/API/WebSocket behavior: NOT TESTED.

- Route registration and backend path construction source inspection: PASS.
- Live Laravel OTP/baggage requests and the C: Apache runtime configuration: NOT TESTED.

### OTP screen layout correction · 27 October 2026

Kept the four Airline Panel OTP digits in a single row and compacted the verification form so it fits inside the 340px sign-in card without overlapping the footer. `npm.cmd run build -w client`: PASS. The browser screenshot shows the Airline verification endpoint returning HTTP 401/403; that server-side authentication response remains unverified here.

## Airline caller sign-in design · 26 October 2026

Applied the supplied airport reference to the caller sign-in: airport background, visible top-left logo header, compact 340px right-aligned translucent login card with smaller text, shorter fields, reduced padding, and only the “Forgot Password?” label. The desktop login fits the viewport without page scrolling; shorter screens use tighter spacing. Kept Airline Panel authentication and OTP requests, receiver sign-in switch, and separate administrator entry.

- `npm.cmd run build -w client`: PASS (includes the TypeScript no-emit check).
- Browser visual review, lint, and tests: NOT RUN.

Changed: `client/src/App.tsx`, `client/src/components/AuthPanel.tsx`, `client/src/index.css`, `docs/DELIVERY.md`, and generated `client/dist`.

---

# Previous update: Laravel Airline API key configuration · 26 October 2026

## Laravel Airline API key configuration · 26 October 2026

Replaced the Laravel Airline API middleware's source-embedded AES key with `AIRLINE_API_ENCRYPTION_KEY` read through Laravel configuration (`services.airline_api.encryption_key`). Both request decryption and response encryption now fail closed with HTTP 503 unless the configured value is exactly 32 bytes. Updated Calling App templates and authentication documentation to require the same dedicated 32-byte UTF-8 key in both backend environments and explicitly exclude Laravel `APP_KEY` and its `base64:` encoding.

- Source inspection confirms both Laravel middleware use the config value and no longer contain the embedded key: PASS.
- PHP syntax checks, application tests, deployment, Laravel config-cache refresh, and live API interoperability: NOT TESTED.
- The workstation's Calling App `.env` still contains the Laravel `APP_KEY` format in `AIRLINE_API_ENCRYPTION_KEY`; it must be replaced with a dedicated 32-byte key before the Calling App backend can start with the Airline bridge enabled. No secret was copied into tracked files.

Changed: `admin/config/services.php`, `admin/app/Http/Middleware/DecryptRequestPayload.php`, `admin/app/Http/Middleware/EncryptResponsePayload.php`, `.env.example`, `.env.docker.example`, `docs/AUTHENTICATION.md`, and `docs/DELIVERY.md`.

---

# Previous update: Airline Panel caller bridge and bag-tag lookup · 22 October 2026

## Airline-style caller journey refinement · 22 October 2026

Reworked the caller portal into separate Airline Panel-style screens: Airline username/password and four-cell OTP sign-in, bag-tag lookup, scanned baggage details, then the VR request form and "Proceed for VR call". Applied the supplied Airline Panel colors and airport background, kept the receiver sign-in as a small switch, and removed the Admin sign-in link from the portal header. The dedicated `/admin` entry remains separate. Form submission and the existing location-routed Calling App call path remain connected.

- `npm.cmd run typecheck`: PASS.
- `npm.cmd run build`: PASS (production frontend bundle).
- `npx.cmd eslint client/src/App.tsx client/src/components/AuthPanel.tsx client/src/components/OperationalWorkspace.tsx`: PASS.
- Airline API, upstream OTP delivery, live bag-tag lookup, form persistence, in-browser visual review and real media calling: NOT TESTED in this refinement.

Changed for this refinement: `client/src/App.tsx`, `client/src/index.css`, `client/src/components/AuthPanel.tsx`, `client/src/components/OperationalWorkspace.tsx`, and `client/public/airline/airtransport.png`.

Connected Airline Panel caller sign-in to the Calling App using the configured Laravel base URL in ignored `.env`. Password and OTP requests are encrypted/decrypted server-side; the Airline bearer token stays in backend memory, while callers receive a separate Calling App session only after the Airline account ID matches an administrator-provisioned `airlineUserId`. Added Airline ID mapping to caller provisioning. Caller sign-in now uses Airline Panel username and its four-digit OTP; receiver sign-in and `/admin` remain separate. Added authenticated server-proxied bag-tag lookup and a caller workspace flow displaying the verified passenger/flight details, staff name, AEP number and consent before location-routed calling. The scanned tag becomes the call reference; calls continue through the existing authoritative queue and WebRTC signaling.

Added `POST /airline/proceedForCallingApp` in the Laravel Airline routes to validate and persist caller name, AEP, consent, bag-tag/authorization image, and boarding-pass image. This endpoint now creates the legacy VR record and Inline notification as described in the latest update above. The Airline API uses a legacy AES-CBC envelope and upstream OTP implementation; Calling App adds browser-bound expiring single-use challenges, five-guess limits, resend limits and request rate limits but cannot change upstream behavior. Airline bridge tokens and challenges are process-local and are lost on restart.

- `npm.cmd run typecheck`: PASS (client, server, shared, and E2E TypeScript).
- `npm.cmd run build`: PASS (shared, server, client production build).
- Airline staging API calls, OTP delivery, bag-tag lookup, form persistence, browser interactions and real media call: NOT TESTED.

Changed: `.env.example`, `client/src/components/AuthPanel.tsx`, `client/src/components/OperationalWorkspace.tsx`, `client/src/services/authApi.ts`, added `client/src/services/airlineApi.ts`, `server/src/app.ts`, `server/src/config/authBootstrap.ts`, `server/src/config/env.ts`, `server/src/routes/auth.ts`, `server/src/routes/admin.ts`, `server/src/routes/operations.ts`, added `server/src/services/airlineApi.ts`, `shared/src/auth.ts`, `shared/src/admin.ts`, `server/src/integration/developmentIdentityProvider.ts`, `server/src/services/adminDirectory.ts`, `server/src/services/authService.ts`, `client/src/components/AdminPanel.tsx`, `client/src/services/adminApi.ts`, `admin/routes/airline.php`, `admin/app/Http/Controllers/Airline/VirtualReunionPublicController.php`, and `docs/DELIVERY.md`. Local `.env` contains the configured Airline base URL and server-only key and remains ignored.

---

# Latest frontend update: airport operations design refresh · 21 October 2026

Applied the supplied `airline` folder’s airport operations visual direction to the existing Calling App: airport imagery, airport identity mark, responsive portal header, role-aware workspace presentation, clearer caller location availability cards and a compact receiver dashboard. Existing Calling App authentication/OTP, admin separation, location selection, first-available receiver ringing, FIFO queue, media controls and native WebRTC session remain the active flows. The supplied compiled airline flow contains baggage lookup/API and manual SDP code; these were not wired in because this repository has no approved baggage API and already has authenticated server-managed Calling App flows.

- `CALLING_APP_BASE_PATH=/1to1callingapp/ npm run build -w client`: PASS (TypeScript check and Vite production build, Node 24.22.0). Output uses `assets/index-D0TAoOKv.js` and `assets/index-D38v7nzh.css`.
- Browser interaction, call, and responsive visual checks: NOT TESTED in this update.

Changed files: `client/src/App.tsx`, `client/src/components/AuthPanel.tsx`, `client/src/components/OperationalWorkspace.tsx`, `client/src/index.css`, `client/index.html`, and added `client/public/airline/{airplane.jpg,airport-checking.png,dial-logo.png}`. The complete deployable frontend, including these assets, is in `client/dist/`.

---

# Latest delivery on dev: location routing and shared waiting ? 14 October 2026

Preserved the previous working version at6033c0f on published stable/desk-routing. Created/published dev and implemented the new workflow there; main remains unchanged. Separate local Docker image tags calling-app-frontend:dev and calling-app-backend:dev preserve the stable0.1.0 tags. The dev app is running at https://localhost with trusted local TLS and the existing isolated TLS TURN service.

Callers now choose a location, not a receiver desk. The server atomically selects an online, unreserved authorized desk, preferring least-recently-routed available desks. If all eligible desks are busy, the caller enters one shared location queue (maximum10 tickets, five-minute waiting limit). Waiting tickets have no receiver assignment/ringing deadline/media authorization. The oldest compatible ticket automatically rings whichever permitted desk becomes free, with a fresh RING_TIMEOUT_SECONDS deadline. New compatible callers cannot jump waiting tickets; restricted desk permissions do not silently expand.

Registered eligible receivers see shared location waiting metadata in their corner panel and can decline permitted tickets. This visibility never grants call membership/accept/media rights. Receiver disconnect preserves location waiting for another desk or returning receiver; caller disconnect/expiry removes its ticket. Desk moves affect future/queued routing while active participants stay bound. Lost reservation rolls back caller admission; lost promotion retains the ticket. Exact two-party media, accepted-only ICE, generations, authenticated signaling/reconnect and healthy-media preservation remain intact.

Added GET/api/locations/available and location:status; strict call:initiate now takes requestId/locationId/reference and rejects client-selected receiver IDs. Public location responses expose names/counts only. CallSession assignments are optional while queued; AcceptedCall guarantees assigned participants. Existing account/directory files require no schema migration. Existing callers retain allowed-desk permissions; grant all desired desks in the location via Admin. Rebuild frontend/backend together and refresh/sign in.

Executed verification:

- npm run check: PASS lint, strict app/tool/E2E types, 16 test files /108 tests, shared/server/client builds.
- npm run test:e2e: PASS six independent-browser workflows in48.5 seconds. The new test used two receiver contexts and three caller contexts, two simultaneous native media calls, shared waiting panels, zero peer connections while queued, promotion to desk2 on its termination while desk1 remained connected, and actual inbound audio bytes/video frames in both promoted participants.
- Manager/transport/schema tests: PASS atomic multi-desk reservations; FIFO/permission-compatible selection; queue limits/expiry/decline/cancellation; all-offline denial/rejoin; other-location metadata/media denial; desk movement; lost-reservation rollback; retry deduplication; forged identity/IP/receiver payload rejection; strict location serialization.
- Dev Docker image builds and app up --wait: PASS; both frontend/backend healthy and backend remains private. Docker HTTPS browser smoke with relay forced: PASS actual location-selected call over trusted HTTPS/WSS, Secure OTP cookies, admin separation, selected relay candidates, actual bidirectional media and hangup. This is local Coturn TLS4443 test evidence; public TURN443/NAT/WAF and physical networks remain NOT TESTED.

Intermediate failures were corrected: public location serialization initially included an extra admin address field, which strict client parsing rejected; output now explicitly projects only public fields and a regression test covers it. Admin browser option expectations were updated to the location UI; new selector/status locators were made unambiguous. The multi-receiver test initially assumed a fixed first desk despite least-recently-routed balancing; deterministic setup now logs the second receiver in after the first call is accepted. Final results above passed after fixes.

Changed inventory: shared/src/index.ts and shared/tests/contracts.test.ts; server/src/routes/{auth,operations}.ts, services/{adminDirectory,receiverManager,callManager}.ts, socket/signaling.ts; server/tests/signaling.test.ts and new locationRouting.test.ts; client/src/App.tsx and components/{OperationalWorkspace,WaitingCalls}.tsx; e2e/call-flow.spec.ts; docker-compose.app.yml, .env.docker.example; AGENTS.md, README.md, docs/{ADMINISTRATION,ARCHITECTURE,MASTER_PROMPT,WAITING_QUEUE,DELIVERY}.md and new docs/LOCATION_ROUTING.md. Ignored local .env.docker selects APP_IMAGE_TAG=dev; no credentials/private keys added to source.

Limits: caller privileges remain desk-scoped; queue order is FIFO among callers compatible with a freed desk. Ringing decline/timeout ends that request rather than trying every receiver. Calls/queues/sessions remain one-process and restart-volatile. Production authentication still fails closed. Prior production/physical-network acceptance blocks remain. AC-04/05/06/07/09/15/24 have local dev evidence for location routing, concurrency, media and authorized operations; full external acceptance is not claimed. See LOCATION_ROUTING.md for setup and manual testing.

---

# Latest backup: native and Docker databases ? 14 October 2026

Created and verified a fresh encrypted20-file backup including SQLite online snapshots of secrets/local-auth.sqlite and secrets/docker-data/local-auth.sqlite, with JSON account/location runtime files. Both decrypted SQLite snapshots passed PRAGMA integrity_check. Updated recovery examples to the latest archive local-private-2026-10-13T22-29-30-533Z.encrypted.json. Its matching key remains only in ignored secrets/backup-keys; plaintext databases remain excluded. This follows the user's encrypted-only backup choice.

---

# Latest documentation update: recovery after clone/pull ? 14 October 2026

Expanded backups/README.md with exact current archive/key names, fresh clone and fast-forward pull, secure key transfer examples for Windows/Linux, executable verify/restore commands, expected20-file result, failure handling, selective Docker activation, service shutdown, certificate trust/renewal, permission requirements, local TURN startup order and native/Docker data separation. Linked recovery from README.md. No decryption key or plaintext private content added to documentation.

---

# Latest update: user-authorized encrypted private backup ? 14 October 2026

User selected encrypted backup only for local credentials, certificate/CA private keys and runtime data. Created an AES-256-GCM archive containing20 local files with a random256-bit key stored only in ignored secrets/backup-keys. SQLite runtime databases use online snapshots instead of copying active WAL state. Verified authenticated decryption and every embedded SHA-256 hash. Restore round-trip passed for all20 files; both restored SQLite databases passed PRAGMA integrity_check, altered ciphertext was rejected, and the backup script passed ESLint. Plaintext originals and decryption keys remain excluded from Git; encrypted archive is excluded from Docker build context.

Added scripts/private-backup.mjs (create/verify/restore), backups/README.md and encrypted archive. Restore writes only a new ignored directory, validates paths/hashes and never overwrites application state. Gitignore permits only encrypted archives and the backup instructions. Backups are sequential across separate files/databases; coordinated recovery still needs a maintenance window. Keep the decryption key separately in an offline/approved secure store: Git alone cannot restore it.

---

# Latest delivery: Docker, trusted local HTTPS and proxy deployment ? 14 October 2026

Implemented separate non-root frontend Nginx and backend Node images, with REST/authentication/signaling sharing one atomic in-memory authority. Dedicated Coturn is supplied for a separate Linux host/IP, plus a reproducible Docker Desktop local relay. Node24.13.0, Nginx1.28.2 and Coturn4.18.0 images are pinned by version and registry digest. Read-only container roots, reduced capabilities, persistent isolated runtime data, read-only certificates/secrets, health/startup dependencies and graceful shutdown are configured. Only app HTTPS443 is published; backend5000 remains private.

Installed a local development CA in Windows CurrentUser Root, generated verified localhost/IP-SAN leaf certificate and mounted only the leaf/key into Docker. CA private key stays outside container mounts and all certificate/secret/runtime paths are ignored by Git and Docker build context. Local app: https://localhost; admin: https://localhost/admin. Docker uses a copied isolated data directory; accounts initially match ignored local_cred.txt. A separate local relay listens on loopback TLS4443 for conflict-free testing; deployed TURN template uses dedicated host TLS443 with UDP relay ports49160?49200 and exact relay-peer allowlisting.

Added SECURE_COOKIES, exact-IP TRUSTED_PROXY_IPS, ICE_TRANSPORT_POLICY and TURN_SHARED_SECRET_FILE settings. HTTP and signaling resolve a single valid forwarded address only when received from a configured immediate proxy. Nginx overwrites forwarding headers; extra WAF client-IP trust must be explicitly reviewed. Forced relay requires TURN and a secret; secure-cookie mode requires HTTPS origins. Production identity still fails closed and Docker development mode is for controlled testing only.

Executed evidence:

- npm run check: PASS lint, strict types, 15 files / 97 tests, shared/server/client builds.
- npm run test:e2e: PASS all five actual-browser workflows, 39.9 seconds, isolated15second ring deadline.
- docker compose app build: PASS frontend/backend images, including final digest-pinned rebuild; image npm audit reported zero vulnerabilities.
- Compose config --quiet: PASS integrated, app, dev, dedicated TURN and local TURN definitions.
- App startup --wait: PASS backend and frontend healthy; nginx -t PASS; trusted HTTPS readiness returned ready.
- npm run test:docker: PASS without certificate bypass: local trusted browser HTTPS, mandatory admin OTP, Secure/HttpOnly/Strict cookies, role separation, WSS upgrade/signaling, actual inbound audio bytes and decoded video in both participants, and hangup. Repeated with ICE relay forced; both selected local candidates confirmed relay through the actual local TLS Coturn4.18.0 container.
- Coturn version/startup: PASS4.18.0 with supplied locally substituted TLS/allowlist configuration; no public TURN/NAT topology tested. Git candidate scan confirmed local passwords, TURN secret/private keys/runtime files excluded.

Intermediate checks: sandbox subprocess/Docker/network restrictions required approved retries. Windows curl local-CA revocation lookup was unavailable; --ssl-revoke-best-effort retained CA/hostname verification and passed. Initial browser smoke assertions raced OTP verification; corrected with bounded cookie polling. Browser API checks now run through the browser trust store and suppress sensitive request-error output. These failures do not count as successful deployment checks.

New infrastructure: .dockerignore, .env.docker.example, client/Dockerfile, server/Dockerfile, docker-compose.yml, docker-compose.app.yml, docker-compose.dev.yml, docker-compose.turn.yml, docker-compose.local-turn.yml, infrastructure/nginx/{nginx.conf,site.conf.template,external-proxy.conf.example}, infrastructure/turn/turnserver.conf.example, infrastructure/scripts/{New-LocalCertificate.ps1,New-LocalTurnConfig.ps1}. New verification: server/src/middleware/proxyAddress.ts, server/tests/proxyAddress.test.ts, e2e/docker-https-smoke.mjs. Updated server environment/bootstrap/auth route options/app/socket/ICE configuration and ICE tests, package.json, .env.example, .gitignore, AGENTS.md, README.md, infrastructure/README.md, local credential note (ignored). New guides: docs/{DEPLOYMENT,DOCKER_DEPLOYMENT,NETWORK_REQUIREMENTS,FIREWALL_MATRIX,WAF_INTEGRATION}.md. DELIVERY.md is updated here; previous admin inventory follows.

Acceptance update: AC-15 PASS for local forced-relay allocation and genuine two-party media only; public NAT/relay remains NOT TESTED. AC-01 remains BLOCKED for approved public ingress, while trusted local Docker HTTPS is PASS. AC-24 now has97 unit/integration tests, five regression browser workflows and direct/TLS-relay Docker browser evidence. Production identity, target proxy/WAF, public DNS/certificates, corporate egress, physical devices/networks, relay credential-expiry/denial tests and operational retention still require execution/inputs. Restart resets sessions/calls/queues; no distributed scaling is claimed.

See DOCKER_DEPLOYMENT.md for complete installation, Windows local CA trust, Linux permissions, IP/DNS/NAT binding, client443 topology, TURN peer/relay ports, reverse-proxy settings, verification, backups and renewals.

---

# Latest update: separate administrator login ? 14 October 2026

Added a visible Admin login link to `/admin`, with a dedicated heading and administrator sign-in form. Caller/receiver cards appear only on the calling page. Restored sessions keep their server role: callers/receivers visiting `/admin` see an access denial; administrators visiting `/` receive a link to their portal and no calling controls.

Server password entry points enforce distinct account roles before issuing OTPs: `/api/auth/admin/login` accepts ADMIN only, and `/api/auth/login` accepts CALLER/RECEIVER only. Client role claims are still rejected; shared browser-bound OTP verification preserves the verified account role. Account creation remains restricted to CALLER/RECEIVER.

Verification: npm run check passed lint, strict types, 14 files / 95 tests, and production builds. The targeted genuine-browser admin management/calling workflow passed in 10.6 seconds. New HTTP tests deny both participant roles at admin login, deny admin at normal login, reject forged role input and verify mandatory admin OTP. Initial sandbox check stopped at subprocess spawn EPERM; the approved retry passed.

Changed: client/src/App.tsx, components/AuthPanel.tsx, services/authApi.ts; server/src/routes/auth.ts, services/authService.ts; server/tests/auth.test.ts; e2e/call-flow.spec.ts; README.md, AGENTS.md, docs/ADMINISTRATION.md and DELIVERY.md. Existing local admin credentials remain unchanged in ignored local_cred.txt. Production identity/provisioning remains closed as documented below.

---

﻿# Latest delivery: account, location and receiver-desk administration — 14 October 2026

Added /admin with a header link and authenticated ADMIN workspace. Administrators create caller/receiver accounts, choose allowed or assigned desks, manage location names/addresses, create/rename/move desks, delete unassigned desks/empty locations, and enable/disable caller/receiver accounts. Admin accounts are read-only in the UI and cannot be created through the web API. Existing desks initialize under Default location. Caller options show location and desk names after refresh/reconnect.

New accounts are persisted with real scrypt hashes and are immediately available to the runtime identity provider without restart. Serialized atomic file replacement, strict payload/origin/role validation, bounded rate/work/cache limits and request UUID deduplication protect admin mutations. Disable revokes sessions/OTP challenges and denies password verification already in flight; admin mode does not mount call/media workflows. Location/desk persistence uses ignored ADMIN_DIRECTORY_FILE; this is development-only single-process storage, not distributed or multi-file transactional persistence.

A local ADMIN account was provisioned and its password added only to ignored local_cred.txt. Actual local password/OTP verification and directory retrieval passed: one location, two desks and five accounts. /admin returned HTTP 200 and backend readiness is ready. Backend reloads reset existing sessions, so users sign in again. Production administration remains closed pending approved identity/provisioning integration.

Final verification: npm run check passed lint, strict app/tool/E2E types, 14 test files / 92 tests and all builds. npm run test:e2e passed five workflows in 39.9 seconds with normal browser autoplay and genuine native test media. The new admin workflow created a location/desk, created both account roles, signed them in without restart, completed their media call and verified disable invalidated the caller session. The four prior calling/ringing/timeout/queue workflows also passed. Isolated test timeout was 15 seconds; operator .env remains 60.

An intermediate admin browser test timed out because its exact implicit-label locator did not match the select; it now uses the accessible combobox name. A test configuration initially created an empty directory artifact outside the workspace; corrected paths isolate all tests, and the verified empty artifact was removed with approved permission. The final check confirms it was not recreated.

New files: shared/src/admin.ts; server/src/services/adminDirectory.ts; server/src/routes/admin.ts; client/src/services/adminApi.ts; client/src/components/AdminPanel.tsx; server/tests/admin.test.ts; docs/ADMINISTRATION.md.
Updated: shared/package.json; server/src/integration/developmentIdentityProvider.ts, services/authService.ts, routes/auth.ts, routes/operations.ts, app.ts, config/env.ts, config/authBootstrap.ts; client/src/components/AuthPanel.tsx, App.tsx, OperationalWorkspace.tsx; server/tests/localOtp.test.ts; e2e/call-flow.spec.ts; playwright.config.ts; .env.example; README.md, AGENTS.md, docs/MASTER_PROMPT.md, ARCHITECTURE.md, SECURITY.md and DELIVERY.md. Ignored local updates: .env, secrets/dev-users.json, secrets/admin-directory.json, local_cred.txt. No new dependencies or production service claims.

Limitations: no account reassignment/password-reset/deletion UI; assigned desks cannot be deleted even when accounts are disabled. Use the account CLI only while the backend is stopped to avoid uncoordinated external file writes. Production provider, durable storage/audit retention, Docker/Compose, real relay, target TLS/proxy and physical-device checks remain pending. Prior acceptance states below remain valid; AC-24 evidence now includes 92 tests and five browser workflows.

---
# Calling App delivery — 14 October 2026

## Current scope
Generic self-hosted one-to-one audio/video calling with Caller and Receiver roles. Generic naming applies throughout UI, source, packages, configuration, tests and documents, including the master specification and identity integration guide. The master brief defines requirements, not a claim of full production completion.

## Implemented workflows
- Password plus mandatory browser-bound, short-lived, single-use OTP; development SQLite with optional on-screen preview or Mailtrap SMTP. Production identity remains fail-closed.
- Light/dark themes, accessible login and password visibility control.
- Authenticated receiver registration, heartbeat, authorized receiver selection, synchronous admission, ringing, acceptance/decline, cancellation, hangup and bounded reconnect.
- Native WebRTC audio/video after acceptance, perfect negotiation, ICE buffering/generations, real controls, device replacement and screen-share/restore implementation. Healthy media survives temporary signaling loss.
- Caller ringback, automatic receiver ringing unlocked by login, bundled local spoken outcomes, reduced-motion calling/loading animations and receiver corner waiting panel.
- FIFO queue: maximum ten waiting callers per receiver endpoint, five-minute wait expiry, positions/leave/decline, automatic promotion with a new ringing deadline and no waiting media access.
- RING_TIMEOUT_SECONDS stores whole seconds (5–120, default 60). SESSION_TTL_SECONDS and SESSION_IDLE_SECONDS are 1800 seconds (30 minutes).
- Accepted-participant-only ten-minute HMAC TURN configuration; local TLS forced-relay allocation and two-party media are verified; public NAT/relay remains unverified.

## Generic protocol and accounts
Packages: calling-app, @calling-app/client, @calling-app/server and @calling-app/contracts.
Receiver API: /api/receivers/available. Events: receiver:register, receiver:heartbeat, receiver:status.
Identity fields: authorizedReceiverIds and assignedReceiverId. Call routing: receiverEndpointId, separate from participant user IDs. Optional reference: callReference.
Cookies: calling_app_challenge and calling_app_session. Mutation header: X-Calling-App-Request.
Development proxy/test variables: CALLING_APP_DEV_BACKEND and CALLING_APP_E2E. Theme storage: calling-app-theme.

Local email addresses are caller@calling-app.test, caller2@calling-app.test, receiver@calling-app.test and receiver2@calling-app.test. Passwords for the first three accounts were verified and preserved. Receiver 2 has its own receiver-2 assignment; both callers may select receiver-1 or receiver-2. Corrected local_cred.txt contains the current local credentials and instructions, is ignored by Git, and is not reproduced in documentation. Reloaded backend invalidates prior sessions; refresh all browser tabs and sign in again. The protocol/identity rename is coordinated across frontend/backend; older external clients must update rather than continue using obsolete names.

## Executed verification
| Check | Result | Evidence |
|---|---|---|
| Workspace relinking | PASS | npm install --ignore-scripts --offline --cache .npm-cache; dependencies remained pinned |
| Dependency audit | PASS | Installation reported zero advisories |
| Lint/types/tests/builds | PASS | npm run check; 13 files / 88 tests, strict app/tool/E2E types and shared/server/client builds |
| Native-browser workflows | PASS | npm run test:e2e; four independent-context workflows passed in 50.2 seconds |
| Media evidence | PASS | Received audio bytes and decoded video frames at both peers, controls, disconnect/reconnect and cleanup |
| Waiting queue | PASS | Two waiting callers, scoped corner metadata, speech playback, leave/renumbering, promotion and accepted native media |
| Configured timeout | PASS | Isolated browser timeout uses 15 seconds; separate prior test used seven seconds; operator .env remains 60 |
| Migrated local account | PASS | Actual HTTP password/OTP login for Caller 2 with receiver-1 permission, then logout |
| Receiver 2 | PASS | Actual HTTP password/OTP login, receiver-2 assignment assertion and logout |
| Existing credential note | PASS | Verified all three original password hashes before rewriting local_cred.txt |
| Runtime | PASS | Backend readiness ready |
| Naming review | PASS | Source/docs/config/tests/local credential note scan returned no superseded domain terms |

Browser tests use genuine Chromium-generated test media and normal autoplay rules. They do not prove physical speaker audibility or real camera hardware. Initial rename introduced a local variable collision; it was corrected before final checks. No simulated application media or invented production identity endpoint is used.

## Acceptance assessment
PASS is scoped to executed local evidence. Deployment-dependent requirements remain unverified.

| ID | Status | Evidence / prerequisite |
|---|---|---|
| AC-01 | BLOCKED | Approved public HTTPS ingress/DNS/certificates unavailable |
| AC-02 | BLOCKED | Local OTP login verified; approved production identity unavailable |
| AC-03 | BLOCKED | Local WebSocket tested; production secure ingress unavailable |
| AC-04 | PASS | Authorized receiver tests and browser selection |
| AC-05 | PASS | Native-browser initiation |
| AC-06 | PASS | Independent receiver incoming notification |
| AC-07 | PASS | Browser accept/decline |
| AC-08 | PASS | Exact manager deadline and configured browser timeout |
| AC-09 | PASS | Atomic admission and bounded FIFO waiting |
| AC-10 | PASS | Session/origin/membership/generation/ICE authorization tests |
| AC-11 | PASS | Native received audio at both peers |
| AC-12 | PASS | Native decoded video at both peers |
| AC-13 | PASS | Controls affect actual capture tracks |
| AC-14 | NOT TESTED | Screen-share/restore code exists; physical picker validation pending |
| AC-15 | PASS | Local Docker TLS TURN forced-relay allocation and real bidirectional media; public relay/NAT not tested |
| AC-16 | BLOCKED | Target proxy/WAF integration unavailable |
| AC-17 | NOT TESTED | Actual deployment network topology unvalidated |
| AC-18 | PASS | Temporary signaling interruption retains healthy media |
| AC-19 | NOT TESTED | Forced ICE failure/recovery validation pending |
| AC-20 | PASS | Hangup cleanup and late-permission lifecycle tests |
| AC-21 | PASS | Metadata-only audit behavior exercised |
| AC-22 | NOT TESTED | Production image implementation/build pending |
| AC-23 | NOT TESTED | Compose implementation/validation pending |
| AC-24 | PASS | 97 automated tests, five native-browser workflows and trusted Docker HTTPS/TLS-relay media smoke |
| AC-25 | NOT TESTED | Full production deployment/network documents incomplete |
| AC-26 | BLOCKED | Physical target-network/device access unavailable |

## Remaining work
Approved production identity, self-hosted relay deployment/allocation, HTTPS/proxy/firewall configuration, production images/Compose, operational retention/storage, forced ICE recovery, screen-share/hardware swapping and physical-device/network checks. Sessions/calls/queues remain single-instance and restart-volatile. Forwarded client IPs require an approved proxy trust policy; queue connection IP may identify a proxy and is never logged.

## Migration inventory
Renamed server/src/services/receiverManager.ts, server/src/integration/identityAuthAdapter.ts and docs/IDENTITY_INTEGRATION.md; removed superseded generated module artifacts. Changed package manifests/lockfile and all affected contract imports, identity fields, signaling/API/cookie/header/reference names across source and tests. Updated .env.example, ignored .env, account schema/data and credential note. Updated AGENTS.md, README.md and every affected document. The exact current changed-file inventory follows; generated dependencies/build caches are excluded.

- client\vite.config.ts
- shared\tests\contracts.test.ts
- client\tests\webRTCRecovery.test.tsx
- client\tests\WaitingCalls.test.tsx
- client\tests\AuthPanel.test.tsx
- shared\src\index.ts
- shared\src\auth.ts
- shared\package.json
- package-lock.json
- package.json
- README.md
- client\package.json
- AGENTS.md
- .env.example
- server\tests\callManager.test.ts
- server\tests\auth.test.ts
- server\tests\localOtp.test.ts
- server\tests\iceConfiguration.test.ts
- server\tests\signaling.test.ts
- server\tests\waitingQueue.test.ts
- server\tests\app.test.ts
- secrets\README.md
- server\package.json
- client\src\components\WaitingCalls.tsx
- client\src\components\VideoWall.tsx
- client\src\components\OperationalWorkspace.tsx
- client\src\components\AuthPanel.tsx
- server\scripts\create-dev-user.ts
- docs\ARCHITECTURE.md
- docs\AUTHENTICATION.md
- docs\CALL_SIGNALING.md
- docs\WEBRTC.md
- docs\WAITING_QUEUE.md
- docs\SECURITY.md
- docs\MASTER_PROMPT.md
- docs\IDENTITY_INTEGRATION.md
- docs\DELIVERY.md
- server\src\app.ts
- server\src\index.ts
- server\src\integration\passwordIdentityProvider.ts
- server\src\integration\identityAuthAdapter.ts
- server\src\integration\developmentIdentityProvider.ts
- client\src\services\authApi.ts
- client\src\services\signaling.ts
- client\src\services\webRTCSession.ts
- server\src\services\receiverManager.ts
- server\src\services\iceConfiguration.ts
- server\src\services\emailOtpSender.ts
- server\src\services\callManager.ts
- server\src\services\authService.ts
- server\src\routes\operations.ts
- server\src\routes\auth.ts
- e2e\call-flow.spec.ts
- client\src\hooks\useCallAudio.ts
- server\src\socket\socketAuth.ts
- client\src\hooks\useWebRTC.ts
- server\src\socket\signaling.ts
- client\src\hooks\useTheme.ts

Ignored local updates: .env, secrets/dev-users.json, local_cred.txt. Passwords and private account records are excluded from this report.

## Local Docker startup verification � 14 October 2026

The reported Docker failure was not reproduced: the existing containers passed the trusted HTTPS browser smoke test before changes. Docker serves https://localhost; http://127.0.0.1:5173 is the separate native development instance. No application defect or permanent failure cause is claimed.

Added infrastructure/scripts/Start-LocalDocker.ps1 and updated README.md and docs/DOCKER_DEPLOYMENT.md. The helper explicitly selects .env.docker/app Compose, builds current images, waits for application health, validates Nginx, and regenerates/recreates local TURN when the exact localhost relay URL is selected. Persistent accounts, directory, OTP data and certificates are preserved. Windows execution policy blocked direct script invocation; the documented command uses a process-only bypass without changing machine settings.

Executed powershell.exe -NoProfile -ExecutionPolicy Bypass -File infrastructure/scripts/Start-LocalDocker.ps1: PASS, Compose validation, image builds (cached), healthy frontend/backend and nginx -t. Executed node e2e/docker-https-smoke.mjs with DOCKER_EXPECT_RELAY=true and installed Chromium, before and after helper startup: PASS, trusted secure context, admin/caller/receiver password plus OTP, Secure/HttpOnly/Strict session cookies, admin separation, signaling, genuine bidirectional audio/video with selected relay candidates and hangup. No source application changes; full lint/unit suite was not rerun for this operational helper/documentation change. Physical network/WAF and production identity readiness remain unverified.

### Same-system media follow-up � 14 October 2026

User reported media negotiation failure with both participants on the same system. During active user sessions the operator smoke test failed at caller signaling; the server explicitly permits only one signaling connection per account. After the user closed participant tabs, the same Docker forced-relay test passed: independent Chromium contexts, password/OTP, signaling, bidirectional audio/video, relay candidates and hangup. Browser-profile cookie sharing remains a possible cause of the user's media failure, not a confirmed diagnosis. Use separate browsers/profiles for Caller and Receiver and one active tab per account. Exact https://localhost:443/ and https://127.0.0.1:443/ direct requests returned HTTP 200. Added safe stage reporting to e2e/docker-https-smoke.mjs; credentials, request errors, SDP and ICE addresses remain suppressed. git diff --check passed. No application media changes were made.

Repeat test requested by user on 14 October 2026: node e2e/docker-https-smoke.mjs with DOCKER_EXPECT_RELAY=true and installed Chromium returned PASS (exit 0): trusted HTTPS, password/OTP, secure sessions, admin separation, independent-context signaling, bidirectional browser test audio/video over relay and hangup. Physical webcam/microphone behavior was not exercised.

Documentation delivery � 14 October 2026: added docs/RUN_WITHOUT_DOCKER.md and linked it from README.md. Covers Node 24, locked dependency installation, existing .env preservation, native/Docker data separation, account provisioning, local database OTP/optional preview, Windows npm workaround, dev startup/URLs, independent browser profiles, location routing, health/shutdown and troubleshooting. Compared instructions against package scripts, .env.example and account CLI; referenced local documents exist; git diff --check passed. Documentation-only change; no new runtime or physical-device verification claimed.

Command Prompt documentation update � 14 October 2026: docs/RUN_WITHOUT_DOCKER.md now uses cmd.exe syntax throughout: cd /d, conditional copy, set for NODE_OPTIONS and curl.exe health checks. No PowerShell command examples remain. Checked for prior PowerShell syntax and ran git diff --check successfully.

Microsoft Edge verification � 14 October 2026: installed msedge.exe was selected through PLAYWRIGHT_CHROMIUM_PATH. Isolated native test (npm run test:e2e -- --grep accepted-call scenario): PASS, 1 test, bidirectional browser test audio/video, controls and cleanup. Docker HTTPS smoke at https://localhost with DOCKER_EXPECT_RELAY=true: PASS, trusted secure context, OTP sessions, signaling, selected relay candidates, bidirectional browser test media and hangup, exit 0. User confirms Docker HTTPS and separate browser profiles. Physical camera/microphone and user's failure remain unverified; no application fix claimed.

Connection diagnostics panel � 14 October 2026: added client/src/components/ConnectionDiagnostics.tsx, integrated into OperationalWorkspace.tsx, and extended e2e/call-flow.spec.ts to verify server readiness, authenticated signaling and acceptance events. Small collapsible right-side panel shows readiness polling (15-second interval, four-second timeout), WebSocket/reconnection state, media state and at most 20 local timestamped fixed-label events. Listeners/timers/requests clean up on unmount; no payloads, tokens, OTP, SDP, ICE addresses or raw server logs are retained. npm run check PASS: lint/typecheck, 16 test files/108 tests, full build. First sandbox test startup was blocked by spawn EPERM; authorized rerun passed. Microsoft Edge accepted-call browser test PASS (1 test), including panel checks and genuine browser test audio/video/cleanup. No physical-device success claimed.

Login device permissions and signaling readiness � 14 October 2026: added LoginDeviceStatus.tsx to participant login only, showing readiness from the existing /health/ready endpoint and requesting native camera/microphone on mount with gesture retry. Shared in-flight promise avoids duplicate Strict Mode permission capture; acquired tracks stop immediately. Admin login requests no media. ConnectionDiagnostics now labels server readiness and authenticated WebSocket separately. Updated Edge E2E to verify login permission success and ended preflight tracks before calling. Initial tests found status-query and first-captured-track assumptions; corrected without weakening call checks. Final npm run check passed (108 tests), Edge accepted-call test passed, Docker frontend rebuilt/recreated. Actual permission prompts may be blocked by browser/OS settings; no bypass of denied permission. Changed files: LoginDeviceStatus.tsx, AuthPanel.tsx, ConnectionDiagnostics.tsx, e2e/call-flow.spec.ts, docs/DELIVERY.md.

Permission panel correction � 14 October 2026: LoginDeviceStatus now hides retry UI after successful camera/microphone capture and only offers Retry device access after failure. Fixed-label errors distinguish denial, busy/unreadable devices, missing devices and insecure-context/unavailable capture. Edge accepted-call test verifies no retry button after permission success: PASS (1 test). Lint/typecheck passed and Docker frontend build/recreation passed. Full npm run check encountered the existing admin hashing/provisioning test's five-second timeout twice (107/108 passed); rerunning all tests with vitest run --maxWorkers=1, unchanged timeout/assertions, passed 16 files/108 tests. git diff --check passed. Changed LoginDeviceStatus.tsx, e2e/call-flow.spec.ts and this evidence. Physical-device availability remains dependent on browser/OS access.

Chrome-to-Edge media investigation � 14 October 2026: user's trace confirms connected signaling followed by immediate media failure after remote offer. Added E2E_RECEIVER_BROWSER_PATH support for an independently launched receiver browser; Chromium caller plus installed Microsoft Edge receiver accepted-call test passed (1 test), genuine browser test media/control/cleanup. Physical-device failure is not reproduced and remains unresolved. WebRTC engine now emits fixed operation stages plus allowlisted DOMException names; ConnectionDiagnostics displays only that safe format, retains no raw error message/SDP/ICE/credential and avoids duplicate stale failure entry after idle. Lint/typecheck passed, Docker frontend built/recreated. Single-worker suite encountered admin provisioning test timeout; report full suite as failed until rerun. Changed WebRTCSession.ts, ConnectionDiagnostics.tsx, e2e/call-flow.spec.ts and docs/DELIVERY.md.

Browser issue warnings � 14 October 2026: added descriptive name attributes to previously unnamed OTP, location/reference/device selectors and administration fields in AuthPanel.tsx, OperationalWorkspace.tsx and AdminPanel.tsx. Lint/typecheck passed; Docker frontend build/update executed. Searched client source and current built assets for eval() and new Function(): no matches. CSP remains strict; source of reported eval violation is unresolved pending the DevTools script/source URL. No claim that these warnings caused the media failure. git diff --check verification follows.

CSP warning resolved � 14 October 2026: provided bundle source pointed to Zod's aliased Function capability probe (initial direct eval/new Function search missed it). Added browser schemaConfiguration.ts with z.config({jitless:true}), imported first in main.tsx before shared schema initialization. Strict CSP unchanged. Added e2e/csp-smoke.mjs; installed Edge against rebuilt Docker HTTPS returned PASS: no securitypolicyviolation events during real login-page initialization, unsafe-eval absent, fields have id/name. Docker frontend rebuilt and recreated. This resolves the reported CSP warning; no claim that the warning caused media failure.

Same-machine capture fallback � 14 October 2026: captureMedia.ts now retries microphone-only capture for busy/unreadable/aborted camera as well as missing/overconstrained capture; permission denial is not retried. useMediaDevices preserves browser exceptions and lifecycle cleanup. useWebRTC reports allowlisted device-capture exception via the safe stage diagnostics instead of replacing it with a generic access message. Caller failure ending the peer call is an inference from the provided trace, not a confirmed physical-device diagnosis. Added captureMedia.test.tsx (busy camera audio fallback, denied permission, failed audio fallback); updated mediaLifecycle error assertion to check NotAllowedError. Lint/typecheck passed; 17 files/111 tests passed with one worker; mixed Chromium caller/Edge receiver accepted media/control/cleanup test passed; Docker frontend build and recreation succeeded. Physical devices remain unverified. Changed captureMedia.ts, useMediaDevices.ts, useWebRTC.ts, webRTCSession.ts, captureMedia.test.tsx, mediaLifecycle.test.tsx and docs/DELIVERY.md.

Frontend cache follow-up � 14 October 2026: provided Chrome log still reports the removed Camera or microphone access failed message, with timestamps before latest capture deployment. Docker serves index-BQRoNyg2.js and current source no longer emits that text. Added expires -1 on SPA static route to force cache revalidation while preserving inherited security headers. Docker frontend build/recreation passed; nginx -t passed; host HTTPS response verified HTTP 200, Cache-Control no-cache and unchanged CSP/Permissions-Policy. Older already-open documents still require reload. Physical media failure remains unresolved pending a fresh device-capture exception.

## Receiver refresh, global incoming alerts and multi-tab recovery — 14 October 2026

Implemented the requested flow in the existing generic Calling App. Integration into a separate host application requires its source and authentication contract. No new project, dependencies, signaling process, WAF topology or network architecture was introduced.

Implemented behavior:
- Receiver ringing survives browser refresh within RECONNECT_GRACE_SECONDS and the original ringing deadline. Authenticated call:sync restores the same callId; cancellation, expiry and grace timeout return no current call.
- Reusable FloatingIncomingCall appears on participant pages, with caller/reference/status, Accept/Reject, looping existing ringtone and a gesture fallback after autoplay restrictions. Granted desktop notifications use the call ID as a tag and close on completion/unmount/page departure.
- Acceptance reuses the existing atomic server mutation and switches to the calling page without replacing the socket or call. /test/dummy-user and /test/another-page use the real authenticated account, current call and safe existing diagnostic events.
- Fresh-page active recovery increments negotiation generation, reacquires devices and resumes the same call. Temporary signaling loss in a mounted page preserves healthy media.
- Up to five receiver tabs share one authenticated session. One owns media; observers receive ringing/state only. Any receiver tab can accept a ringing call, with one synchronous winner. Other tabs cannot signal media; observers synchronize after owner disappearance. All notifications and mutations recheck live sessions and current receiver membership/assignment.
- TURN usernames now include negotiation generation, and the surviving peer refreshes configuration on every generation. Docker testing exposed zero local relay candidates on the surviving peer with reused credentials; generation-specific credentials resolved that recovery failure without changing Coturn allocation limits.

Changed-file inventory for this enhancement (including edits made earlier in this task and already reflected in the working branch):
- client/src/components/OperationalWorkspace.tsx
- client/src/components/FloatingIncomingCall.tsx
- client/src/components/ConnectionDiagnostics.tsx
- client/src/services/webRTCSession.ts
- server/src/services/callManager.ts
- server/src/services/iceConfiguration.ts
- server/src/socket/signaling.ts
- shared/src/index.ts
- client/tests/FloatingIncomingCall.test.tsx
- server/tests/callManager.test.ts
- server/tests/locationRouting.test.ts
- server/tests/signaling.test.ts
- server/tests/iceConfiguration.test.ts
- e2e/call-flow.spec.ts
- e2e/docker-https-smoke.mjs
- vitest.config.ts
- README.md
- docs/CALL_RECOVERY.md
- docs/CALL_SIGNALING.md
- docs/SECURITY.md
- docs/WEBRTC.md
- docs/RUN_WITHOUT_DOCKER.md
- docs/DELIVERY.md

Verification evidence:
- Standard npm run check via the workstation's documented Node/npm CLI workaround: PASS, lint, all TypeScript checks, 18 test files/119 tests and full shared/server/client build. Vitest maxWorkers=1 avoids previously observed real-hash/SQLite fixture contention; existing five-second timeouts and assertions remain unchanged. Concurrency is still exercised inside admission/multi-tab tests.
- Complete npm run test:e2e with Chromium caller, installed Microsoft Edge receiver and E2E_RING_TIMEOUT_SECONDS=15: PASS, 8 tests. Covers bidirectional browser test audio/video, controls, signaling interruption, dummy/other-page incoming restoration, ringtone, original call ID, accept/navigation, active refresh with fresh media packet flow, multiple tabs with one media owner, decline, timeout, bounded location waiting, administration separation and two-desk routing.
- Initial expanded browser suite reached the genuine login rate limit on its shared test server. Each scenario now provisions independent backend/frontend/account data; no application rate limits were disabled or increased. Final suite passed.
- Targeted final role/session/ICE authorization regression: PASS, 31 tests. Concurrent receiver-tab acceptance succeeds once and observer media signaling is denied.
- Actual Docker app built/recreated using docker compose --env-file .env.docker -f docker-compose.app.yml up -d --build --wait --wait-timeout 120. Frontend/backend health passed. Existing bind-mounted accounts/directory data and separate TURN setup preserved; backend restart invalidates old sessions/calls.
- Docker HTTPS recovery smoke with DOCKER_EXPECT_RELAY=true, DOCKER_TEST_RECOVERY=true, Chromium caller and installed Edge receiver: PASS after generation-specific TURN fix, trusted HTTPS, OTP/Secure cookies, admin separation, WSS, selected relay candidates, bidirectional media, same-ID ringing refresh and same-ID active refresh, hangup. The smoke harness reports only fixed error stages and SDP/address/credential-free peer states on failure.

Limits: backend restart still loses in-memory sessions/calls/queues; no Redis/distributed state is claimed. Physical camera/microphone, physical desktop notification delivery, external WAF, corporate/internal device/network and public mobile-network scenarios remain NOT TESTED for this change. Production identity remains fail-closed. See CALL_RECOVERY.md for behavior, operator steps and CMD verification commands.

Final post-security Docker verification: repeated the HTTPS/TURN recovery smoke after the last backend recreation; PASS, exit 0. Ringing and active refresh retained call ID and restored bidirectional media with Chromium caller and Edge receiver. Standard npm run check on final application source also passed all 119 tests and build; git diff --check passed.

Expired signaling follow-up — 14 October 2026: both supplied traces reach connected media, then signaling is absent about 90 seconds. Verified Docker RECONNECT_GRACE_SECONDS=30. Updated OperationalWorkspace.tsx so successful media shows connected status, call:sync with no current call or CALL_ENDED clears old accepted context/tracks and replaces stale acceptance notice; restoring a new ringing call also clears old accepted media. Added configurable isolated E2E grace and a real-browser grace-expiry/reconnect cleanup case in e2e/call-flow.spec.ts. Short interruption and grace-expiry cases initially passed (2 tests); ringing/active refresh and multi-tab tests subsequently passed. One combined rerun timed out during browser page startup before its expiry case; focused final expiry rerun passed, exit 0. Lint/typecheck passed; frontend Docker build/health checked, backend/grace configuration preserved. No promise of recovery after expiry or backend restart.

Intermittent signaling timeout follow-up — 14 October 2026: verified containers were healthy, RestartCount=0, Docker grace=30. Updated ignored local .env and .env.docker to 120-second grace; production/template defaults untouched. ConnectionDiagnostics.tsx now records only allowlisted disconnect reasons, without raw transport errors or addresses. Extended callManager.test.ts with configurable fixture grace and verified same-ID recovery after 90 seconds plus expiry after 120 seconds; all 23 call-manager tests passed. Lint/typecheck passed. Docker rebuild/configuration update executed; restart invalidates existing sessions/calls. This extends recovery tolerance and diagnostics; it does not establish or resolve the underlying cause of intermittent transport loss.

Device-selector follow-up — 14 October 2026: useMediaDevices.ts skips recapture of the live current device and recognizes default/communications microphone aliases when their group matches the active track. Serializes switching and preserves the prior capture on failure. OperationalWorkspace.tsx controls selections from actual track settings, clears obsolete errors and uses new services/deviceError.ts for safe permission/busy/missing/negotiation and audio-only-camera guidance instead of a generic permission error. Added mediaLifecycle tests for Communications alias without recapture and failed replacement preserving old media; extended accepted-call E2E to select current microphone/camera, prove no extra tracks acquired and maintain calling. Initial typecheck caught nullable stream inside selector closure; corrected with optional chaining. Final npm run check PASS: lint/typecheck, 18 files/122 tests and full build. Chromium caller/Edge receiver accepted-call controls/cleanup E2E PASS (1 test). Docker frontend rebuilt; backend not restarted. Physical Intel microphone/integrated camera switching remains NOT TESTED; these changes do not override Windows hardware exclusivity or permissions.

Status-panel visibility — 14 October 2026: ConnectionDiagnostics.tsx and LoginDeviceStatus.tsx now include Hide and compact Show connection status buttons. Hiding preserves socket diagnostics/permission lifecycle and event history; it changes only presentation. Lint/typecheck passed and Docker frontend build/health verified. No tests added for this reversible UI-only change.
Long-call follow-up and Git delivery — 14 October 2026: participant session heartbeats now keep idle authentication active for callers and receivers without extending absolute expiry. AuthPanel warns during the final two minutes. WebRTCSession schedules authenticated TURN renewal one minute before credential expiry, refreshes both peers through a shared negotiation generation, resets consecutive recovery attempts after connection succeeds and cleans up renewal timers. Socket.IO tests verify heartbeats retain idle sessions and still reject absolute expiry. Final npm run check PASS: lint, typecheck, 18 files/123 tests and builds. Docker backend/frontend rebuilt and healthy. Accelerated Chromium-to-Edge HTTPS forced-relay test PASS: genuine bidirectional audio/video, three scheduled renewal cycles and hangup. Initial accelerated test failed because Node did not trust the local CA; the runner now suppresses raw request errors and uses --use-system-ca with TLS validation enabled. Cleared the interrupted test call by restarting the local backend before the successful rerun. Post-runner-change lint PASS. This verifies accelerated renewal, not a physical long-call soak or the root cause of network disconnects. Those remain NOT TESTED.

Location group ringing — 16 October 2026: location calls now ring every caller-authorized, online and free desk at the selected location. The first desk to accept becomes the call's sole receiver; remaining ringing desks are released and dismissed before any signaling or TURN credentials are issued. A desk may decline or disconnect while other desks continue ringing, and waiting callers are dispatched to desks as they become free. Updated location-routing documentation and tests. `npm run check` PASS: lint, workspace/e2e typechecks, 18 test files/125 tests and shared/server/client production builds. Browser-to-browser deployment verification for this change remains NOT TESTED.

Caller desk access administration — 16 October 2026: added an ADMIN-only Desk access editor for existing CALLER accounts. It accepts only existing desk IDs, persists the new permissions, hot-reloads local identity data and revokes the caller's current sessions/challenges; the caller signs in again to receive the updated allowed desk list. Account role and receiver assignment remain unchanged. Added server API persistence, validation, role restriction and session-revocation coverage. `npm run check` PASS: lint, workspace/e2e typechecks, 18 test files/126 tests and shared/server/client production builds. Frontend rebuilt with `CALLING_APP_BASE_PATH=/1to1callingapp/`; physical server use remains NOT TESTED.

Git delivery groups changes into backend lifecycle/security, frontend media/diagnostics and automated tests, and documentation/evidence. Stage explicit source/test/document paths only; ignored .env, .env.docker, local_cred.txt, certificates and runtime data remain excluded. No absolute session-limit relaxation, distributed persistence or external WAF changes are claimed.

Caller baggage workflow and portal design — 22 October 2026: after authenticated Airline Panel login and OTP verification, callers now see three explicit steps: bag tag lookup, baggage details review, and VR call initiation. The bag tag screen follows the supplied airport portal reference with a centered scan/entry field, screening illustration, purple action color and responsive layout. The existing eligibility lookup, caller documents, consent, server-selected location routing and call initiation are preserved. Client typecheck and production build PASS; targeted ESLint for OperationalWorkspace.tsx PASS. `npm test` reported 120 passing and 6 failing tests, all six in the existing AuthPanel.test.tsx login flows because the test status fixture renders Airline Panel sign-in as unavailable. Repository-wide `npm run lint` did not complete during the verification window. No live Airline Panel session or browser screenshot verification was available; end-to-end design and external baggage/API behavior remain NOT TESTED.

Subpath asset loading — 22 October 2026: investigated the blank `/1to1callingapp/` screen shown in Chrome. Its HTML requested `/assets/...` from the domain root, which returned HTML instead of JavaScript/CSS. Production Vite builds now default to `/1to1callingapp/`; the frontend Docker image accepts `CALLING_APP_BASE_PATH`, while the local Compose app explicitly defaults to `/`. Updated deployment guidance for matching build and mount paths. `npm run build -w client` PASS; inspected `client/dist/index.html` and confirmed both hashed assets resolve under `/1to1callingapp/assets/`. Remote server routing and deployed browser verification remain NOT TESTED.

Airline Panel sign-in availability — 22 October 2026: the deployed page now loads, but the screenshot showed the Airline Panel login disabled. Traced the public status flag to backend startup configuration: the Airline Panel adapter is enabled only when both server-only API settings are present. Added a specific UI configuration message, retained the Receiver login option when general authentication is enabled, documented the required Laravel user mapping, added the backend settings to the ignored Docker env template, and added a safe startup flag (no endpoint/key logging). Local `.env` contains both settings; `.env.docker` is absent, and the remote backend runtime was not accessible to update. Typecheck and client build PASS; targeted ESLint PASS; full `npm test` PASS (18 files, 127 tests). Remote Airline Panel login remains BLOCKED until the deployed backend receives `AIRLINE_API_BASE_URL` and `AIRLINE_API_ENCRYPTION_KEY` and restarts; production authentication remains closed pending the approved identity adapter.

Laravel staff receiver routing - 27 October 2026: removed the Calling App admin UI/API entry path and local caller-to-receiver mapping from the Airline OTP login. Airline callers receive a server identity after Laravel Airline OTP verification; their scanned baggage response now includes the latest vrloc.locatn. The backend stores that verified scan briefly and derives the call location from its record, ignoring a client-supplied location. Added the protected Laravel POST /api/calling-app/scanBagtag endpoint for active role-6 staff and a separate receiver sign-in using Laravel /api/login followed by the Calling App email OTP. The Laravel token stays server-side and is revoked on Calling App logout. A signed-in receiver scans a bag to join its mapped location; active receivers at that location receive calls and the location queue. Added LARAVEL_STAFF_API_BASE_URL to .env.example and documented configuration in IDENTITY_INTEGRATION.md. TypeScript typecheck and production build PASS; targeted ESLint on changed TypeScript PASS; PHP -l on the changed Laravel controller, transformer and route file PASS. Repository-wide lint was stopped after ESLint memory use exceeded 3 GB; targeted lint passed. Tests were not run. External Laravel credentials/API behavior and production deployment remain NOT TESTED. Deploy the Laravel files and Calling App frontend/backend; the staff API defaults to AIRLINE_API_BASE_URL, and LARAVEL_STAFF_API_BASE_URL is needed only as an override. Restart the backend.
# Inline dashboard WebRTC receiver embed · 27 October 2026

Embedded the existing Calling App WebRTC receiver experience in the ILHBS Inline staff dashboard (`admin/resources/views/admin/dashboard/incharge.blade.php`) at `/1to1callingapp/inline`. Added a receiver-only Calling App route and enabled same-origin framing in the Calling App Nginx Content Security Policy. The embedded view suppresses Airline sign-in choices; it does not modify the Laravel Admin interface or legacy Airline workflow.

The receiver still signs into the Calling App using the existing Laravel staff verification plus Calling App OTP, then scans a bag tag in the embedded panel to join its server-resolved VR location. Airline bag scans continue to derive call location server-side from the mapped bag record. No Inline-to-Calling-App single sign-on or automatic reuse of an Inline browser’s scanned bag state was added. Inline dashboard browser/media behavior and actual cross-panel calls remain NOT TESTED.

- `npm.cmd run build -w client`: PASS (client TypeScript check and Vite production build).
- Laravel Blade rendering, camera/microphone permissions in the embedded page, receiver registration, Airline-to-Inline ringing, and real media: NOT TESTED.

Changed: `client/src/App.tsx`, `client/src/components/AuthPanel.tsx`, `client/src/index.css`, `infrastructure/nginx/site.conf.template`, `docs/DELIVERY.md`, and external `D:\ilhbs\admin\resources\views\admin\dashboard\incharge.blade.php`. The Laravel Inline view was edited with the user's authorization after the tool's out-of-workspace approval. Admin screens were not changed.

Inline scan to Calling App receiver bridge - 28 October 2026: the existing Inline `scanBaggage` request now forwards a successful bag tag to the same-origin embedded Calling App receiver through a validated `postMessage`. The Calling App independently resolves the tag using the authenticated Laravel staff API before registering the receiver at its mapped VR location; no client-supplied location ID is trusted. Added receiver-ready handshake/queuing so an early scan is delivered after the embedded receiver loads. The Airline page then sees location availability via the server-verified scoped endpoint. `npm.cmd run typecheck` and `npm.cmd run build` PASS. Automated tests and live ILHBS/Calling App cross-panel call were not run. Deploy the Calling App frontend/backend and the updated Laravel `resources/views/admin/dashboard/incharge.blade.php` together; remote deployment remains NOT TESTED.

Inline VR Call List receiver integration - 29 October 2026: replaced its legacy `proceedForVR` table/accept flow and global legacy VR notification toast with the native Calling App receiver experience embedded on the existing VR Call List. The Inline React panel reuses its own authenticated login: it passes its bearer token in-memory via same-origin `postMessage`; the Calling App server verifies the token through Admin's protected `/api/user`, enforces active role 6, resolves receiver location through signed coordination, and still requires the mandatory OTP before issuing a Calling App session. Borrowed Inline JWTs are not revoked by Calling App logout; the Admin session is rechecked before OTP completion, on receiver registration, and on receiver heartbeats. The embedded page is same-origin through an Apache route to the existing Calling App frontend/API, so no additional physical `1to1callingapp` folder or cross-site cookie exception is required. Added `docs/INLINE_RECEIVER_INTEGRATION.md` with deployment and Apache routing details. Targeted endpoint/service tests (5 tests), Calling App typecheck, targeted ESLint, Calling App production build, and Inline React production build PASS; inspected Inline bundle for the embedded bridge and absence of legacy `proceedForVR`. `git diff --check` reports one pre-existing trailing-space line in Inline `DataTableRegister.js`, outside this change. Apache proxy, actual Admin API/JWT response, real location, receiver ringing, media, and live deployment remain NOT TESTED.

---
