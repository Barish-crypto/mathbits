# Singularity Real plan→apply loop (closed-loop ticks with reviewable diffs).
# Reads config.json; stops when armed=false (kill switch). Hard rails unchanged.
# Each tick: snapshot → plan-apply → tsc + fast/smoke tests → optional targeted revert → continue.
param(
  [string]$VideoRoot = "C:/Project/video",
  [string]$ServerDir = ""
)
$ErrorActionPreference = "Continue"
$singDir = Join-Path $VideoRoot ".evolution/singularity"
$cfgPath = Join-Path $singDir "config.json"
$loopPath = Join-Path $singDir "loop.json"
$wavesPath = Join-Path $singDir "waves.jsonl"
$checkpointPath = Join-Path $singDir "checkpoint.json"
$metricsPath = Join-Path $singDir "metrics.jsonl"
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

function Write-Checkpoint([hashtable]$obj) {
  Write-Utf8NoBom $checkpointPath ($obj | ConvertTo-Json -Depth 6)
}

function Run-Acceptance {
  Push-Location $ServerDir
  $tscRaw = & npx tsc --noEmit -p tsconfig.json 2>&1
  $tscCode = $LASTEXITCODE
  $testRaw = & npx tsx --test src/m811/singularityConfig.test.ts src/m811/singularityEngine.test.ts src/m811/recursionBranches.test.ts src/m811/recursiveAgentImprove.test.ts src/m811/agentIntegration.test.ts src/m811/revenueMode.test.ts src/m811/tiktokReadiness.test.ts src/m811/tiktokCoverUpload.test.ts src/m811/singularitySmoke.test.ts src/m811/singularityAllowlist.test.ts src/m811/singularityMetrics.test.ts src/m811/tiktokFreezeRemediation.test.ts src/m811/videoQualityScorecard.test.ts src/m811/tiktokPublishDryRun.test.ts src/m811/modelRouting.test.ts src/m811/singularityBaseline.test.ts 2>&1
  $testCode = $LASTEXITCODE
  Pop-Location
  if ($tscCode -ne 0) {
    return [pscustomobject]@{ Ok = $false; Stage = "tsc"; TscOk = $false; TestsOk = $false; Output = ($tscRaw | Out-String) }
  }
  if ($testCode -ne 0) {
    return [pscustomobject]@{ Ok = $false; Stage = "fast/smoke tests"; TscOk = $true; TestsOk = $false; Output = ($testRaw | Out-String) }
  }
  return [pscustomobject]@{ Ok = $true; Stage = "ok"; TscOk = $true; TestsOk = $true; Output = "" }
}

function Get-AttemptedFiles {
  $p = Join-Path $singDir "latest_apply.json"
  if (-not (Test-Path $p)) { return @() }
  try { $d = Get-Content $p -Raw | ConvertFrom-Json } catch { return @() }
  $files = @()
  if ($d.PSObject.Properties.Name -contains "attemptedFiles") { $files += $d.attemptedFiles }
  if ($d.PSObject.Properties.Name -contains "filesChanged") { $files += $d.filesChanged }
  return $files | Where-Object { $_ } | Select-Object -Unique
}

function Test-IsKeepFile([string]$file) {
  if ($file -like "*selfImproveRails.ts") { return $true }
  if ($file -match "\.(test|spec)\.ts$") { return $true }
  if ($file -match "(^|/)(README|config)\.(md|json)$") { return $true }
  if ($file -like "*REVERT_NOTE*") { return $true }
  return $false
}

function Read-JsonFile([string]$path) {
  try {
    if (-not (Test-Path $path)) { return $null }
    return Get-Content $path -Raw | ConvertFrom-Json
  } catch {
    return $null
  }
}

