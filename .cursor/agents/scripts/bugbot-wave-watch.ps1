# Watcher for the bugbot-wave subagent. Prints one wake line per event:
#   AGENT_LOOP_WAKE_bugbot {"reason":"wave","head":"<sha>"}        new commit (checked every 30s)
#   AGENT_LOOP_WAKE_bugbot {"reason":"tick","signature":"<hash>"}   uncommitted video/.cursor changes
# Only video/ and .cursor/ are considered; trade/ is never inspected.
#
# TickSec=0 disables the uncommitted timer (commit/wave only).
param(
  [string]$Repo = "C:/Project",
  [int]$PollSec = 30,
  # 0 = commit/wave only (no 10-minute uncommitted reviews while coding).
  [int]$TickSec = 0
)
$ErrorActionPreference = "Continue"
$stateDir = Join-Path $Repo ".git/bugbot-wave"
New-Item -ItemType Directory -Force -Path $stateDir | Out-Null

function DirtySignature {
  $diff = git -C $Repo diff HEAD -- video .cursor 2>$null | Out-String
  $untracked = git -C $Repo ls-files --others --exclude-standard -- video/server/src video/server/scripts video/web .cursor 2>$null | Out-String
  if (-not ($diff.Trim() -or $untracked.Trim())) { return "" }
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($diff + $untracked)
  $sha = [System.Security.Cryptography.SHA1]::Create()
  return ([System.BitConverter]::ToString($sha.ComputeHash($bytes)) -replace "-", "").Substring(0, 12)
}

$lastHead = (git -C $Repo rev-parse HEAD).Trim()
$lastSig = DirtySignature
$elapsed = 0
Write-Output "bugbot-wave watcher started head=$lastHead poll=${PollSec}s tick=${TickSec}s"
while ($true) {
  Start-Sleep -Seconds $PollSec
  $elapsed += $PollSec
  $head = (git -C $Repo rev-parse HEAD 2>$null).Trim()
  if ($head -and $head -ne $lastHead) {
    Write-Output ('AGENT_LOOP_WAKE_bugbot {"reason":"wave","head":"' + $head + '","prev":"' + $lastHead + '"}')
    $lastHead = $head
    $lastSig = DirtySignature
    $elapsed = 0
    continue
  }
  if ($TickSec -le 0) { continue }
  if ($elapsed -ge $TickSec) {
    $elapsed = 0
    $sig = DirtySignature
    if ($sig -and $sig -ne $lastSig) {
      Write-Output ('AGENT_LOOP_WAKE_bugbot {"reason":"tick","signature":"' + $sig + '"}')
    }
    $lastSig = $sig
  }
}
