# Identity integration boundary
No production identity-provider endpoint or response has been invented.

## Existing Laravel integration for local Calling App deployment

The repository now includes a Laravel staff path for receiver sign-in. It uses `AIRLINE_API_BASE_URL` as the Laravel app base by default; set `LARAVEL_STAFF_API_BASE_URL` in the Calling App server's ignored `.env` when staff auth uses a different host or path. For example, if the Admin API is `https://dev-admin.gmrdial.com/api/login`, set the base to `https://dev-admin.gmrdial.com/` (not to the `/api/login` endpoint). The browser calls the Calling App's `/api/auth/staff/login`; the Calling App backend securely forwards the credentials to Admin `POST /api/login`, accepts only an active role-6 staff account, and requires its own OTP before issuing a Calling App session. Keep Admin credentials and tokens server-side; do not make the browser call Admin directly for this workflow.

After OTP authentication, receiver location is resolved from the server-observed client IP through Admin's signed `receiver/location` coordination action. The signature protects the server-to-server request; Admin matches the IP against `allsys.systip`, then uses that row's `locatn` reference to `lcntab` to obtain the canonical location ID and name. Socket registration fails closed when there is no verified mapping, but the receiver's Calling App session remains authenticated so the location problem can be reported in the workspace. For a legacy `/videoCall/Inline/{vrdataId}` notification, the Calling App reuses the existing authenticated Inline token but does not use the call ID to determine the receiver's location. The URL ID is only a navigation reference, not an authentication credential. A baggage scan is not used to assign or change receiver location. Caller routing uses the location returned by the authenticated Airline Panel bag scan; the server checks the caller's recent scan record and ignores any browser-supplied location when Laravel integration is configured.

Deploy the Laravel changes in `admin/` together with the Calling App backend. The existing `/api/login` response must include the staff email and profile fields returned by `UserTransformer`; approved email delivery must be configured for the Calling App's OTP. The production startup remains fail-closed until an approved production identity and mail adapter are configured. This local integration does not change that gate.

server/src/integration/identityAuthAdapter.ts defines the existing token/session adapter boundary. server/src/integration/passwordIdentityProvider.ts defines the primary password-factor boundary required by the current login flow. Its principal contains a server-owned user ID, email, display name, role and authorized receiver assignments.

DevelopmentIdentityProvider is an isolated local file-backed implementation. Production bootstrap rejects it and does not enable the development Mailtrap SMTP transport.

To implement the approved production adapter, obtain:
- Identity API or SSO protocol, issuer/audience, trusted keys and token verification requirements.
- Whether primary authentication is password-based, upstream SSO or a trusted identity assertion.
- Approved email-verification policy, destination email claim and mail delivery transport.
- Canonical CALLER/RECEIVER/ADMIN mapping, receiver/device assignment, receiver permissions and disabled-account policy.
- Expiry/revocation semantics, session restrictions, receiver reconnect requirements and audit retention.

An authenticated role must never be chosen by the browser. Receiver assignment must originate from validated provider claims or a server-owned assignment registry. Authentication completion alone does not authorize arbitrary call membership, TURN issuance or administrative media access.
