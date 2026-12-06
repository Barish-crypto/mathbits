# Validates Windows startup .bat files match the live local layout.
# API: 0.0.0.0:3000 + LAN health fallback; FE: 127.0.0.1:3002 + BACKEND_URL.
param(
  [switch]$SkipLive
)

$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")

$required = @(
  "MO-env.bat",
  "MO-SERVER.bat",
  "MO-FE.bat",
  "MO-DASHBOARD.bat"
)

$failures = @()
foreach ($name in $required) {
  $path = Join-Path $root $name
  if (-not (Test-Path $path)) {
    $failures += "missing $name"
    continue
  }
  $text = Get-Content -Raw $path
  if ($name -eq "MO-env.bat") {
    foreach ($needle in @('FE_PORT=3002', 'BE_PORT=3000', '192.168.*', 'BE_LAN=')) {
      if ($text -notlike "*$needle*") { $failures += "$name missing $needle" }
    }
  }
  if ($name -eq "MO-SERVER.bat") {
    foreach ($needle in @('MO-env.bat', 'HOST=0.0.0.0', 'BE_LAN', 'Cursor')) {
      if ($text -notlike "*$needle*") { $failures += "$name missing $needle" }
    }
  }
  if ($name -eq "MO-FE.bat") {
    foreach ($needle in @('MO-env.bat', 'BACKEND_URL=', 'FE_PORT', 'BE_LAN', 'Cursor')) {
      if ($text -notlike "*$needle*") { $failures += "$name missing $needle" }
    }
  }
  if ($name -eq "MO-DASHBOARD.bat") {
    foreach ($needle in @('MO-env.bat', 'HOST=0.0.0.0', 'BACKEND_URL=', 'Cursor', 'BE_LAN')) {
      if ($text -notlike "*$needle*") { $failures += "$name missing $needle" }
    }
    if ($text -match '192\.168\.\d+\.\d+') {
      $failures += "$name hardcodes a LAN IP - detect instead"
    }
  }
}

if (-not $SkipLive) {
  $lan = Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.IPAddress -like '192.168.*' } |
    Select-Object -First 1 -ExpandProperty IPAddress
  if ($lan) {
    try {
      $h = Invoke-WebRequest -Uri "http://${lan}:3000/health" -UseBasicParsing -TimeoutSec 3
      if ($h.StatusCode -ne 200 -or $h.Content -notmatch 'healthy') {
        $failures += "live LAN health not healthy at http://${lan}:3000/health"
      } else {
        Write-Host "[OK] LAN health 200 http://${lan}:3000/health"
      }
    } catch {
      Write-Host "[WARN] LAN health unreachable (API may be down): $($_.Exception.Message)"
    }
  } else {
    Write-Host "[WARN] No 192.168.* LAN IP detected"
  }
  try {
    $fe = Invoke-WebRequest -Uri "http://127.0.0.1:3002/" -UseBasicParsing -TimeoutSec 3
    if ($fe.StatusCode -eq 200) {
      Write-Host "[OK] Dashboard 200 http://127.0.0.1:3002/"
    } else {
      $failures += "dashboard status $($fe.StatusCode)"
    }
  } catch {
    Write-Host "[WARN] Dashboard unreachable: $($_.Exception.Message)"
  }
  try {
    Invoke-WebRequest -Uri "http://127.0.0.1:3000/health" -UseBasicParsing -TimeoutSec 2 | Out-Null
    Write-Host "[INFO] Loopback :3000 responded (no Cursor conflict right now)"
  } catch {
    Write-Host "[OK] Loopback :3000 closed/owned (expected when Cursor holds it)"
  }
}

if ($failures.Count) {
  Write-Host "FAIL:"
  $failures | ForEach-Object { Write-Host " - $_" }
  exit 1
}
Write-Host "PASS: startup bats OK under $root"
exit 0
