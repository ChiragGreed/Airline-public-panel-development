# Docker deployment guide

## Supported deployment and current gate

These are real built React/Nginx and Node containers, not Vite development servers. The frontend serves HTTPS and forwards authenticated REST and WebSocket signaling to a private backend. Backend REST, sessions, call admission and signaling deliberately share one instance. Separating signaling now would require a shared transactional call/session service and reconnect redesign; adding another container without that would break admission and authorization. Coturn belongs on a separate media host/IP.

**Current deployment is for controlled testing only.** NODE_ENV=production still fails closed because the approved production identity adapter is not implemented. Development account files and optional visible local OTP must not be exposed to an unrestricted public audience. The public addressing instructions below describe the network configuration for an approved restricted pilot and future production. Do not represent this as production identity readiness.

## 1. Choose addresses and topology

Examples below use reserved documentation values; replace all of them:

| Setting | Example | Purpose |
|---|---|---|
| Public app name | calls.example.com | Browser HTTPS and WSS |
| App public IP | 203.0.113.10 | Router/WAF or application host |
| App private IP | 10.20.0.10 | Origin reached by proxy |
| TURN name | turn.example.com | Browser TURN-over-TLS |
| TURN public IP | 203.0.113.20 | Dedicated TURN host/NAT |
| TURN private IP | 10.20.0.20 | Host interface and relay binding |

Recommended client egress: TCP 443 to the app IP and TCP 443 to the TURN IP. TURN TLS is **not HTTPS**; an HTTP-only proxy cannot carry it. The relay host still uses UDP allocation ports between relay endpoints, even when browser connections use TCP/TLS 443. The supplied configuration limits peers to the relay's own public IP, supporting forced relay-to-relay calling.

Use separate IPs/hosts because Nginx HTTPS and Coturn TLS cannot both bind the same IP:443. If one public IP is unavoidable, use a reviewed layer-4 TLS SNI router, preserve TLS to each destination and test browser TURN SNI support, or use TURN TLS 5349 and explicitly allow that client port. No ordinary HTTP path such as `/turn` can replace this.

The app Compose network reserves 172.30.50.0/24, backend .2, ingress .3. If it overlaps an existing network, change subnet, both addresses and TRUSTED_PROXY_IPS together.

## 2. Prepare the host

Use a Linux Docker Engine host with the Compose plugin for server deployment. Docker Desktop Linux containers support local application testing. Dedicated TURN host networking is intended for Linux, not Windows NAT. Install Git, Docker/Compose, Node 24 for local account provisioning, and OpenSSL. Confirm:

```sh
docker version
docker compose version
node --version
```

Clone the repository. Keep one backend replica and one active writer of account data. Do not use `--scale backend=2`. Calls, queues and sessions reset on restart.

```sh
git clone https://github.com/alokkumarmishra/1to1callingapp.git
cd 1to1callingapp
cp .env.docker.example .env.docker
mkdir -p secrets/docker-data infrastructure/certs/local
```

The committed example contains no password or TURN secret. Never commit `.env.docker`, certificates, CA keys or runtime data.

## 3. Provision accounts and persistent data

For new installations run `npm ci` followed by `npm run auth:user` interactively while the backend is stopped. Create a dedicated ADMIN account with empty receiver IDs; create receiver/caller accounts or use the Admin portal later. Passwords are prompted without echo. The existing CLI writes `secrets/dev-users.json`.

For local testing with this workspace's accounts, copy the files once:

```sh
cp secrets/dev-users.json secrets/docker-data/dev-users.json
# Optional, only if a directory already exists:
cp secrets/admin-directory.json secrets/docker-data/admin-directory.json
```

Do not copy a live SQLite database. Docker creates its own local-auth.sqlite in the isolated data directory. Subsequent account/location changes in Docker persist in this directory and do not synchronize back to the native app. Do not overwrite an existing directory with stale snapshots.

On Linux, give the backend UID 1000 write access and restrict other users:

```sh
sudo chown -R 1000:1000 secrets/docker-data
sudo chmod 700 secrets/docker-data
sudo chmod 600 secrets/docker-data/*.json
openssl rand -hex 48 > secrets/turn-secret.txt
sudo chown 1000:1000 secrets/turn-secret.txt
sudo chmod 400 secrets/turn-secret.txt
```

Run `openssl rand` only when creating the secret initially; rotating the file also requires updating Coturn and recreating the backend. Mounts are read-only for the secret and certificates, writable only for runtime data. Keep the CA private key outside every container mount.

## 4. Install TLS certificates

### Local Windows HTTPS

From repository root, run:

