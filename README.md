# Calling App

A generic one-to-one audio/video calling app with Caller and Receiver roles. Built with React, native browser WebRTC, Express and Socket.IO. Supports light/dark themes, password plus OTP login, location-based receiver routing, shared call waiting, ringing sounds and spoken alerts.

## Run locally

See the [step-by-step Windows guide for running without Docker](docs/RUN_WITHOUT_DOCKER.md), including configuration, account setup, OTP, same-system calling and troubleshooting.

Use Node.js 24 LTS:

```sh
npm install
npm run dev
npm run check
```

Open http://127.0.0.1:5173. Backend: http://127.0.0.1:5000. Copy .env.example to .env for local configuration.

Create local users with `npm run auth:user`. Give callers permitted receiver IDs and receivers their assigned receiver ID. Restart the backend after account changes. Local database OTP skips email; LOCAL_SHOW_OTP=true displays the generated code during login. SMTP remains optional. Existing development credentials remain valid.

Use separate browser profiles for distinct users. A caller selects an available receiver and requests a call. The receiver accepts or declines. Busy receivers have a FIFO waiting queue with caller positions and a compact receiver notification panel. Waiting callers cannot access active audio/video. Receiver login unlocks ringing automatically; Request call unlocks caller sounds. A restored page may require a click/key because of browser autoplay rules.

Accepted calls show real audio/video, microphone/camera controls, device selection and screen sharing. RING_TIMEOUT_SECONDS is stored in whole seconds in .env (default 60). Session settings default to 1800 seconds (30 minutes). Restart the backend after changes.

Local host ICE supports same-machine/network development. Separate networks need configured self-hosted TURN and approved routing. Production startup remains closed until an approved production identity integration is configured. The service is single-instance with in-memory sessions/call queues; restart revokes them.

## Verification and technical notes

See [receiver notifications and call recovery](docs/CALL_RECOVERY.md) for floating alerts, `/test/dummy-user`, ringing/active-call refresh, multiple receiver tabs and the reconnect grace period.
Open **http://127.0.0.1:5173/admin** for the separate **Admin login** and to manage locations, receiver desks and caller/receiver accounts. Caller and receiver accounts cannot use admin login; admin accounts cannot use regular login. Administrator credentials are in ignored `local_cred.txt`. New users can sign in immediately; disabling an account revokes its sessions. See [administration](docs/ADMINISTRATION.md).


`npm run test:e2e` uses independent Chromium contexts and genuine browser test media. See [media behavior](docs/WEBRTC.md), [waiting queues](docs/WAITING_QUEUE.md), [authentication](docs/AUTHENTICATION.md), [identity integration](docs/IDENTITY_INTEGRATION.md) and [delivery evidence](docs/DELIVERY.md). The [master specification](docs/MASTER_PROMPT.md) describes the generic Caller/Receiver app. Packages use the @calling-app namespace, receiver events use receiver:register/heartbeat/status, and local users sign in with @calling-app.test addresses.

On this Windows workstation, if the npm launcher cannot resolve its symlink:

```powershell
$env:NODE_OPTIONS='--preserve-symlinks --preserve-symlinks-main'
node C:\nvm4w\nodejs\node_modules\npm\bin\npm-cli.js run dev
```

Agent instructions are in [AGENTS.md](AGENTS.md).

## Docker and HTTPS

For an already provisioned local Windows installation, start or update Docker with:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File infrastructure/scripts/Start-LocalDocker.ps1
```

Open **https://localhost** (Admin: **https://localhost/admin**). Port 5173 serves the separate native development instance. The helper preserves persistent accounts/data, rebuilds the application, waits for health and starts the local TURN container when `.env.docker` selects `turns:localhost:4443?transport=tcp`. Docker Desktop must be running. First-time account/certificate setup is documented below.

See the complete [Docker deployment guide](docs/DOCKER_DEPLOYMENT.md) for separate frontend/backend/TURN containers, local certificate trust, public IP/domain binding, TLS443-only client access and reverse-proxy configuration. Signaling stays with the backend to preserve atomic call/session state. Production authentication remains fail-closed.

Encrypted local backup recovery after a fresh clone/pull is documented step by step in [backup restoration](backups/README.md#decrypt-after-a-future-clone-or-pull). The matching decryption key must be recovered separately; it is never stored in Git.

## Development routing branch

`stable/desk-routing` preserves the earlier implementation; `dev` adds location selection, automatic available-desk routing and pooled waiting across receivers. See [location routing](docs/LOCATION_ROUTING.md) for permissions, examples and testing. Set APP_IMAGE_TAG=dev to build separate local dev Docker images.
