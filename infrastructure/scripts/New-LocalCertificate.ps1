param(
  [string[]]$DnsNames = @('localhost'),
  [string[]]$IpAddresses = @('127.0.0.1', '::1'),
  [switch]$Trust
)
$ErrorActionPreference = 'Stop'
$repoPath = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$caPath = Join-Path $repoPath 'secrets/local-ca'
$leafPath = Join-Path $repoPath 'infrastructure/certs/local'
New-Item -ItemType Directory -Force -Path $caPath,$leafPath | Out-Null
$opensslPath = (Get-Command openssl -ErrorAction SilentlyContinue).Source
if (-not $opensslPath -and (Test-Path 'C:/Program Files/OpenSSL-Win64/bin/openssl.exe')) { $opensslPath = 'C:/Program Files/OpenSSL-Win64/bin/openssl.exe' }
if (-not $opensslPath) { throw 'Install OpenSSL or add it to PATH first.' }
function Invoke-OpenSsl([string[]]$Arguments) {
  & $opensslPath @Arguments
  if ($LASTEXITCODE -ne 0) { throw 'OpenSSL failed.' }
}
$caKey = Join-Path $caPath 'root-key.pem'
$caCert = Join-Path $caPath 'root-cert.pem'
if ((Test-Path $caKey) -ne (Test-Path $caCert)) { throw 'Incomplete existing CA. Refusing to replace it.' }
if (-not (Test-Path $caCert)) {
  Invoke-OpenSsl @('req','-x509','-newkey','rsa:3072','-sha256','-nodes','-days','3650','-keyout',$caKey,'-out',$caCert,'-subj','/CN=Calling App Local Development CA','-addext','basicConstraints=critical,CA:TRUE,pathlen:0','-addext','keyUsage=critical,keyCertSign,cRLSign')
}
$names = @($DnsNames | ForEach-Object { if ($_ -notmatch '^[a-zA-Z0-9.-]+$') { throw 'Invalid DNS name' }; 'DNS:' + $_ })
$ips = @($IpAddresses | ForEach-Object { $parsedIp = $null; if (-not [System.Net.IPAddress]::TryParse($_,[ref]$parsedIp)) { throw 'Invalid IP address' }; 'IP:' + $_ })
$san = ($names + $ips) -join ','
$keyPath = Join-Path $leafPath 'privkey.pem'
$certPath = Join-Path $leafPath 'fullchain.pem'
$csrPath = Join-Path $caPath 'server.csr'
$extensionsPath = Join-Path $caPath 'server-ext.cnf'
Set-Content -LiteralPath $extensionsPath -Encoding ascii -Value @("subjectAltName=$san",'basicConstraints=critical,CA:FALSE','keyUsage=critical,digitalSignature,keyEncipherment','extendedKeyUsage=serverAuth')
Invoke-OpenSsl @('req','-new','-newkey','rsa:2048','-nodes','-keyout',$keyPath,'-out',$csrPath,'-subj','/CN=Calling App Local HTTPS')
Invoke-OpenSsl @('x509','-req','-in',$csrPath,'-CA',$caCert,'-CAkey',$caKey,'-CAcreateserial','-out',$certPath,'-days','365','-sha256','-extfile',$extensionsPath)
Invoke-OpenSsl @('verify','-CAfile',$caCert,$certPath)
if ($Trust) {
  if ($env:OS -ne 'Windows_NT') { throw 'Automatic trust installation supports Windows only. Import root-cert.pem with your OS trust tool.' }
  Import-Certificate -FilePath $caCert -CertStoreLocation Cert:\CurrentUser\Root | Select-Object Subject,Thumbprint
}
Write-Output "Local certificate ready in $leafPath. The CA private key stays outside the mounted certificate directory."