```powershell
Copy-Item .env.docker.example .env.docker
powershell.exe -NoProfile -ExecutionPolicy Bypass -File infrastructure/scripts/New-LocalCertificate.ps1 -Trust
```

Skip the copy if .env.docker already exists. The script preserves an existing local CA, generates a one-year localhost/127.0.0.1/::1 server certificate, verifies it and imports the **public CA certificate** into CurrentUser Trusted Root. Restart browsers after installation. Keys and certificates are ignored by Git.

For LAN testing regenerate with your actual hostname and LAN IP:

```powershell
& ./infrastructure/scripts/New-LocalCertificate.ps1 -DnsNames @('localhost','calls.local.example') -IpAddresses @('127.0.0.1','192.168.1.20') -Trust
```

Every client must trust `secrets/local-ca/root-cert.pem`. Share only this public root certificate, never root-key.pem or privkey.pem. DNS/hosts must resolve the name to the actual host; do not bind to a hostname in APP_BIND_IP. Do not rely on clicking through a browser certificate warning: camera/microphone require a trusted secure context.

### Public or private PKI

Obtain a trusted certificate whose SAN includes calls.example.com. Use DNS-01 ACME or your approved PKI to keep port 80 closed. Place full chain and private key at:

```text
infrastructure/certs/app/fullchain.pem
infrastructure/certs/app/privkey.pem
```

The key must be readable by container UID 101 and inaccessible to unrelated users; on Linux use owner root, group 101 and mode 640, directory mode 750/group101. Configure the same permissions for the CA chain. Do not use local CA certificates for public users.

For direct IP URLs, the certificate needs the exact **IP SAN**, APP_ORIGINS needs that HTTPS IP origin, and clients must trust its issuer. Prefer DNS for public access and TURN certificate validation.

## 5. Configure application URL, binding and media policy

Edit ignored `.env.docker`. Local defaults use https://localhost, listen only on host loopback, and allow direct host media for same-machine testing. For a restricted remote pilot use:

```dotenv
NODE_ENV=development
AUTH_MODE=development
APP_HOSTNAME=calls.example.com
APP_ORIGINS=https://calls.example.com
APP_BIND_IP=10.20.0.10
APP_HTTPS_PORT=443
APP_CERT_DIR=./infrastructure/certs/app
SECURE_COOKIES=true
ICE_TRANSPORT_POLICY=relay
TURN_URLS=turns:turn.example.com:443?transport=tcp
TURN_SHARED_SECRET_FILE=/run/secrets/turn-secret
LOCAL_SHOW_OTP=false
```

Set SMTP variables and OTP_DELIVERY_MODE=smtp for your approved testing delivery route, or retrieve OTP locally with an operator tool; do not expose the database. Mailtrap is a sandbox for test operators only. Keep on-screen OTP confined to localhost testing. Production provider/delivery are still a prerequisite for release.

APP_BIND_IP is an address actually assigned to the Docker host, such as 0.0.0.0 or its private IP. A router's public NAT IP is not normally locally bindable. APP_HOSTNAME is a DNS hostname without scheme, path or port. APP_ORIGINS is the exact browser origin, including a nondefault port if used, with no trailing slash. Browser API/socket URLs remain same-origin; no Vite URL or secret is required.

For separate Airline and Inline Calling App backend hosts, set the Admin coordination URL, a unique node ID, and the shared cluster secret in each backend's ignored environment file. Apply the Laravel coordination migration once to the Admin application's existing database first. See [shared coordination through the Admin API](COORDINATION_API.md); do not add a direct database URL to the Calling App containers.

Host port 443 maps to Nginx's unprivileged TLS port 8443. Do not publish backend:5000 or Vite:5173. One logical origin must reach the same backend for both public and internal users. Split DNS can map calls.example.com to 10.20.0.10 internally while retaining its public certificate/origin.

Changing env, hostname or mounts requires `up -d --force-recreate`, not merely `restart`.

## 6. Build and start the application

For an already provisioned loopback Windows setup, use `powershell.exe -NoProfile -ExecutionPolicy Bypass -File infrastructure/scripts/Start-LocalDocker.ps1` from repository root. This consistently selects `.env.docker` and the application Compose file, rebuilds images, waits for readiness, validates Nginx and regenerates/starts the separate local relay when its exact localhost URL is configured. It preserves accounts, directories, OTP data and certificates. It does not provision missing secrets or install certificate trust. Open **https://localhost**, not the native Vite URL on port 5173. App and native development instances have separate sessions and persistent account directories.

```sh
docker compose --env-file .env.docker -f docker-compose.app.yml config --quiet
docker compose --env-file .env.docker -f docker-compose.app.yml build
docker compose --env-file .env.docker -f docker-compose.app.yml up -d --wait
docker compose --env-file .env.docker -f docker-compose.app.yml ps
```

