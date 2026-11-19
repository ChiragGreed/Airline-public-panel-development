# Shared coordination through the Admin API

The Airline and Inline Calling App backends can run as separate Node processes. They coordinate through signed server-to-server requests to the Laravel Admin API, which persists coordination records in the Admin application's existing database connection. The Calling App backends do not connect directly to that database and do not require a separate coordination database account.

The existing Admin `/api/calling-app/scanBagtag` endpoint remains the source of the caller bag's mapped VR location. Receiver sign-in first validates the Admin credentials or existing Inline session and completes the required OTP. Only after the Calling App session is established does authenticated receiver socket registration send the Admin user ID and server-observed workstation address to the signed Admin coordination API. The signed request is only the trusted transport to Admin; it is not a separate location source. Admin checks that the account is an active role-6 receiver, finds the workstation IP in `allsys.systip`, and uses that row's `locatn` reference to `lcntab` for the location ID and name. The receiver automatically joins that location when registration succeeds; no bag scan is used to establish or change receiver presence. If Admin has no address mapping, the receiver remains signed in to the workspace but cannot register, receive, or accept calls until the workstation mapping is corrected.

Legacy Inline notification links may use `/videoCall/Inline/{vrdataId}/{clientIPv4}`. The Inline page exchanges its existing bearer session with the Calling App backend for a 60-second, single-use handoff ticket. When a call ID and address are present, the backend asks Admin's authenticated `receiver-call/{callId}` endpoint to confirm the active role-6 account, active call, `allsys.systip` match, and that the workstation location is the location assigned to that call. The Calling App stores the validated call/address with its OTP challenge and receiver session, and Admin revalidates it during socket registration. The ticket is sent to the embedded receiver over same-origin `postMessage`; the Inline JWT is not passed into the iframe. The URL address is still a client-provided claim, not proof that the browser is physically at that workstation; Admin's call/location check limits it to the active call's authorized location. Without a call/address pair, the receiver uses the server-observed address and standard `receiver/location` mapping. Do not treat this URL flow as device authentication. The IP path segment can appear in WAF/web-server access logs; configure path redaction and short retention, and do not copy it into application logs. This handoff does not replace coordination for presence sharing across Calling App backend instances.

The Calling App backend must set `TRUSTED_PROXY_IPS` to the exact IP addresses of its ingress proxies if it is behind a proxy. The final trusted ingress must overwrite `X-Forwarded-For` with a single validated client address. Never accept a browser-supplied location or an unvalidated forwarded address. Admin's ordinary login response location is not used for receiver assignment because its IP is the Calling App backend address during server-to-server authentication.

The Airline panel's authenticated `/airline/proceedForCallingApp` handoff now persists the caller documents and consent and creates the legacy `vrdata` call row plus `pshntf` notification for the Inline panel. The Airline caller does not need a registered Calling App receiver socket for this legacy Inline notification flow. Admin derives the notification location from the scanned bag's verified `vrloc` mapping; the caller cannot supply a destination. The existing Inline panel continues to receive and handle that notification using its established flow. This does not create a native Calling App WebRTC session. Native WebRTC membership, acceptance, negotiation, ICE authorization and media remain a separate flow enforced by the Calling App backend.

## Admin deployment

1. Back up the Admin database and deploy the Calling App handoff update in `VirtualReunionPublicController::storeForCallingApp`, along with any separately required coordination controller, HMAC middleware, route, service configuration entry, and `2026_10_29_000000_create_calling_app_coordination_tables.php` migration.
2. Set `CALLING_APP_CLUSTER_SECRET` in the Admin `.env` to a randomly generated secret with at least 32 characters. Use exactly the same secret on each Calling App backend. Do not reuse `APP_KEY`, commit the secret, or send it to the browser.
3. Run the new migration from the Admin project directory:

   ```sh
   php artisan migrate --path=database/migrations/2026_10_29_000000_create_calling_app_coordination_tables.php
   ```