function Append-Metric([hashtable]$metric) {
  $line = ($metric | ConvertTo-Json -Compress -Depth 6)
  $utf8 = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::AppendAllText($metricsPath, ($line + [Environment]::NewLine), $utf8)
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
  $prevPlan = Read-JsonFile (Join-Path $singDir "latest_plan.json")
  Push-Location $ServerDir
  $routingRaw = & npx --yes tsx src/m811/modelRouting.ts select 2>$null
  $routingCode = $LASTEXITCODE
  Pop-Location
  $routingModel = $null
  $routingTier = "unknown"
  if ($routingCode -eq 0) {
    try {
      $routingObj = $routingRaw | ConvertFrom-Json
      $routingModel = [string]$routingObj.model
      $routingTier = [string]$routingObj.tier
    } catch {
      $routingModel = $null
    }
  }
  if (-not $routingModel) {
    if ($cfg.ollamaModel) { $routingModel = [string]$cfg.ollamaModel }
    elseif ($cfg.hermes -and $cfg.hermes.model) { $routingModel = [string]$cfg.hermes.model }
  }
  $env:SINGULARITY_OLLAMA_MODEL = $routingModel
  Write-Output "singularity-loop tick model=$routingModel tier=$routingTier"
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
  $tickStart = (Get-Date)

  # Snapshot the pre-tick working tree so a bad tick can be partially reverted
  # without committing/pushing and without losing valid rails/patches.
  $snapshot = $null
  $head = $null
  $dirtyCount = 0
  Push-Location $ServerDir
  try {
    $snapshot = (& git stash create 2>$null | Select-Object -First 1)
    if (-not $snapshot) { $snapshot = (& git rev-parse HEAD) }
    $head = (& git rev-parse HEAD)
    $dirtyCount = @(git status --porcelain).Count
  } catch {
    $snapshot = $null
    $head = $null
  }
  Pop-Location
  if (-not $snapshot) { $snapshot = "HEAD" }
  Write-Checkpoint @{
    ts = (Get-Date).ToUniversalTime().ToString("o")
    head = $head
    snapshot = $snapshot
    dirtyCount = $dirtyCount
    intervalSeconds = $interval
    improvementsPerWave = $cfg.improvementsPerWave
    softBrakes = $false
    model = $env:SINGULARITY_OLLAMA_MODEL
  }

  Push-Location $ServerDir
  try {
    $planOut = & npx --yes tsx src/m811/singularityCli.ts plan-apply 2>&1 | Out-String
  } catch {
    $planOut = $_.Exception.Message
  }
  Pop-Location

  $now = (Get-Date).ToUniversalTime().ToString("o")
  $latestPlan = Read-JsonFile (Join-Path $singDir "latest_plan.json")
  $latestApply = Read-JsonFile (Join-Path $singDir "latest_apply.json")
  $allowOk = $true
  $denied = @()
  Push-Location $ServerDir
  $allowRaw = & npx --yes tsx src/m811/singularityAllowlist.ts check 2>$null
  $allowCode = $LASTEXITCODE
  Pop-Location
  if ($allowCode -ne 0) {
    try {
      $allowObj = $allowRaw | ConvertFrom-Json
      $denied = @($allowObj.denied)
    } catch {
      $denied = @("allowlist-check-error")
    }
    if ($denied -contains "allowlist-check-error" -or $denied.Count -eq 0) {
      Write-Output "singularity-loop allowlist check failed; stopping (fail closed)"
      Write-Output $allowRaw
      Write-Loop @{
        pid = $null
        status = "stopped"
        reason = "allowlist-error"
        profile = $cfg.profile
        startedAt = $startedAt
        stoppedAt = $now
        lastWaveAt = $now
        terminalHint = "allowlist check failed"
      }
      Append-Wave @{
        ts = $now
        status = "ALLOWLIST_ERROR"
        summary = "allowlist check failed; stopped"
        pid = $PID
      }
      exit 1
    }
    foreach ($file in $denied) {
      try {
        Push-Location $ServerDir
        & git checkout $snapshot -- $file 2>&1 | Out-Null
        Pop-Location
      } catch {
        Write-Output "allowlist revert failed for $file : $($_.Exception.Message)"
      }
    }
    $acc = Run-Acceptance
    if ($acc.Ok) { $allowOk = $false }
  } else {
    $acc = Run-Acceptance
  }
  $tickStatus = if ($allowOk) { "TICK" } else { "ALLOWLIST_DENIED" }
  $recovered = @()

  if (-not $acc.Ok) {
    Write-Output "singularity-loop acceptance failed ($($acc.Stage)):"
    Write-Output $acc.Output

    # Try reverting one non-rail attempted file at a time, keeping valid rails/tests/docs.
    $attempted = @(Get-AttemptedFiles)
    $nonRails = @($attempted | Where-Object { -not (Test-IsKeepFile $_) })
    $postBackup = Join-Path $singDir "post_tick_backup"
    New-Item -ItemType Directory -Force -Path $postBackup | Out-Null

    foreach ($file in $nonRails) {
      $safe = ($file -replace '[\\/:*?"<>|]', '_')
      $backup = Join-Path $postBackup $safe
      try {
        Copy-Item $file $backup -Force
        Push-Location $ServerDir
        & git checkout $snapshot -- $file 2>&1 | Out-Null
        Pop-Location
        $acc2 = Run-Acceptance
        if ($acc2.Ok) {
          $recovered += $file
          Write-Output "recovered by reverting $file"
          break
        }
        # Not the culprit; restore the post-tick version and try the next file.
        Copy-Item $backup $file -Force
      } catch {
        Write-Output "recover attempt failed for $file : $($_.Exception.Message)"
      }
    }

    if ($recovered.Count -eq 0) {
      # Conservative fallback: revert all non-rail attempted files, keep rails, retest.
      foreach ($file in $nonRails) {
        try {
          Push-Location $ServerDir
          & git checkout $snapshot -- $file 2>&1 | Out-Null
          Pop-Location
        } catch {
          Write-Output "fallback revert failed for $file : $($_.Exception.Message)"
        }
      }
      $acc2 = Run-Acceptance
      if ($acc2.Ok) {
        $recovered = $nonRails
        Write-Output "recovered by reverting all non-rail attempted files"
      } else {
        Write-Output "singularity-loop acceptance failed after recovery ($($acc2.Stage)):"
        Write-Output $acc2.Output
        Write-Loop @{
          pid = $null
          status = "stopped"
          reason = "acceptance-failed"
          profile = $cfg.profile
          startedAt = $startedAt
          stoppedAt = $now
          lastWaveAt = $now
          terminalHint = "acceptance failed: $($acc2.Stage) after recovery"
        }
        Append-Wave @{
          ts = $now
          status = "ACCEPTANCE_FAILED"
          summary = "plan-apply applied but acceptance failed after recovery; stopped"
          pid = $PID
        }
        exit 1
      }
    }

    Write-Loop @{
      pid = $PID
      status = "running"
      reason = "recovered-acceptance-failure"
      profile = $cfg.profile
      startedAt = $startedAt
      stoppedAt = $null
      lastWaveAt = $now
      intervalSeconds = $cfg.intervalSeconds
      improvementsPerWave = $cfg.improvementsPerWave
      softBrakes = $false
      terminalHint = "kill: tạm dừng / pause / stop singularity / stop loop"
      reviewPath = "wave_diffs/LATEST_REVIEW.md"
    }
    Append-Wave @{
      ts = $now
      status = $tickStatus
      profile = $cfg.profile
      summary = "reverted for acceptance: $($recovered -join '; ')"
      pid = $PID
    }
    Write-Output "singularity-loop recovered; continuing with $($recovered.Count) reverted file(s)"
  } else {
    $reviewHint = "wave_diffs/LATEST_REVIEW.md"
    Append-Wave @{
      ts = $now
      status = $tickStatus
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
  }

  $planScore = $null
  if ($latestPlan -and ($latestPlan.PSObject.Properties.Name -contains "score")) {
    $planScore = [double]$latestPlan.score
  }
  $changedFiles = @()
  if ($latestApply -and ($latestApply.PSObject.Properties.Name -contains "filesChanged")) {
    $changedFiles = @($latestApply.filesChanged)
  }
  $metric = @{
    ts = $now
    status = $tickStatus
    planScore = $planScore
    filesChanged = $changedFiles.Count
    tscOk = [bool]$acc.TscOk
    testsOk = [bool]$acc.TestsOk
    durationMs = [int]((Get-Date) - $tickStart).TotalMilliseconds
    recovered = ($recovered.Count -gt 0)
    allowlistOk = $allowOk
    snapshot = $snapshot
    head = $head
    denied = @($denied)
    model = $env:SINGULARITY_OLLAMA_MODEL
  }
  Append-Metric $metric

  $baselinePath = Join-Path $singDir "baseline.json"
  Push-Location $ServerDir
  $baselineOut = & npx --yes tsx src/m811/singularityBaseline.ts update $metricsPath $baselinePath 2>&1
  $baselineCode = $LASTEXITCODE
  Pop-Location
  if ($baselineCode -ne 0) {
    Write-Output "singularity-loop baseline update failed: $baselineOut"
  }

  Push-Location $ServerDir
  $rollbackOut = & npx --yes tsx src/m811/singularityMetrics.ts rollback $metricsPath 2>&1
  $rollbackCode = $LASTEXITCODE
  Pop-Location
  if ($rollbackCode -ne 0) {
    Write-Output "singularity-loop rollback threshold: $rollbackOut"
    Push-Location $ServerDir
    & git reset --hard $snapshot 2>&1 | Out-Null
    Pop-Location
    Write-Loop @{
      pid = $null
      status = "stopped"
      reason = "rollback-threshold"
      profile = $cfg.profile
      startedAt = $startedAt
      stoppedAt = $now
      lastWaveAt = $now
      terminalHint = "rollback threshold: $rollbackOut"
    }
    Append-Wave @{
      ts = $now
      status = "ROLLBACK"
      summary = $rollbackOut
      pid = $PID
    }
    exit 1
  }

  Start-Sleep -Seconds $interval
}