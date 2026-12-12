# Singularity Real plan→apply loop (closed-loop ticks with reviewable diffs).
# Reads config.json; stops when armed=false (kill switch). Hard rails unchanged.
# Each tick: singularityCli.ts plan-apply → writes wave_diffs/*.md + *.patch.
param(
  [string]$VideoRoot = "C:/Project/video",
  [string]$ServerDir = ""
)
$ErrorActionPreference = "Continue"
$singDir = Join-Path $VideoRoot ".evolution/singularity"
$cfgPath = Join-Path $singDir "config.json"
$loopPath = Join-Path $singDir "loop.json"
$wavesPath = Join-Path $singDir "waves.jsonl"
if (-not $ServerDir) { $ServerDir = Join-Path $VideoRoot "server" }

function Read-Config {
  if (-not (Test-Path $cfgPath)) { return $null }
  return Get-Content $cfgPath -Raw | ConvertFrom-Json
}

function Write-Utf8NoBom([string]$path, [string]$text) {
  $utf8 = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllText($path, $text, $utf8)
}

function Write-Loop([hashtable]$obj) {
  Write-Utf8NoBom $loopPath ($obj | ConvertTo-Json -Depth 6)
}

function Append-Wave([hashtable]$row) {
  $line = ($row | ConvertTo-Json -Compress -Depth 6)
  $utf8 = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::AppendAllText($wavesPath, ($line + [Environment]::NewLine), $utf8)
}

# Dedupe: if another live loop owns loop.json, exit
$existing = $null
if (Test-Path $loopPath) {
  try { $existing = Get-Content $loopPath -Raw | ConvertFrom-Json } catch { $existing = $null }
}
if ($existing -and $existing.status -eq "running" -and $existing.pid) {
  $alive = Get-Process -Id ([int]$existing.pid) -ErrorAction SilentlyContinue
  if ($alive -and [int]$existing.pid -ne $PID) {
    Write-Output "singularity-loop already running pid=$($existing.pid) — exit to dedupe"
    exit 0
  }
}

$cfg = Read-Config
if (-not $cfg -or -not $cfg.armed) {
  Write-Loop @{
    pid = $null
    status = "stopped"
    reason = "not-armed"
    profile = $(if ($cfg) { $cfg.profile } else { "singularity_real" })
    startedAt = $null
    stoppedAt = (Get-Date).ToUniversalTime().ToString("o")
    lastWaveAt = $null
    terminalHint = "disarmed"
  }
  Write-Output "singularity-loop not armed — exit"
  exit 0
}

$startedAt = (Get-Date).ToUniversalTime().ToString("o")
Write-Loop @{
  pid = $PID
  status = "running"
  reason = "aggressive-no-soft-brakes"
  profile = $cfg.profile
  startedAt = $startedAt
  stoppedAt = $null
  lastWaveAt = $null
  intervalSeconds = $cfg.intervalSeconds
  improvementsPerWave = $cfg.improvementsPerWave
  softBrakes = $false
  terminalHint = "kill: tạm dừng / pause / stop singularity / stop loop"
}
# Pin Ollama model for this process (config.ollamaModel / hermes.model); default keep env if already set
$modelPin = $null
if ($cfg.ollamaModel) { $modelPin = [string]$cfg.ollamaModel }
elseif ($cfg.hermes -and $cfg.hermes.model) { $modelPin = [string]$cfg.hermes.model }
if ($modelPin) {
  $env:SINGULARITY_OLLAMA_MODEL = $modelPin
  Write-Output "singularity-loop SINGULARITY_OLLAMA_MODEL=$modelPin"
}

Write-Output "singularity-loop started pid=$PID interval=$($cfg.intervalSeconds)s improvementsPerWave=$($cfg.improvementsPerWave) softBrakes=false model=$($env:SINGULARITY_OLLAMA_MODEL)"