4. Ensure the Admin API is reachable over HTTPS from both Calling App backend hosts and that the hosts' clocks are synchronized. Coordination endpoints are signed with timestamped HMAC requests and are not intended for browser access.
5. Ensure the Calling App backend ingress has a correct exact-IP `TRUSTED_PROXY_IPS` configuration, and that Admin `allsys.systip` contains the receiver workstation's observed address with `locatn` referencing the intended `lcntab.uniqid`.

The migration adds dedicated coordination tables to the database selected by the Admin application's existing Laravel database configuration. It does not change baggage or receiver assignment tables.

## Calling App backend configuration

Set these values in the ignored `.env` on **each** Calling App backend:

```dotenv
CALLING_APP_COORDINATION_URL=https://admin.example.test/admin/
CALLING_APP_NODE_ID=airline-node
CALLING_APP_CLUSTER_SECRET=<same-secret-as-admin>
CALLING_APP_COORDINATION_NAMESPACE=calling_app
CALLING_APP_COORDINATION_POLL_MS=1000
```

Give each backend a different `CALLING_APP_NODE_ID`, such as `airline-node` and `inline-node`. The URL should be the Admin application base URL with a trailing slash. If `CALLING_APP_COORDINATION_URL` is blank, the backend falls back to `LARAVEL_STAFF_API_BASE_URL`, then `AIRLINE_API_BASE_URL`.

The same namespace and secret must be used by every Calling App backend that should share presence and calls. Restart both backends after setting the values. On startup, each backend calls the signed Admin health endpoint; startup fails if the coordination migration or API is unavailable.

## Verification

1. Confirm the Admin coordination migration appears in `php artisan migrate:status`.
2. Start both Calling App backends and verify they remain healthy with distinct node IDs.
3. Sign in to the Inline panel from a workstation whose Admin `allsys.systip` row references location 48 through `locatn`, register the receiver socket, and confirm Admin presence is assigned to location 48 without another bag scan.
4. Sign in to the Airline panel, scan the same bag, and confirm its availability shows the receiver.
5. Initiate a call and verify the Inline receiver rings and can accept it. Confirm negotiation starts only after acceptance.
6. Confirm ending the call releases the receiver and that a second caller can reach the same location.

If availability remains offline, check the receiver workspace's registration error, the Admin API response status, HTTPS reachability, matching namespace/secret, migration state, exact trusted-proxy IPs, and the Admin `allsys.systip` mapping plus its `locatn` reference to `lcntab`. A missing address mapping intentionally does not fall back to Admin's default location. Do not put request payloads, codes, tokens, workstation addresses, or the shared secret in logs or support messages.

## Limitations

This design coordinates active Calling App Node instances; it does not make browser sessions, signaling sockets, or active media restart-safe. Availability expires when its heartbeat lease expires. All active Node instances must use the same Admin API authority and coordination namespace. This is not a distributed media plane, and each call still has exactly one caller and one accepted receiver.

## Verification evidence

- Receiver location fix: focused coordination/staff/signaling tests PASS (14 tests), plus the trusted-address staff-login test PASS; typecheck, targeted ESLint, and production build PASS.
- Admin PHP syntax checks for the updated controller and feature test: PASS. Admin feature test execution remains BLOCKED locally because PHP lacks the SQLite PDO driver.
- Admin address mapping, exact production proxy configuration, live receiver availability, and WebRTC calling: NOT TESTED.
- Focused Calling App coordination, signaling and location-routing tests: PASS (4 files, 26 tests).
- Calling App workspace type-check, backend build, production workspace build, and targeted ESLint: PASS.
- PHP syntax checks for the Admin API, middleware, migration, route, config and feature test: PASS.
- Admin Laravel feature test: BLOCKED locally because the installed PHP does not provide the SQLite PDO driver.
- Full Calling App test suite: 116 passed, 14 failed in AuthPanel, administrator and authentication test expectations; the focused coordination tests pass.
- Migration execution, live Admin API requests, separate-host availability and a live WebRTC call: NOT TESTED.
