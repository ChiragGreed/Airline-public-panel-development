$ErrorActionPreference = 'Stop'
$repoPath = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$secret = (Get-Content -LiteralPath (Join-Path $repoPath 'secrets/turn-secret.txt') -Raw).Trim()
if ($secret -notmatch '^[a-fA-F0-9]{96}$') { throw 'Expected a 48-byte hex TURN secret.' }
$template = Get-Content -LiteralPath (Join-Path $repoPath 'infrastructure/turn/turnserver.conf.example') -Raw
$template = $template.Replace('CHANGE_ME_TURN_HOSTNAME','localhost').Replace('CHANGE_ME_PUBLIC_IP/CHANGE_ME_PRIVATE_IP','172.30.50.4').Replace('CHANGE_ME_PUBLIC_IP','172.30.50.4').Replace('CHANGE_ME_PRIVATE_IP','172.30.50.4').Replace('CHANGE_ME_RANDOM_SECRET_MATCH_BACKEND_FILE',$secret)
Set-Content -LiteralPath (Join-Path $repoPath 'secrets/turnserver.local.conf') -Value $template -Encoding ascii
Write-Output 'Generated private local TURN config; no secret printed.'
