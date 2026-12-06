# Safe SQLite restore — never overwrites live DB without a .bak sibling first.
param(
  [Parameter(Mandatory = $true)]
  [string]$BackupPath,
  [string]$DatabasePath = ""
)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")

$BackupPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($BackupPath)
if (-not (Test-Path -LiteralPath $BackupPath)) {
  throw "Backup not found: $BackupPath"
}

if (-not $DatabasePath) {
  $DatabasePath = $env:DATABASE_PATH
}
if (-not $DatabasePath) {
  $DatabasePath = Join-Path $root "server\data\reel_factory.db"
}
$DatabasePath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($DatabasePath)

$dir = Split-Path -Parent $DatabasePath
if (-not (Test-Path -LiteralPath $dir)) {
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
}

if (Test-Path -LiteralPath $DatabasePath) {
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $bak = "$DatabasePath.$stamp.bak"
  # Never overwrite an existing .bak — pick a free name.
  $n = 0
  while (Test-Path -LiteralPath $bak) {
    $n++
    $bak = "$DatabasePath.$stamp.$n.bak"
  }
  Copy-Item -LiteralPath $DatabasePath -Destination $bak -Force
  Write-Host "[OK] existing DB preserved as: $bak"

  # Move aside WAL sidecars with the same bak stem (do not delete).
  foreach ($side in @("-wal", "-shm", "-journal")) {
    $sidePath = "$DatabasePath$side"
    if (Test-Path -LiteralPath $sidePath) {
      $sideBak = "$bak$side"
      Copy-Item -LiteralPath $sidePath -Destination $sideBak -Force
      Remove-Item -LiteralPath $sidePath -Force
      Write-Host "[OK] sidecar preserved: $sideBak"
    }
  }

  # Replace live file via temp + move (avoid in-place truncate surprises).
  $tmp = "$DatabasePath.restore-tmp"
  Copy-Item -LiteralPath $BackupPath -Destination $tmp -Force
  Move-Item -LiteralPath $tmp -Destination $DatabasePath -Force
} else {
  Copy-Item -LiteralPath $BackupPath -Destination $DatabasePath -Force
}

Write-Host "[OK] restored: $BackupPath -> $DatabasePath"
