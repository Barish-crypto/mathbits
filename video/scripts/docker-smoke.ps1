# M16 Docker smoke — build, up, /health, volume check (optional Hybrid BE).
# Does not delete user data. Does not require paid API keys.
param(
  [switch]$SkipBuild,
  [switch]$KeepUp
)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $root

$failures = @()

function Step([string]$name, [scriptblock]$block) {
  Write-Host "`n==> $name"
  & $block
}

try {
  if (-not $SkipBuild) {
    Step "compose build" { docker compose build }
  }

  Step "compose up -d app" { docker compose up -d app }

  Step "wait for /health" {
    $ok = $false
    for ($i = 0; $i -lt 30; $i++) {
      try {
        $r = Invoke-WebRequest -Uri "http://127.0.0.1:3000/health" -UseBasicParsing -TimeoutSec 3
        if ($r.StatusCode -eq 200) {
          Write-Host "[OK] /health 200: $($r.Content.Substring(0, [Math]::Min(160, $r.Content.Length)))"
          $ok = $true
          break
        }
      } catch {
        Start-Sleep -Seconds 2
      }
    }
    if (-not $ok) { throw "/health did not return 200 within timeout" }
  }

  Step "host volume dirs" {
    foreach ($rel in @("server\data", "server\outputs", "server\uploads")) {
      $p = Join-Path $root $rel
      if (-not (Test-Path $p)) {
        New-Item -ItemType Directory -Path $p -Force | Out-Null
        Write-Host "[..] created $p"
      } else {
        Write-Host "[OK] $p"
      }
    }
  }

  Step "container volume mounts" {
    docker compose exec -T app ls -la /data /outputs /uploads
  }

  Step "ffmpeg/ffprobe in container" {
    docker compose exec -T app ffmpeg -version | Select-Object -First 1
    docker compose exec -T app ffprobe -version | Select-Object -First 1
  }

  Step "GPU honesty (expect unproven)" {
    docker compose exec -T app sh -c "command -v nvidia-smi >/dev/null 2>&1 && nvidia-smi || echo GPU_UNPROVEN_cpu-only"
  }
}
catch {
  $failures += $_.Exception.Message
  Write-Host "[FAIL] $($_.Exception.Message)" -ForegroundColor Red
}
finally {
  if (-not $KeepUp) {
    Write-Host "`n==> compose down (volumes/host data preserved)"
    docker compose down
  } else {
    Write-Host "`n==> leaving stack up (-KeepUp)"
  }
}

if ($failures.Count -gt 0) {
  Write-Host "`nSMOKE FAILED:" -ForegroundColor Red
  $failures | ForEach-Object { Write-Host " - $_" }
  exit 1
}

Write-Host "`nSMOKE PASSED (CPU-only Hybrid BE; GPU unproven)" -ForegroundColor Green
exit 0
