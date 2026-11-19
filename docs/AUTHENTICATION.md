# Password and OTP verification

## Local setup
The ignored local .env has been created. .env.example is the safe template. Keep credential values out of source control and chat.

1. Keep AUTH_MODE=development and OTP_DELIVERY_MODE=database in .env. Local codes are stored in secrets/local-auth.sqlite and verified against the database. No email is sent; SMTP credentials may stay blank.
2. Keep LOCAL_OTP_DB_FILE=../secrets/local-auth.sqlite relative to the server working directory. Both account records and database files are ignored by Git.
3. Local database mode is forbidden in production and is explicitly authorized by the user for development.
4. Create an authorized local account interactively:

```sh
npm run auth:user
```

The tool prompts for email, display name, server-owned role, authorized receiver IDs and a hidden password of 12–128 characters. RECEIVER accounts also require an assigned authorized receiver. The file secrets/dev-users.json stores salted scrypt hashes, never plaintext passwords; it is ignored by Git. No default account or hardcoded password is shipped. Existing accounts are not overwritten by the provisioning tool.

5. Restart the backend after changing .env or the account file. Run npm run dev for the frontend/backend.
6. Open http://127.0.0.1:5173 and submit your email/password. Then read the six-digit code directly from SQLite with the local CLI:

```sh
npm run auth:otp -- your-email
```

Enter that code in the browser. The code is removed after successful verification, expiration, cancellation or exhausted guesses. Database entries from an older server process are cleared at startup because challenge cookies are process-bound. The CLI opens the database read-only and prints only the requested account's active code. Codes are never returned through application APIs or server logs.

## Enable email later
Set OTP_DELIVERY_MODE=smtp, fill SMTP_USER and SMTP_PASSWORD from the Mailtrap sandbox SMTP Integration tab, and restart the backend. Defaults: SMTP_HOST=sandbox.smtp.mailtrap.io, SMTP_PORT=2525, SMTP_SECURE=false and a valid SMTP_FROM. STARTTLS is required and certificates are validated. SMTP mode keeps the existing password/code verification and limits; it does not expose codes in SQLite.

Mailtrap Sandbox captures the email for development; it does not deliver to the recipient's real mailbox. See [Mailtrap sandbox SMTP setup](https://docs.mailtrap.io/email-sandbox/setup/sandbox-smtp-integration). No Mailtrap API key is required for this SMTP flow.

On this workstation's npm symlink issue, substitute this invocation for npm:

```powershell
$env:NODE_OPTIONS='--preserve-symlinks --preserve-symlinks-main'
node C:\nvm4w\nodejs\node_modules\npm\bin\npm-cli.js run auth:user
```

## Login behavior
The server first verifies the password, then writes the code to local SQLite or sends it only to the server-owned email address, according to the selected mode. Browser role selection does not affect the authenticated role. OTP verification is mandatory for every login.

Airline Panel caller sign-in is enabled only when the Calling App backend receives both `AIRLINE_API_BASE_URL` and `AIRLINE_API_ENCRYPTION_KEY`. Set the base URL to the Laravel admin application root with a trailing slash, such as `https://your-laravel-host/admin/`; Laravel registers its Airline routes at `/airline`, so the backend requests `/admin/airline/login`, `/admin/airline/validateLoginOtp`, `/admin/airline/resendLoginOtp` and `/admin/airline/scanBagtag`. The browser instead calls the Calling App's local `/api/auth/airline/login` and `/api/auth/airline/verify` routes under its deployed mount path. Laravel credentials and its bearer token stay on the Calling App server and are never returned to the browser. Set the same dedicated 32-byte UTF-8 key in the Calling App backend environment and Laravel's `admin/.env`; Laravel reads it from `services.airline_api.encryption_key`. Do not use Laravel's `APP_KEY` or its `base64:` representation. The verified Airline Panel user ID must also map to an enabled CALLER record through `airlineUserId` in the server-owned account file. Docker reads the Calling App settings from its backend env file (`.env.docker`); changing them requires a backend restart. Laravel config cache must be refreshed and its PHP workers restarted after changing the key. `GET /api/auth/status` reports `airlineEnabled: false` when this bridge is not configured. Do not put these values in Vite variables or the frontend image.