while ($true) {
  $cfg = Read-Config
  if ($cfg.ollamaModel) { $env:SINGULARITY_OLLAMA_MODEL = [string]$cfg.ollamaModel }
  elseif ($cfg.hermes -and $cfg.hermes.model) { $env:SINGULARITY_OLLAMA_MODEL = [string]$cfg.hermes.model }
  if (-not $cfg -or -not $cfg.armed) {
    Write-Loop @{
      pid = $null
      status = "stopped"
      reason = "kill-switch"
      profile = $(if ($cfg) { $cfg.profile } else { "singularity_real" })
      startedAt = $startedAt
      stoppedAt = (Get-Date).ToUniversalTime().ToString("o")
      lastWaveAt = $null
      terminalHint = "kill-switch"
    }
    Append-Wave @{
      ts = (Get-Date).ToUniversalTime().ToString("o")
      status = "STOPPED"
      profile = $(if ($cfg) { $cfg.profile } else { "singularity_real" })
      summary = "singularity loop stopped (armed=false / kill switch)"
    }
    Write-Output "singularity-loop stopped (armed=false)"
    exit 0
  }

  # 0 = continuous (no pause between waves); negative clamped to 0
  $interval = [int]($cfg.intervalSeconds)
  if ($interval -lt 0) { $interval = 0 }

  Push-Location $ServerDir
  try {
    $planOut = & npx --yes tsx src/m811/singularityCli.ts plan-apply 2>&1 | Out-String
  } catch {
    $planOut = $_.Exception.Message
  }
  Pop-Location

  $now = (Get-Date).ToUniversalTime().ToString("o")

    # Post-apply acceptance: stop the loop instead of keeping a broken working tree.
    Push-Location $ServerDir
    $tscRaw = & npx tsc --noEmit -p tsconfig.json 2>&1
    $tscCode = $LASTEXITCODE
    $tscOut = ($tscRaw | Out-String)
    Pop-Location
    if ($tscCode -ne 0) {
      Write-Output "singularity-loop acceptance failed (tsc):"
      Write-Output $tscOut
      Write-Loop @{
        pid = $null
        status = "stopped"
        reason = "acceptance-failed"
        profile = $cfg.profile
        startedAt = $startedAt
        stoppedAt = $now
        lastWaveAt = $now
        terminalHint = "acceptance failed: tsc"
            }
            Append-Wave @{
              ts = $now
              status = "ACCEPTANCE_FAILED"
              summary = "plan-apply applied but tsc failed"
              pid = $PID
            }
            exit 1
          }

          Push-Location $ServerDir
          $testRaw = & npx tsx --test src/m811/singularityConfig.test.ts src/m811/singularityEngine.test.ts src/m811/recursionBranches.test.ts src/m811/recursiveAgentImprove.test.ts src/m811/agentIntegration.test.ts src/m811/revenueMode.test.ts 2>&1
          $testCode = $LASTEXITCODE
          $testOut = ($testRaw | Out-String)
          Pop-Location
          if ($testCode -ne 0) {
            Write-Output "singularity-loop acceptance failed (fast tests):"
            Write-Output $testOut
            Write-Loop @{
              pid = $null
              status = "stopped"
              reason = "acceptance-failed"
              profile = $cfg.profile
              startedAt = $startedAt
              stoppedAt = $now
              lastWaveAt = $now
              terminalHint = "acceptance failed: fast tests"
            }
            Append-Wave @{
              ts = $now
              status = "ACCEPTANCE_FAILED"
              summary = "plan-apply applied but fast tests failed"
              pid = $PID
            }
            exit 1
          }

          $reviewHint = "wave_diffs/LATEST_REVIEW.md"
  Append-Wave @{
    ts = $now
    status = "TICK"
    profile = $cfg.profile
    summary = "plan→apply tick (review: $reviewHint)"
    pid = $PID
  }
  Write-Loop @{
    pid = $PID
    status = "running"
    reason = "plan-apply-with-wave-diffs"
    profile = $cfg.profile
    startedAt = $startedAt
    stoppedAt = $null
    lastWaveAt = $now
    intervalSeconds = $cfg.intervalSeconds
    improvementsPerWave = $cfg.improvementsPerWave
    softBrakes = $false
    terminalHint = "kill: tạm dừng / pause / stop singularity / stop loop"
    reviewPath = $reviewHint
    lastPlanSnippet = $(if ($planOut.Length -gt 240) { $planOut.Substring(0, 240) } else { $planOut })
  }
  Write-Output "plan-apply tick ok at $now"

  Start-Sleep -Seconds $interval
}
