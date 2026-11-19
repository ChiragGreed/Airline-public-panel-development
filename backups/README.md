# Encrypted local backup

Only AES-256-GCM encrypted archives belong here. They contain the user-authorized local credential note, environment files, certificate/private CA material and runtime data. Plaintext originals remain ignored. Each backup uses a random 256-bit key, unique 96-bit IV, authenticated tag and compressed payload with verified SHA-256 file hashes. SQLite files use SQLite's online backup API; WAL/SHM files are excluded. JSON files and separate databases are read sequentially, so this is not a multi-file transactional snapshot. For coordinated recovery, take backups in an operator maintenance window without account/location edits.

Create and verify using Node24:

```sh
node scripts/private-backup.mjs create
node scripts/private-backup.mjs verify backups/<archive>.encrypted.json secrets/backup-keys/<archive>.key
node scripts/private-backup.mjs restore backups/<archive>.encrypted.json secrets/backup-keys/<archive>.key
```

Use the exact paths emitted by create; filenames use UTC timestamps. The random key is stored only in ignored `secrets/backup-keys`. Copy it to a separate offline or approved secure store. **A Git clone alone cannot decrypt the backup. Losing the key makes recovery impossible. Never commit or publish the key, or store it in the same remote as the archive.**

Restore decrypts only into a new ignored `secrets/restored/<timestamp>` directory and never overwrites the running app. Stop the appropriate backend before manually restoring its selected data files. Keep native and Docker data sets separate. Database snapshots are consistent individually; cross-file operational consistency requires a maintenance window. The restored directory contains plaintext secrets: restrict access and securely remove it when finished. CA keys allow signing trusted certificates; retain this backup with the same care as the original CA. Restoring/reusing a CA on another device does not automatically install its public root trust.

Archive verification checks authenticated encryption, safe paths, duplicates and file hashes. Damaged/wrong-key archives fail before restore. Local encryption keys, plaintext data, certificates and restored files remain excluded from Git and Docker build context.

## Decrypt after a future clone or pull

### 1. Get the source and encrypted archive

Install Node.js24 LTS and Git. The backup script uses Node's built-in modules, so `npm install` is not required just to decrypt.

For a new checkout:

```sh
git clone https://github.com/alokkumarmishra/1to1callingapp.git
cd 1to1callingapp
```

For an existing checkout with a clean working tree:

```sh
git pull --ff-only origin main
```

The currently committed archive is:

```text
backups/local-private-2026-10-13T22-29-30-533Z.encrypted.json
```

### 2. Bring the matching key from your separate secure backup

Copy this file from the original machine or your offline/approved secure store:

```text
secrets/backup-keys/local-private-2026-10-13T22-29-30-533Z.key
```

The key is intentionally **not in Git**. Copy the actual file; do not type its contents into chat, shell arguments or documentation. Each future archive has its own key with the same timestamp. Creating a new key does not decrypt an old archive.

Windows PowerShell example (replace the offline drive path):

```powershell
New-Item -ItemType Directory -Force secrets/backup-keys | Out-Null
Copy-Item -LiteralPath 'E:/SecureBackup/local-private-2026-10-13T22-29-30-533Z.key' -Destination 'secrets/backup-keys/'
```

Linux example (replace the secure source path):

```sh
mkdir -p secrets/backup-keys
chmod 700 secrets/backup-keys
cp /secure/offline/local-private-2026-10-13T22-29-30-533Z.key secrets/backup-keys/
chmod 600 secrets/backup-keys/*.key
```

### 3. Verify, then decrypt

Run from the repository root on either platform:

```sh
node scripts/private-backup.mjs verify backups/local-private-2026-10-13T22-29-30-533Z.encrypted.json secrets/backup-keys/local-private-2026-10-13T22-29-30-533Z.key
node scripts/private-backup.mjs restore backups/local-private-2026-10-13T22-29-30-533Z.encrypted.json secrets/backup-keys/local-private-2026-10-13T22-29-30-533Z.key
```

