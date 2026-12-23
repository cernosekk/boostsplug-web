param(
    [string]$Domain = '78-17-193-21.sslip.io',
    [string]$AdminUser = 'admin',
    [string]$AdminPassword = '',
    [string]$MongoUri = '',
    [string]$MongoDb = 'clenz_admin'
)

# One-step Windows VPS setup for Clenz Admin (MongoDB Atlas backend).
# Run from the extracted project folder (C:\clenz-admin) in an elevated PowerShell:
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\install-windows.ps1 -MongoUri 'mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true&w=majority'
# Optional: -Domain admin.example.com -AdminUser admin -AdminPassword '...' -MongoDb clenz_admin
# MONGODB_URI is remembered in machine env after the first run, so later runs can omit -MongoUri.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Fail([string]$Message) {
    Write-Host "[CHYBA] $Message" -ForegroundColor Red
    exit 1
}

function Refresh-Path {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Fail 'Spust tento skript jako Administrator.' }

$project = $PSScriptRoot
if (-not (Test-Path (Join-Path $project 'package.json'))) {
    Fail 'Spust skript z rozbalene slozky clenz-admin (chybi package.json).'
}

if ($MongoUri) { $MongoUri = $MongoUri.Trim() }
if (-not $MongoUri) { $MongoUri = ([Environment]::GetEnvironmentVariable('MONGODB_URI', 'Machine') + '').Trim() }
if (-not $MongoUri -or -not ($MongoUri -match '^mongodb(\+srv)?://')) {
    Fail 'Zadej -MongoUri "mongodb+srv://..." (MongoDB Atlas connection string), nebo ho nastav v machine env MONGODB_URI.'
}
if (-not $MongoDb) { $MongoDb = 'clenz_admin' }

if (-not $AdminPassword) {
    $bytes = New-Object byte[] 18
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $AdminPassword = [Convert]::ToBase64String($bytes).Replace('+', 'x').Replace('/', 'y').TrimEnd('=')
}

