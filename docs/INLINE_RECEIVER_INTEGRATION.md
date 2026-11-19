# Inline panel receiver integration

This is an optional integration for the Calling App's native Socket.IO/WebRTC receiver workflow. The Airline legacy notification handoff does not require this embedded receiver: it creates the Admin `vrdata` and `pshntf` records consumed by the existing Inline panel.

The existing Inline login remains the entry point. The VR Call List embeds the Calling App receiver UI on the same browser origin through an Apache reverse-proxy route; no `1to1callingapp` directory is required on the Inline server. The Calling App validates the Inline bearer token against Admin's existing protected `GET /api/user` endpoint. Only an active role-6 account is accepted. Admin receiver-location coordination uses the trusted client address observed by the Calling App backend.

Receivers may also open the standalone receiver page at `/1to1callingapp/receiver` (or `/receiver` when hosted at the origin root). This page presents only receiver access and does not show the Airline caller login option. When the Inline token is available in same-origin local storage, the page automatically exchanges it with the Calling App backend, validates it with Admin, and proceeds to OTP without asking for receiver credentials. If there is no Inline token, the page shows the normal receiver sign-in. A Calling App page on a different origin cannot read the Inline token and must be opened through the Inline same-origin reverse proxy for automatic handoff.

Clicking an Inline push notification now opens the Calling App receiver route for that notification's `moduid` directly, rather than requiring the receiver to navigate through VR Call List. On the shared Inline origin, the Calling App exchanges the existing Inline bearer token with its backend; the token is validated against Admin and is never placed in the URL. This removes the second receiver password entry when the Inline session remains active. The Calling App's mandatory OTP verification still applies before the receiver becomes online. The notification call ID is a navigation reference, not proof of receiver identity or authorization.

The Calling App still requires its own one-time email verification before it creates a receiver session or registers the receiver socket. This reuses the already-authenticated Inline password session and does not ask the receiver to enter the password twice. The Inline JWT is sent in memory over same-origin `postMessage` and an HTTPS authorization header; it is never placed in a URL, persisted by the Calling App browser code, returned by the Calling App API, or logged. The Admin session is checked again before OTP completion, on receiver registration, and on receiver heartbeats. Calling App logout does not log the user out of the Inline panel; revoked or disabled Inline accounts lose their Calling App session and cannot complete an outstanding challenge.

## Build and deployment

1. Deploy the updated Calling App backend to the existing authoritative Node instance and restart it. Configure `LARAVEL_STAFF_API_BASE_URL` to the Admin API base ending in `/admin/`, coordination settings as documented in [COORDINATION_API.md](./COORDINATION_API.md), and `APP_ORIGINS` to include the exact Inline browser origin, for example `https://ilhbs-inline-app.gmrdial.com`. Keep the existing permitted origins. Configure `TRUSTED_PROXY_IPS` for the exact immediate proxy address seen by Node. The final proxy must supply one validated client address; do not trust browser-supplied forwarding headers.
2. Deploy the updated `client/dist` contents to the Calling App frontend's existing `/1to1callingapp/` static mount on its current frontend host. Do not copy these files into the Inline document root.
3. Deploy the updated Inline `build` contents to the Inline site's existing document root, for example `E:\Apache24\htdocs\ilhbs-inline-app`. This replaces the Inline panel build with one whose VR Call List contains the embedded receiver.
4. Add reverse-proxy routes to the Inline HTTPS VirtualHost. They serve the Calling App frontend and API on the Inline origin, so secure session cookies, API requests, and Socket.IO stay same-origin. Replace `ilhbs-app.dialit.co.in` below if the Calling App frontend/API host differs. Put these routes before a general proxy or Laravel front-controller fallback:

   ```apache
   SSLProxyEngine On
   ProxyPreserveHost On

   ProxyPass        /1to1callingapp/ https://ilhbs-app.dialit.co.in/1to1callingapp/
   ProxyPassReverse /1to1callingapp/ https://ilhbs-app.dialit.co.in/1to1callingapp/

   ProxyPass        /api/auth/      https://ilhbs-app.dialit.co.in/api/auth/
   ProxyPassReverse /api/auth/      https://ilhbs-app.dialit.co.in/api/auth/
   ProxyPass        /api/airline/   https://ilhbs-app.dialit.co.in/api/airline/
   ProxyPassReverse /api/airline/   https://ilhbs-app.dialit.co.in/api/airline/
   ProxyPass        /api/receiver/  https://ilhbs-app.dialit.co.in/api/receiver/
   ProxyPassReverse /api/receiver/ https://ilhbs-app.dialit.co.in/api/receiver/
   ProxyPass        /api/receivers/ https://ilhbs-app.dialit.co.in/api/receivers/
   ProxyPassReverse /api/receivers/ https://ilhbs-app.dialit.co.in/api/receivers/
   ProxyPass        /api/locations/ https://ilhbs-app.dialit.co.in/api/locations/
   ProxyPassReverse /api/locations/ https://ilhbs-app.dialit.co.in/api/locations/
   ProxyPass        /api/calls/     https://ilhbs-app.dialit.co.in/api/calls/
   ProxyPassReverse /api/calls/    https://ilhbs-app.dialit.co.in/api/calls/
   ProxyPass        /socket.io/     wss://ilhbs-app.dialit.co.in/socket.io/
   ProxyPassReverse /socket.io/    wss://ilhbs-app.dialit.co.in/socket.io/
   ```

   Enable Apache `mod_proxy`, `mod_proxy_http`, `mod_proxy_wstunnel`, and the modules required for TLS proxying. Keep TLS certificate verification enabled. Do not redirect `/1to1callingapp/` to a separate Inline filesystem directory.
5. Configure the Inline proxy chain to preserve one validated client address for Admin's IP-to-location mapping. If there are multiple proxies, each hop must trust only its known immediate upstream and must prevent client-supplied `X-Forwarded-For` values from being accepted. Confirm the final address at Node matches Admin `allsys.systip`, and that the row's `locatn` references the intended `lcntab.uniqid`. Never send IP values or bearer tokens in support logs.
6. After Apache reload, sign into the Inline panel and click an incoming call notification. Confirm it opens the direct Calling App receiver route, reuses the active Inline session without another receiver password prompt, completes the required Calling App email-code verification, and registers the expected location. Then initiate a call from the Airline Calling App with a bag mapped to that location. Confirm ringing, acceptance, and media using two actual browser clients.

## Verification state

- Calling App endpoint unit/integration tests, typecheck, and both production builds: see the current delivery record.
- Apache proxy routing, remote Admin JWT validation, location mapping, browser cookies, actual ringing, WebRTC media, and deployment: NOT TESTED until exercised on the target servers.
- This integration does not make Admin screens a media participant, change the existing Admin login, or trust browser-supplied user IDs, roles, locations, bag locations, or forwarded addresses.