Expected verification: `Verified 20 encrypted files.` Restore prints the exact destination, such as `secrets/restored/<new-UTC-timestamp>`. This folder contains the decrypted original layout: local_cred.txt, environment files, secrets (including native and Docker data) and infrastructure/certs. It does not automatically activate or overwrite these files.

If verification fails, stop. Check that the archive/key timestamps match, the key was copied unchanged, the archive is complete and Node24 is installed. Do not disable authenticated verification or try to replace the missing key. Losing the matching key means this archive cannot be recovered.

### 4. Activate the selected Docker files while services are stopped

On a fresh host there are no running services to stop. On an existing installation stop its app/relay first, using its existing configuration:

```sh
docker compose --env-file .env.docker -f docker-compose.app.yml stop
docker compose -f docker-compose.local-turn.yml stop
```

If a native Node backend is running, stop that process through its own terminal/service manager too. Preserve an independent backup of existing destination files before replacing anything. The commands below intentionally activate Docker data; they do not copy the native database over the Docker database.

Windows PowerShell, using the actual restore directory printed in step3:

```powershell
$restorePath = (Resolve-Path -LiteralPath 'secrets/restored/REPLACE_WITH_PRINTED_TIMESTAMP').Path
New-Item -ItemType Directory -Force secrets/docker-data,infrastructure/certs/local,secrets/local-ca | Out-Null
Copy-Item -LiteralPath "$restorePath/.env.docker" -Destination '.env.docker'
Copy-Item -LiteralPath "$restorePath/local_cred.txt" -Destination 'local_cred.txt'
Copy-Item -LiteralPath "$restorePath/secrets/turn-secret.txt" -Destination 'secrets/turn-secret.txt'
Copy-Item -LiteralPath "$restorePath/secrets/turnserver.local.conf" -Destination 'secrets/turnserver.local.conf'
Get-ChildItem -LiteralPath "$restorePath/secrets/docker-data" -File | Copy-Item -Destination 'secrets/docker-data/'
Get-ChildItem -LiteralPath "$restorePath/infrastructure/certs/local" -File | Copy-Item -Destination 'infrastructure/certs/local/'
Get-ChildItem -LiteralPath "$restorePath/secrets/local-ca" -File | Copy-Item -Destination 'secrets/local-ca/'
Import-Certificate -FilePath 'secrets/local-ca/root-cert.pem' -CertStoreLocation Cert:\CurrentUser\Root
```

Import only the public root certificate into your user trust store. Existing leaf certificates may have expired by the time you restore; renew them with `infrastructure/scripts/New-LocalCertificate.ps1 -Trust`, using the same existing CA and the actual hostname/IP SANs. On Linux copy the equivalent selected files, install the public root through your OS/browser trust policy, and apply UID1000 runtime-data permissions and UID101 certificate-read permissions described in [Docker deployment](../docs/DOCKER_DEPLOYMENT.md).

Review .env.docker before starting: host bindings, origins, certificate paths and TURN URL must suit the new machine. The current backup uses localhost HTTPS443 and a local TURN TLS4443 relay; a public deployment needs the separate TURN host/IP configuration. For native restoration, selectively activate the native .env and native files directly under secrets instead; keep the two runtime data sets separate.

Start the local restored Docker setup:

```sh
docker compose --env-file .env.docker -f docker-compose.app.yml up -d --build --wait
docker compose -f docker-compose.local-turn.yml up -d
```

The app command creates the network used by the local TURN service. Open https://localhost and https://localhost/admin. Use credentials from restored local_cred.txt and the locally displayed OTP. Follow the deployment guide to verify HTTPS, WSS and bidirectional media. Existing sessions/calls do not survive restoration/restart.

Keep the offline key safely stored after recovery. Keep decrypted recovery files private and remove the temporary plaintext restore directory when your recovery verification is complete. Future encrypted backups do not include the restore directory or decryption-key folder.

The latest archive includes consistent snapshots of `secrets/local-auth.sqlite` and `secrets/docker-data/local-auth.sqlite`, plus the corresponding JSON account/location data. Earlier encrypted archives remain available and require their own matching keys.
