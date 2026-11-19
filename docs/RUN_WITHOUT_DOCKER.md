# Run Calling App without Docker

This guide runs the React frontend and Express/Socket.IO backend directly on Windows for local development. Run all commands from the repository root, `D:\AI_PROJECT\PVR`. Use Node.js 24 LTS. Docker is not required for same-computer calls using direct local media.

## 1. Prepare the workspace

Open Windows Command Prompt (cmd.exe) in the repository root:

```cmd
cd /d D:\AI_PROJECT\PVR
node --version
npm.cmd --version
```

Node must report version 24.x. Install the locked dependencies on a fresh checkout:

```cmd
npm.cmd ci
```

If this workstation reports `EPERM` for `C:\Users\Administrator\AppData` when invoking npm, use the documented symlink workaround in the same Command Prompt window:

```cmd
set "NODE_OPTIONS=--preserve-symlinks --preserve-symlinks-main"
node C:\nvm4w\nodejs\node_modules\npm\bin\npm-cli.js ci
```

The npm CLI path above is specific to this workstation. On another machine, use its working `npm.cmd` installation. Do not change machine security settings or use `--force` or `--legacy-peer-deps`.

## 2. Configure local development

Create `.env` only if it does not already exist:

```cmd
if not exist .env copy .env.example .env
```

Keep existing secrets and account records. In `.env`, use these settings for same-computer development:

```dotenv
NODE_ENV=development
HOST=127.0.0.1
PORT=5000
AUTH_MODE=development
APP_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
DEV_USERS_FILE=../secrets/dev-users.json
ADMIN_DIRECTORY_FILE=../secrets/admin-directory.json
OTP_DELIVERY_MODE=database
LOCAL_OTP_DB_FILE=../secrets/local-auth.sqlite
LOCAL_SHOW_OTP=true
SECURE_COOKIES=false
TRUSTED_PROXY_IPS=
ICE_TRANSPORT_POLICY=all
TURN_URLS=
TURN_SHARED_SECRET=
TURN_SHARED_SECRET_FILE=
TURN_USERNAME=
TURN_PASSWORD=
```

Database OTP mode sends no email. The optional `LOCAL_SHOW_OTP=true` preview displays the random code only after password verification in local development. Set it to `false` to use the local OTP CLI instead. SMTP credentials may remain blank in database mode.

The native app loads `.env`; Docker uses `.env.docker`. Native accounts/data normally live under `secrets/`, while Docker accounts/data live under `secrets/docker-data/`. Changes in one instance do not synchronize to the other. Do not overwrite account files or copy a live SQLite database.

For provider-issued fixed TURN credentials, set `TURN_URLS`, `TURN_USERNAME`, and `TURN_PASSWORD` in the ignored root `.env`, clear `TURN_SHARED_SECRET` and `TURN_SHARED_SECRET_FILE`, set `ICE_TRANSPORT_POLICY=relay`, and restart Node. These credentials are returned only for accepted calls, but can be extracted by participants and reused until rotated. The preferred Coturn REST mode uses `TURN_SHARED_SECRET` instead.

## 3. Prepare accounts

If native local accounts already exist, use them. The ignored `local_cred.txt` may contain this workspace's local account notes; do not commit or share its contents. Credentials created only through Docker administration may not exist in the native account file.

For a fresh installation, create an ADMIN account interactively:

```cmd
npm.cmd run auth:user
```

Choose `ADMIN` and leave allowed receiver IDs empty. Password entry is hidden; never pass a password on the command line. With the workstation workaround, use:

```cmd
node C:\nvm4w\nodejs\node_modules\npm\bin\npm-cli.js run auth:user
```

After starting the app, sign into `/admin` to provision locations, desks and Caller/Receiver accounts and their permissions. See [Administration](ADMINISTRATION.md) and [Location routing](LOCATION_ROUTING.md). Restart the backend after CLI account-file or `.env` changes; accounts created through the running Admin portal are available immediately.

## 4. Start the application

```cmd
npm.cmd run dev
```

For this workstation's npm symlink issue:

```cmd
set "NODE_OPTIONS=--preserve-symlinks --preserve-symlinks-main"
node C:\nvm4w\nodejs\node_modules\npm\bin\npm-cli.js run dev
```