`docker-compose.dev.yml` includes the same HTTPS built app for local testing. `docker-compose.yml` includes both app and TURN and needs different assigned bind IPs on a Linux host. For the recommended split hosts, use app.yml on the application machine and turn.yml on the TURN machine separately. Base Node, Nginx and Coturn images are pinned by version and registry digest; review updates regularly.

Frontend startup depends on actual backend readiness. If accounts/OTP persistence are invalid, backend remains unready and frontend does not start. Examine redacted logs and file permissions. No password or secret is passed in Docker command arguments.

Open https://localhost for local setup, or https://calls.example.com for your configured remote origin. Admin login is `/admin`; caller/receiver login is `/`. These portals enforce different server roles.

## 7. Configure DNS, NAT and firewall

Create A records calls.example.com -> app/WAF public IP and turn.example.com -> TURN public IP. Add AAAA records only when IPv6 routing/firewalls and TURN mapping are fully configured. App NAT forwards TCP 443 to app-private-IP:443, or the WAF proxies to it. TURN NAT forwards TCP 443 to TURN-private-IP:443 and UDP 49160-49200 to the identical private ports. Port preservation is essential for Coturn external-ip mapping.

For a restricted pilot, allow only approved client source networks at the app/WAF. Internal app network traffic to backend:5000 never crosses the public firewall. Close public 80, 5000, 5173, 3478 and 5349 in the TLS-443-only client topology. See [firewall matrix](FIREWALL_MATRIX.md).

## 8. Deploy dedicated TURN host

Copy `infrastructure/turn/turnserver.conf.example` to ignored `secrets/turnserver.conf`. Replace every CHANGE_ME with actual values, including exactly the random secret from the backend file; use a local editor, never paste it into chat or logs. Install a valid certificate for turn.example.com in infrastructure/certs/turn. On Linux set config/cert readable only by UID/GID65534 (directory traversal included). The container drops capabilities except binding port443, uses read-only rootfs and disables the administrative CLI.

The restrictive allowed-peer-ip must include the relay public address. Behind NAT, the network must support TURN relay-to-relay communication using that public address/hairpin mapping; if not, configure approved private relay addresses/split routing and explicitly test them. Broad LAN allowlists expose internal services and are not a substitute for a correct topology.

```sh
docker compose --env-file .env.docker -f docker-compose.turn.yml config --quiet
docker compose --env-file .env.docker -f docker-compose.turn.yml pull
docker compose --env-file .env.docker -f docker-compose.turn.yml up -d
docker compose --env-file .env.docker -f docker-compose.turn.yml ps
```

Coturn is not an HTTP upstream. Keep turn.example.com DNS direct or through a layer-4 TCP/TLS passthrough service. Browser client transport uses TLS; relay allocations still use UDP and media is encrypted with WebRTC DTLS-SRTP. This satisfies client TCP443 egress, not a promise of every server-to-server packet being HTTPS.

## 9. Configure the existing proxy/WAF

Use the complete [proxy guide](WAF_INTEGRATION.md) and sample infrastructure/nginx/external-proxy.conf.example. Proxy the entire app origin, especially `/api/` and `/socket.io/`, to the Nginx HTTPS origin. Validate origin certificates and SNI; do not disable upstream certificate checks. Forward original Origin and Host unchanged, support HTTP/1.1 upgrade with a 3600-second idle/read timeout, disable WebSocket buffering/caching/body transformation, and allow the request header X-Calling-App-Request. Keep cookies HttpOnly/Secure/SameSite=Strict and avoid rewriting cookie domains or redirecting requests between hosts.

Health paths expose status only. Restrict management and origin reachability to the proxy. Never send TURN through HTTP request inspection. No media is transported in API bodies or WebSocket frames.

The shipped ingress overwrites X-Forwarded-For with its immediate peer. Behind another proxy this is the proxy IP, so IP limits and queue metadata aggregate there. To restore real client IP safely, add Nginx `set_real_ip_from <exact WAF address>` and `real_ip_header X-Forwarded-For` only after the WAF overwrites its incoming forwarding header; use a reviewed CIDR if addresses vary. Never trust 0.0.0.0/0. Rebuild the frontend after this config change. Backend trusts only the fixed internal ingress IP and accepts a single IP, not an arbitrary forwarded chain. Do not expose backend directly.

## 10. Verify before declaring success

```sh
curl --cacert secrets/local-ca/root-cert.pem https://localhost/health/live
curl --cacert secrets/local-ca/root-cert.pem https://localhost/health/ready
docker compose --env-file .env.docker -f docker-compose.app.yml exec frontend nginx -t
```

