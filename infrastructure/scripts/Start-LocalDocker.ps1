$ErrorActionPreference = 'Stop'
$repoPath = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $repoPath
try {
  function Invoke-Docker([string[]]$Arguments) {
    & docker @Arguments
    if ($LASTEXITCODE -ne 0) { throw 'Docker command failed. Check the preceding error; existing persistent data was preserved.' }
  }
  if (-not (Test-Path -LiteralPath '.env.docker')) {
    throw 'Missing .env.docker. Follow docs/DOCKER_DEPLOYMENT.md to provision local configuration, accounts and certificates.'
  }
  # Read only routing settings; never print the environment or credentials.
  $settings = @{}
  foreach ($line in Get-Content -LiteralPath '.env.docker') {
    if ($line -match '^\s*([A-Z_]+)\s*=(.*)$') {
      $settings[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
    }
  }
  if ($settings['APP_HOSTNAME'] -ne 'localhost' -or $settings['APP_BIND_IP'] -ne '127.0.0.1') {
    throw 'This helper supports loopback localhost only. Use the documented deployment commands for other hosts.'
  }
  $localRelay = $settings['TURN_URLS'] -eq 'turns:localhost:4443?transport=tcp'
  if ($settings['ICE_TRANSPORT_POLICY'] -eq 'relay' -and -not $settings['TURN_URLS']) {
    throw 'Relay policy requires configured TURN_URLS.'
  }
  $appArgs = @('compose', '--env-file', '.env.docker', '-f', 'docker-compose.app.yml')
  Invoke-Docker ($appArgs + @('config', '--quiet'))
  if ($localRelay) {
    & ./infrastructure/scripts/New-LocalTurnConfig.ps1
    Invoke-Docker @('compose', '-f', 'docker-compose.local-turn.yml', 'config', '--quiet')
  }
  Invoke-Docker ($appArgs + @('up', '-d', '--build', '--wait', '--wait-timeout', '120'))
  if ($localRelay) {
    Invoke-Docker @('compose', '-f', 'docker-compose.local-turn.yml', 'up', '-d', '--force-recreate')
  }
  Invoke-Docker ($appArgs + @('exec', '-T', 'frontend', 'nginx', '-t'))
  Invoke-Docker ($appArgs + @('ps'))
  $port = $settings['APP_HTTPS_PORT']
  $origin = if (-not $port -or $port -eq '443') { 'https://localhost' } else { "https://localhost:$port" }
  Write-Output "Docker app: $origin ; administration: $origin/admin"
  Write-Output 'Use trusted HTTPS. Native development port 5173 is a separate application instance.'
} finally {
  Pop-Location
}