Keep the terminal open. The command builds shared contracts, then starts both backend and frontend. Wait for Vite's local URL and the backend's `Calling App server started` message.

| Purpose | URL |
|---|---|
| Caller/Receiver login | http://127.0.0.1:5173/ |
| Separate Admin login | http://127.0.0.1:5173/admin |
| Backend liveness through frontend proxy | http://127.0.0.1:5173/health/live |
| Backend readiness through frontend proxy | http://127.0.0.1:5173/health/ready |
| Backend directly | http://127.0.0.1:5000 |

Use port 5173 for the interface. `https://localhost` on port 443 is the separate Docker installation. Loopback HTTP supports browser camera/microphone access; an ordinary HTTP LAN-IP URL does not provide the same secure-context behavior.

## 5. Sign in and test a call

1. Open Receiver in one browser/profile, and Caller in a different browser/profile, such as Edge and Chrome. Normal tabs in one profile share authentication cookies. Keep only one active tab per account.
2. Sign in with the account's email and password, then enter its generated OTP. Admin accounts use `/admin`; Caller/Receiver accounts use `/`.
3. If OTP preview is disabled, retrieve the active code locally:

   ```cmd
   npm.cmd run auth:otp -- your-email
   ```

   Workstation alternative:

   ```cmd
   node C:\nvm4w\nodejs\node_modules\npm\bin\npm-cli.js run auth:otp -- your-email
   ```

4. Allow camera and microphone in both browsers. Confirm the Receiver is connected and available at a permitted desk.
5. In Caller, select a permitted location and click **Request call**. The server assigns an available compatible desk. Receiver clicks **Accept**.
6. Verify remote video/audio in both browsers, mute/camera controls and **End call**. Headphones help avoid feedback when both participants are on one computer.

Media negotiation starts only after Receiver acceptance. Same-computer testing uses local ICE with `ICE_TRANSPORT_POLICY=all`. Calls across networks need reachable self-hosted TURN and appropriate network/TLS configuration; localhost TURN URLs cannot serve remote devices.

## 6. Check health and stop

```cmd
curl.exe --fail --noproxy "*" http://127.0.0.1:5173/health/live
curl.exe --fail --noproxy "*" http://127.0.0.1:5173/health/ready
```

Expected statuses are `ok` and `ready`. These checks confirm application health, not successful media transport.

Press **Ctrl+C** in the startup terminal to stop both services. Restarting the backend ends calls, clears in-memory queues and invalidates sessions/challenges. Account, directory and local database files persist.

## Troubleshooting

| Symptom | Action |
|---|---|
| npm.ps1 is blocked | Use `npm.cmd`, or the Node/npm CLI workaround above. |
| npm resolves inaccessible Administrator-profile files | Set the process-local `NODE_OPTIONS` flags above and invoke the workstation npm CLI directly. |
| Port 5173 or 5000 is already in use | Stop the existing native app terminal before starting another instance. Docker normally does not publish these ports. |
| Login unavailable | Check `.env`, native account-file presence and backend startup errors. Create an account if this is a fresh checkout. |
| Login request returns 403 | Use an exact origin listed in `APP_ORIGINS`, keep `SECURE_COOKIES=false` for loopback HTTP, and restart after configuration changes. Use the correct role's login portal. |
| Signaling does not connect | Close other tabs using that account. Callers have one signaling connection; Receiver tabs share one media owner (up to five tabs per session). Sign in again if the backend restarted. |
| Media negotiation fails | Use separate browser profiles, allow devices, check preview and ensure `ICE_TRANSPORT_POLICY=all` for direct local testing. If relay is selected, a reachable configured TURN server is required. |
| Location/desk is unavailable | Check Admin-provisioned permissions and Receiver assignment; sign in the assigned Receiver. |
| OTP does not work | Use the latest code in the same browser that started login. Resending replaces the old code; backend restart invalidates pending challenges. |
| Device access fails | Check browser/Windows permissions and whether another application exclusively owns the camera or microphone. |

For source verification, run `npm.cmd run check`. Genuine automated browser workflows use `npm.cmd run test:e2e` with installed Playwright Chromium. Automated browser test media does not verify physical devices. This guide describes local development; production authentication remains closed pending the approved identity integration.