Write-Host '== 1/7 Node.js 24 ==' -ForegroundColor Cyan
Refresh-Path
$nodeOk = $false
try {
    $nodeVer = (& node -v 2>$null)
    if ($nodeVer -match '^v(\d+)\.' -and [int]$Matches[1] -ge 24) { $nodeOk = $true }
} catch {}
if (-not $nodeOk) {
    Write-Host 'Stahuji a instaluji Node.js 24 LTS...'
    $index = (Invoke-WebRequest -UseBasicParsing 'https://nodejs.org/dist/index.json').Content | ConvertFrom-Json
    $ver = ($index | Where-Object { $_.version -like 'v24.*' } | Select-Object -First 1).version
    if (-not $ver) { Fail 'Nepodarilo se najit Node.js 24 ke stazeni.' }
    $msi = "node-$ver-x64.msi"
    $msiPath = Join-Path $env:TEMP $msi
    Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/$ver/$msi" -OutFile $msiPath
    $install = Start-Process msiexec.exe -ArgumentList "/i `"$msiPath`" /qn /norestart" -Wait -PassThru
    if ($install.ExitCode -ne 0 -and $install.ExitCode -ne 3010) { Fail "Instalace Node.js selhala (exit $($install.ExitCode))." }
    Refresh-Path
}
$nodeExe = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $nodeExe) { $nodeExe = 'C:\Program Files\nodejs\node.exe' }
if (-not (Test-Path $nodeExe)) { Fail 'node.exe nenalezen.' }
$npmCmd = Join-Path (Split-Path $nodeExe) 'npm.cmd'
if (-not (Test-Path $npmCmd)) { Fail 'npm.cmd nenalezen.' }
Write-Host ("Node: " + (& $nodeExe -v))

Write-Host '== 2/7 npm ci + build ==' -ForegroundColor Cyan
Set-Location $project
$env:MONGOMS_DISABLE_POSTINSTALL = '1'
& $npmCmd ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { Fail "npm ci selhalo (exit $LASTEXITCODE)." }
& $npmCmd run build
if ($LASTEXITCODE -ne 0) { Fail "npm run build selhalo (exit $LASTEXITCODE)." }

Write-Host '== 3/7 Promenne prostredi ==' -ForegroundColor Cyan
[Environment]::SetEnvironmentVariable('NODE_ENV', 'production', 'Machine')
[Environment]::SetEnvironmentVariable('HOST', '127.0.0.1', 'Machine')
[Environment]::SetEnvironmentVariable('PORT', '8787', 'Machine')
[Environment]::SetEnvironmentVariable('PUBLIC_BASE_URL', "https://$Domain", 'Machine')
[Environment]::SetEnvironmentVariable('MONGODB_URI', $MongoUri, 'Machine')
[Environment]::SetEnvironmentVariable('MONGODB_DB', $MongoDb, 'Machine')
$env:NODE_ENV = 'production'
$env:HOST = '127.0.0.1'
$env:PORT = '8787'
$env:PUBLIC_BASE_URL = "https://$Domain"
$env:MONGODB_URI = $MongoUri
$env:MONGODB_DB = $MongoDb

Write-Host '== 4/7 Sluzba ClenzAdmin ==' -ForegroundColor Cyan
Stop-ScheduledTask -TaskName 'ClenzAdmin' -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 800
$action = New-ScheduledTaskAction -Execute $nodeExe -Argument 'dist-server\index.js' -WorkingDirectory $project
$trigger = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName 'ClenzAdmin' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName 'ClenzAdmin'
$health = $false
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    try {
        $resp = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://127.0.0.1:8787/api/health'
        if ($resp.StatusCode -eq 200 -and $resp.Content -match '"ok"\s*:\s*true') { $health = $true; break }
    } catch {}
}
if (-not $health) { Fail 'Server neodpovedel na http://127.0.0.1:8787/api/health. Spust rucne "node dist-server\index.js" a zkontroluj chybu.' }
Write-Host 'Server bezi na 127.0.0.1:8787.'

Write-Host '== 5/7 Caddy ==' -ForegroundColor Cyan
$caddyDir = 'C:\caddy'
$caddyExe = Join-Path $caddyDir 'caddy.exe'
New-Item -ItemType Directory -Path $caddyDir -Force | Out-Null
if (-not (Test-Path $caddyExe)) {
    Write-Host 'Stahuji Caddy...'
    Invoke-WebRequest -UseBasicParsing 'https://caddyserver.com/api/download?os=windows&arch=amd64' -OutFile $caddyExe
}
$hash = (& $caddyExe hash-password --plaintext $AdminPassword | Select-Object -Last 1).ToString().Trim()
if (-not $hash.StartsWith('$2')) { Fail 'Nepodarilo se vytvorit hash hesla pres caddy hash-password.' }
$template = @'
{
    storage file_system C:/caddy/data
}

__DOMAIN__ {
    encode zstd gzip

    @public path /card /card/* /checkout /checkout/* /order/* /delivered/* /img/* /assets/* /favicon.ico /.well-known/* /api/public/* /api/webhooks/*
    handle @public {
        reverse_proxy 127.0.0.1:8787
    }

    handle {
        basic_auth {
            __USER__ __HASH__
        }
        reverse_proxy 127.0.0.1:8787
    }
}
'@
$caddyfile = $template.Replace('__DOMAIN__', $Domain).Replace('__USER__', $AdminUser).Replace('__HASH__', $hash)
$caddyfilePath = Join-Path $caddyDir 'Caddyfile'
Set-Content -Path $caddyfilePath -Value $caddyfile -Encoding ASCII
& $caddyExe validate --config $caddyfilePath
if ($LASTEXITCODE -ne 0) { Fail 'Caddyfile neni validni.' }

Write-Host '== 6/7 Firewall ==' -ForegroundColor Cyan
foreach ($rule in @(@{ Name = 'Clenz HTTP 80'; Port = 80 }, @{ Name = 'Clenz HTTPS 443'; Port = 443 })) {
    if (-not (Get-NetFirewallRule -DisplayName $rule.Name -ErrorAction SilentlyContinue)) {
        New-NetFirewallRule -DisplayName $rule.Name -Direction Inbound -Protocol TCP -LocalPort $rule.Port -Action Allow | Out-Null
    }
}

Write-Host '== 7/7 Sluzba Caddy ==' -ForegroundColor Cyan
Stop-ScheduledTask -TaskName 'Caddy' -ErrorAction SilentlyContinue
Get-Process caddy -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500
$caddyAction = New-ScheduledTaskAction -Execute $caddyExe -Argument "run --config `"$caddyfilePath`""
Register-ScheduledTask -TaskName 'Caddy' -Action $caddyAction -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName 'Caddy'
Start-Sleep -Seconds 3

$httpsOk = $false
for ($i = 0; $i -lt 30; $i++) {
    try {
        $resp = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "https://$Domain/api/health"
        if ($resp.StatusCode -eq 200 -and $resp.Content -match '"ok"\s*:\s*true') { $httpsOk = $true; break }
    } catch {}
    Start-Sleep -Seconds 2
}

Write-Host ''
Write-Host 'HOTOVO' -ForegroundColor Green
Write-Host "Admin:      https://$Domain/  (uzivatel: $AdminUser)"
Write-Host "Heslo:      $AdminPassword"
Write-Host "Storefront: https://$Domain/card"
Write-Host ''
if ($httpsOk) {
    Write-Host 'HTTPS overeno z teto VPS.' -ForegroundColor Green
} else {
    Write-Host 'HTTPS z teto VPS zatim neodpovedelo - zkontroluj, ze port 80 a 443 propousti i firewall providera, a za 30 s otevri admin URL.' -ForegroundColor Yellow
}
Write-Host 'Po prihlaseni do adminu vypln Settings -> Payment gateways (Stripe klice + crypto adresy) a Notifications.'
