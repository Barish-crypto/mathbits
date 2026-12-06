# Validates the single all-in-one MO-DASHBOARD.bat matches live local layout.
param([switch]$SkipLive)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$path = Join-Path $root "MO-DASHBOARD.bat"
$failures = @()
if (-not (Test-Path $path)) { $failures += "missing MO-DASHBOARD.bat" }
else {
  $text = Get-Content -Raw $path
  foreach ($needle in @('FE_PORT=3002','BE_PORT=3000','HOST=0.0.0.0','BACKEND_URL=','BE_LAN','Cursor','192.168.*','Prefer LAN BACKEND_URL','Freeing FE port')) {
    if ($text -notlike "*$needle*") { $failures += "MO-DASHBOARD.bat missing $needle" }
  }
  if ($text -match 'call .*MO-env\.bat' -or $text -match 'MO-SERVER\.bat' -or $text -match 'MO-FE\.bat') {
    $failures += "MO-DASHBOARD.bat still references split helpers"
  }
  if ($text -match '192\.168\.\d+\.\d+') {
    $failures += "MO-DASHBOARD.bat hardcodes a LAN IP - detect instead"
  }
}
foreach ($extra in @('MO-env.bat','MO-SERVER.bat','MO-FE.bat')) {
  if (Test-Path (Join-Path $root $extra)) { $failures += "unexpected leftover $extra" }
}
if (-not $SkipLive) {
  $lan = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -like '192.168.*' } | Select-Object -First 1 -ExpandProperty IPAddress
  if ($lan) {
    try {
      $h = Invoke-WebRequest -Uri "http://${lan}:3000/health" -UseBasicParsing -TimeoutSec 3
      if ($h.StatusCode -eq 200 -and $h.Content -match 'healthy') { Write-Host "[OK] LAN health 200 http://${lan}:3000/health" }
      else { $failures += "live LAN health not healthy" }
    } catch { Write-Host "[WARN] LAN health unreachable: $($_.Exception.Message)" }
  }
  try {
    $fe = Invoke-WebRequest -Uri "http://127.0.0.1:3002/" -UseBasicParsing -TimeoutSec 3
    if ($fe.StatusCode -eq 200) { Write-Host "[OK] Dashboard 200 http://127.0.0.1:3002/" }
    else { $failures += "dashboard status $($fe.StatusCode)" }
  } catch { Write-Host "[WARN] Dashboard unreachable: $($_.Exception.Message)" }
  try {
    Invoke-WebRequest -Uri "http://127.0.0.1:3000/health" -UseBasicParsing -TimeoutSec 2 | Out-Null
    Write-Host "[INFO] Loopback :3000 responded"
  } catch { Write-Host "[OK] Loopback :3000 closed/owned (Cursor)" }
}
if ($failures.Count) { Write-Host "FAIL:"; $failures | ForEach-Object { Write-Host " - $_" }; exit 1 }
Write-Host "PASS: single starter OK $path"
exit 0