For public certificates use normal curl certificate verification. Confirm HTTP80 is closed, backend5000 is not externally reachable, `/admin` loads, password/OTP produces Secure cookies and wrong-role admin access is denied. In two independent browser profiles, log in receiver then caller, accept a call, verify both remote audio and video, mute/unmute, decline, timeout, queued call promotion, hangup and reconnect. Check the browser network panel shows an authenticated **101 upgrade over wss://calls.example.com/socket.io/**.

For relay deployment test from two actual separate networks with relay policy forced, inspect selected candidate type in browser WebRTC diagnostics (should be relay), verify bidirectional packet flow, TLS certificate and credential expiry/unauthorized allocation denial. Readiness alone does not test TURN/media. Corporate HTTP CONNECT proxies must permit TURN TLS tunneling or direct TCP443; TLS inspection appliances may reject non-HTTP TLS and require an approved bypass for turn.example.com.

## 11. Certificate renewal, backup and updates

Renew leaf certificates before expiry and keep SAN/chain correct. Recreate or reload Nginx after replacement; recreate Coturn for its certificate/config updates. Trusting a renewed leaf from the same CA needs no new root import. Remove the local root by its specific thumbprint when retiring this test installation.

Stop backend before copying the runtime directory, or use a supported SQLite backup operation; back up account/directory/OTP data encrypted with restricted access. Restart revokes all sessions and loses live calls/queues. Rotate TURN secret on both hosts in a maintenance window; existing credentials stop working. Pin and scan updated base images, build, run checks and staging relay tests, then roll forward. Keep previous images/configs and consistent data backups for rollback; avoid restoring stale accounts while newer writers are running.

```sh
docker compose --env-file .env.docker -f docker-compose.app.yml down
# Does not delete bind-mounted data. Rebuild/update configuration, then:
docker compose --env-file .env.docker -f docker-compose.app.yml up -d --build --wait
```

## Reference documentation

[Nginx WebSocket forwarding](https://nginx.org/en/docs/http/websocket.html), [Coturn configuration](https://github.com/coturn/coturn/blob/master/examples/etc/turnserver.conf), [Docker Compose services](https://docs.docker.com/reference/compose-file/services/). Actual validation and remaining gates are recorded in DELIVERY.md.

## Local Docker Desktop forced-relay test

This workspace also supports an isolated loopback TURN test using docker-compose.local-turn.yml, bridging the existing app network. It uses local TLS4443 so it does not conflict with localhost HTTPS443; deployed client topology uses dedicated TURN443 instead. Start the app first, generate the private relay config, then:

```powershell
& ./infrastructure/scripts/New-LocalTurnConfig.ps1
docker compose -f docker-compose.local-turn.yml up -d
```

Set `.env.docker` ICE_TRANSPORT_POLICY=relay and TURN_URLS=turns:localhost:4443?transport=tcp, then recreate the app containers. Use actual independent browsers, or run the operator test:

```powershell
$env:PLAYWRIGHT_CHROMIUM_PATH='C:\Users\AlokKumar\AppData\Local\ms-playwright\chromium-1243\chrome-win64\chrome.exe'
$env:DOCKER_EXPECT_RELAY='true'
npm.cmd run test:docker
```

Replace the executable path with your installed Playwright Chromium path; alternatively install Chromium with Playwright and omit this variable. The test reads ignored local_cred.txt, requires its matching Docker accounts and local OTP preview, uses trusted HTTPS without certificate bypass, and verifies Secure cookies, admin denial, WSS, actual audio bytes/video frames, selected relay candidates and hangup. It emits no credentials or browser traces. For Linux clients trust the public root via your browser/OS policy first. Stop the local relay with `docker compose -f docker-compose.local-turn.yml down` before stopping/removing the app network.

On Windows Schannel curl, a local CA has no online revocation endpoint. Use `curl.exe --ssl-revoke-best-effort --cacert secrets/local-ca/root-cert.pem https://localhost/health/ready` for this local CA; this retains chain/hostname verification. Do not turn off TLS verification with -k. Public certificates must use their normal revocation/chain policy.

## Location routing on dev

The dev branch uses a location selector and shared waiting across permitted desks. Existing directory/account JSON is compatible. See [location routing](LOCATION_ROUTING.md). Set APP_IMAGE_TAG=dev in .env.docker before rebuilding to preserve stable0.1.0 images. Deploy both frontend and backend together and reload/sign in; the new call initiation contract requires locationId. main and stable/desk-routing preserve the earlier workflow.
