# Administration

Open `/admin` and sign in with an ADMIN account using password plus OTP. Local administrator credentials are in ignored `local_cred.txt`. Additional administrators must be provisioned with `npm run auth:user` and a backend restart. The web page creates CALLER and RECEIVER accounts only and cannot change administrator accounts.

Create or rename locations and maintain addresses. Create desks with unique stable IDs, names and parent locations. Desks can be renamed or moved to existing locations; routing IDs cannot change. Caller location options show permitted receiver availability; the server automatically chooses a permitted desk. Grant every desk the caller may use at the location. Existing receiver assignments seed a Default location on first initialization.

Delete only empty locations and desks without any account assignments. Server-side checks enforce relationships even when requests bypass the UI. Disabling an account does not remove its assignments. Account reassignment, password reset and account deletion are not exposed in this version.

Create a caller with allowed desks, or a receiver with exactly one desk. Only one enabled receiver can own a desk. Passwords must be 12–128 characters, use real scrypt hashing, are never returned, and are cleared from the form after submission. Share initial credentials through an approved private channel.

New users can sign in immediately without a restart. Disabling revokes sessions and OTP challenges; in-flight password verification checks the current record before completing. Socket session checks disconnect revoked users and trigger existing call/queue cleanup. Re-enabling a receiver cannot claim an occupied desk.

## Persistence and security

Development location/desk data persists in ADMIN_DIRECTORY_FILE, default `../secrets/admin-directory.json` relative to the server directory. Users persist in DEV_USERS_FILE. Mutations are serialized in one server process, validated, written to a private temporary file and atomically renamed before runtime state is updated. Each operation changes one file; this is not distributed or multi-file transactional storage. Do not run multiple writers. Use the local account CLI only while the backend is stopped, then restart.

API paths under `/api/admin`: GET directory; POST/PATCH/DELETE locations and desks; POST users; PATCH user disabled status. Every operation validates a live ADMIN session; mutations also validate origin, custom header, strict Zod payload and request UUID. Queued work rechecks its session. Retries deduplicate for one minute; changed input with the same UUID is rejected. Rate limits, pending work and caches are bounded. Audit metadata records actor/target IDs, action and request correlation without passwords or hashes.

Only admins receive account metadata; responses omit password hashes/salts. Admin mode does not instantiate the calling/media workspace. Caller and receiver requests to admin APIs are denied. Local administration is rejected in production; approved production provisioning and durable operational controls still need implementation.

## Verification

Backend tests cover session/role/origin denial, redaction, duplicate creation, relationships, immutable IDs, protected deletes, file persistence/reload, real hashing, immediate authentication, retry/concurrency, disable/re-enable and revoked/in-flight sessions. The independent-browser admin test creates a location/desk, provisions both account types, signs them in without restart, connects a native media call and confirms account disable revokes the caller session. Existing calling/ringing/queue workflows remain tested separately.

Admin login is a separate page at `/admin`, linked as **Admin login** on the caller/receiver page. Password submissions use `/api/auth/admin/login`, which accepts only server-verified ADMIN identities; `/api/auth/login` accepts only CALLER or RECEIVER identities. Both require the existing browser-bound OTP. Wrong-portal credentials receive the same generic rejection as invalid credentials, before an OTP is created. Existing sessions retain their original role; visiting another portal never promotes an account. Administrators do not receive call controls.

On dev, location edits affect pooled routing immediately; active calls keep their current assignment. See LOCATION_ROUTING.md. Receiver accounts remain assigned to exactly one desk and callers retain explicit desk permissions.
