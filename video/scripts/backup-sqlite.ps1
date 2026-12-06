# Safe SQLite backup — copies DATABASE_PATH; never deletes the live DB.
param(
  [string]$DatabasePath = "",
  [string]$BackupDir = ""
)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")

if (-not $DatabasePath) {
  $DatabasePath = $env:DATABASE_PATH
}
if (-not $DatabasePath) {
  $DatabasePath = Join-Path $root "server\data\reel_factory.db"
}
$DatabasePath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($DatabasePath)

if (-not (Test-Path -LiteralPath $DatabasePath)) {
  throw "DATABASE_PATH not found: $DatabasePath"
}

if (-not $BackupDir) {
  $BackupDir = Join-Path (Split-Path -Parent $DatabasePath) "backups"
}
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$base = [IO.Path]::GetFileNameWithoutExtension($DatabasePath)
$dest = Join-Path $BackupDir "${base}-$stamp.db"

# Copy main DB; also copy WAL/SHM sidecars when present (best-effort consistency).
Copy-Item -LiteralPath $DatabasePath -Destination $dest -Force
foreach ($side in @("-wal", "-shm", "-journal")) {
  $sidePath = "$DatabasePath$side"
  if (Test-Path -LiteralPath $sidePath) {
    Copy-Item -LiteralPath $sidePath -Destination "$dest$side" -Force
  }
}

Write-Host "[OK] backup written: $dest"
Write-Output $dest
