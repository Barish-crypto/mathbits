param([Parameter(Mandatory = $true)][string]$Job)
# Run from C:/Project/video/server. Prints the evidence needed to review one produced job.
$ErrorActionPreference = "Stop"
$dir = Join-Path "outputs/free" $Job
if (-not (Test-Path $dir)) { throw "Job folder not found: $dir" }
function ReadJson($name) {
  $p = Join-Path $dir $name
  if (Test-Path $p) { return Get-Content $p -Raw -Encoding utf8 | ConvertFrom-Json }
  return $null
}

$m = ReadJson "manifest.json"
if ($m) {
  "== MANIFEST"
  "topic:   $($m.topic)"
  "engine:  $($m.renderEngine)  productionSuccess=$($m.productionSuccess)  voice=$($m.voiceDurationSec)s"
  "tts:     $($m.providersUsed.tts) / $($m.providersUsed.tts_voice)  voice_tempo=$($m.providersUsed.voice_tempo)"
  "script:  $($m.script)"
}

$w = ReadJson "words.json"
if ($w) { "== SPOKEN (words.json)"; ($w | ForEach-Object { if ($_.word) { $_.word } else { $_.text } }) -join " " }

$t = ReadJson "duration_trace.json"
if ($t) { "== DURATION TRACE"; $t | ConvertTo-Json -Compress }

$srt = Join-Path $dir "subs.srt"
if (Test-Path $srt) { "== SUBTITLES"; Get-Content $srt -Encoding utf8 }

$p = ReadJson "shot_plan.json"
if ($p) {
  "== SHOTS"
  foreach ($s in $p.shots) {
    "{0,-7} {1,-12} {2,5}s key={3} literal={4} refs={5} move={6} lastEase={7} | {8}" -f $s.shotId, $s.narrativePurpose, $s.durationSec,
      $s.visualConcept.key, $s.visualConcept.literal, ($s.continuityReferences -join ","), $s.cameraMovement,
      $s.camera.keyframes[-1].easing, $s.narrationSegment
  }
}

$q = ReadJson "cinematic_qa.json"
if ($q) {
  "== CINEMATIC QA passed=$($q.passed)"
  foreach ($f in $q.findings) { "{0} [{1}] {2} {3}" -f $f.id, $f.severity, $f.message, ($f.evidence | ConvertTo-Json -Compress) }
}
