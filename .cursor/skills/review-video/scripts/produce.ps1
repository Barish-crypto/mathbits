param(
  [Parameter(Mandatory = $true)][string]$Topic,
  [int]$Duration = 15
)
# Run from C:/Project/video/server with the backend up. The topic goes through M301_TOPIC
# because npx.cmd -> cmd.exe re-encodes Vietnamese argv.
$ErrorActionPreference = "Continue"
$env:M301_TOPIC = $Topic
$log = "data/produce_last.log"
npx tsx scripts/m301ProduceViaApi.ts x $Duration *> $log
$lines = Get-Content $log -Encoding utf8
$accepted = $lines | Where-Object { $_ -match '"phase":"accepted"' } | Select-Object -First 1
$accepted
if ($accepted -match '"http":409') { "BLOCKED: daily quota reached - ask the user; do not raise it yourself."; exit 2 }
$jobMatch = [regex]::Match(($lines -join "`n"), '"jobId":\s*"(job-free-\d+)"')
if (-not $jobMatch.Success) { "No jobId; see $log"; exit 1 }
$job = $jobMatch.Groups[1].Value
$manifest = "outputs/free/$job/manifest.json"
if (Test-Path $manifest) {
  $m = Get-Content $manifest -Raw -Encoding utf8 | ConvertFrom-Json
  if ($m.topic -ne $Topic) { "NOTE: topic redirected to '$($m.topic)' (too close to a prior production) - reword for comparisons." }
}
$lines | Select-Object -Last 25
"job=$job"