The six-digit code is generated with crypto.randomInt and retained in memory as a challenge-specific HMAC. In local database mode, the raw code is also deliberately inspectable in SQLite and database verification/consumption is required. A separate 256-bit challenge cookie binds verification and resend requests to the originating browser. The response never contains the code or session token. Challenge data and OTPs are not persisted in browser storage.

Default code lifetime: five minutes. Five incorrect guesses invalidate the challenge. Resend cooldown: 60 seconds; at most three resends. Resend replaces the previous code without extending expiry or resetting the guess counter. Verification is blocked during SMTP delivery. Email failure invalidates the code and creates no session.

Successful verification atomically consumes the challenge and issues a new 256-bit opaque session cookie. Tokens are hashed in the server store. Cookies are HttpOnly, SameSite=Strict, with a fixed path. Secure cookies are supported; production bootstrap currently refuses startup pending the approved identity integration. Local loopback development uses HTTP.

Sessions expire after 30 minutes absolutely or 15 minutes idle by default. A new login revokes older sessions for that identity; logout revokes the active session. Process restart invalidates every in-memory session and challenge.

All mutation requests require an exact configured Origin, application/json and X-Calling-App-Request: 1. The server does not trust X-Forwarded-For. Rate limits bound login, account, verification and resend traffic; memory stores and password-verification concurrency are capped.

## Environment
| Variable | Purpose |
|---|---|
| AUTH_MODE | development or disabled; production development authentication forbidden |
| DEV_USERS_FILE | Account file, relative to server working directory by default |
| AIRLINE_API_BASE_URL | Existing server-side Laravel Airline API base URL |
| AIRLINE_API_ENCRYPTION_KEY | Dedicated server-only 32-byte UTF-8 key, shared with Laravel's Airline API middleware; never use APP_KEY |
| OTP_DELIVERY_MODE | database for local development, smtp for optional email |
| LOCAL_OTP_DB_FILE | Ignored local SQLite file |
| APP_ORIGINS | Comma-separated exact frontend origins; no trailing paths |
| SMTP_HOST / SMTP_PORT | SMTP endpoint; Mailtrap sandbox defaults supplied |
| SMTP_SECURE | true for implicit TLS, false for required STARTTLS |
| SMTP_FROM | Sender email |
| SMTP_USER / SMTP_PASSWORD | Server-only SMTP credentials |
| OTP_TTL_SECONDS | 120–600; default 300 |
| SESSION_TTL_SECONDS | 300–3600; default 1800 |
| SESSION_IDLE_SECONDS | 60–1800; default 1800 (30 minutes) |

Changing identity records requires a backend restart, which revokes existing sessions. Protect the local account file with host access controls. Windows may not enforce the POSIX mode passed by the provisioning tool.

## API
| Method | Path | Behavior |
|---|---|---|
| GET | /api/auth/status | Non-sensitive login availability and email transport category |
| POST | /api/auth/login | Email/password; returns challenge metadata, sets challenge cookie |
| POST | /api/auth/verify | Challenge ID/code; consumes challenge and sets session cookie |
| POST | /api/auth/resend | Challenge ID; replaces code subject to limits |
| POST | /api/auth/cancel | Cancels the browser's pending challenge |
| GET | /api/auth/me | Verified session identity and expiry |
| POST | /api/auth/logout | Revokes session and pending challenge, clears cookies |

Auth responses use Cache-Control: no-store. Cookie credentials stay within same-origin frontend requests. Never return challenge secrets through URLs. After page reload, an unfinished verification must be restarted; verified sessions are restored through /me.

## Current verification limits
Automated tests inject an in-memory email sender to observe codes without publishing them. Password-provider tests execute real scrypt hashing and verification. Frontend tests use React Testing Library/jsdom; they are not physical-browser or real Mailtrap delivery tests.

Local database tests execute real SQLite writes, reads, verification, single-use consumption, expiry and startup without SMTP credentials. Node 24.13 reports node:sqlite as experimental; this feature is intentionally confined to local development.

Live Mailtrap sending remains NOT TESTED and is not needed in database mode. Authentication availability is false when the account file is unavailable, or when smtp mode lacks credentials. Production identity integration and target network checks remain separate prerequisites.

Temporary local preview: LOCAL_SHOW_OTP=true displays the generated code after password verification, only with NODE_ENV=development and OTP_DELIVERY_MODE=database. Set it to false and restart the backend to disable. The code remains random, expiring, browser-bound and single-use; no fixed OTP is supported.

