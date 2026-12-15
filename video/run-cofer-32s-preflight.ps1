# Chạy gói COFER 32s/5 cảnh qua MathBits CREATE trên máy local, có preflight.
# Cần: branch ghi-issue3-voice-brand @ e2b051cd, backend MO-DASHBOARD.bat đang chạy,
# file cofer-create-payload.json (bản 32s) nằm cùng thư mục script.
$ErrorActionPreference = "Stop"
$repo = "C:\Project"
$base = "http://127.0.0.1:3000"
$payloadPath = Join-Path $PSScriptRoot "cofer-create-payload.json"

# --- Preflight 1: đúng branch/head chưa (sai là render phí lượt) ---
$branch = (git -C $repo rev-parse --abbrev-ref HEAD).Trim()
$head = (git -C $repo rev-parse --short=8 HEAD).Trim()
Write-Host "Repo: branch=$branch head=$head"
if ($branch -ne "ghi-issue3-voice-brand") {
  throw "Chưa đúng code nghiệm thu issue #3. Chạy: git -C C:\Project fetch; git -C C:\Project checkout ghi-issue3-voice-brand  (đừng git add .), restart MO-DASHBOARD.bat, rồi chạy lại script này."
}

# --- Preflight 2: payload đúng bản 32s/5 cảnh chưa ---
if (-not (Test-Path $payloadPath)) { throw "Không thấy $payloadPath - để payload 32s cùng thư mục với script." }
$payload = Get-Content $payloadPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($payload.durationTargetSec -ne 32 -or $payload.sceneCount -ne 5) {
  throw "Payload không phải bản 32s/5 cảnh (durationTargetSec=$($payload.durationTargetSec), sceneCount=$($payload.sceneCount)). Tải lại payload Barish gửi lúc 17:28."
}
Write-Host "Payload: 32s/5 cảnh OK, audioMode=$($payload.audioMode)"

# --- Preflight 3: máy có voice SAPI vi-VN không (edge-tts fail thì đây là fallback) ---
try {
  Add-Type -AssemblyName System.Speech
  $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $voices = $synth.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo }
  $viVoices = $voices | Where-Object { $_.Culture.Name -eq "vi-VN" }
  if ($viVoices) {
    Write-Host "SAPI vi-VN: $($viVoices.Name -join ', ')"
  } else {
    Write-Warning "Máy chưa có voice SAPI vi-VN. Nếu edge-tts vẫn bị chặn, job sẽ fail giọng. Cài tại Settings > Time & language > Speech > Add voices (Vietnamese), hoặc cứ chạy để xem edge-tts sau bản sửa resolver có qua không."
  }
  $synth.Dispose()
} catch {
  Write-Warning "Không kiểm tra được SAPI voices: $($_.Exception.Message)"
}

# --- Token + health (MO-DASHBOARD bind 0.0.0.0 nên demo mint tự tắt 403) ---
$tokenFile = "C:\Project\video\server\data\.nightly_api_token"
if (-not (Test-Path $tokenFile)) { throw "Không thấy token file $tokenFile - chạy MO-DASHBOARD.bat trước." }
$token = (Get-Content $tokenFile -Raw).Trim()
if (-not $token) { throw "Token file rỗng - chạy lại MO-DASHBOARD.bat." }
try {
  $null = Invoke-RestMethod -Method Get -Uri "$base/health" -TimeoutSec 3
} catch {
  $lanIp = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -like "192.168.*" } | Select-Object -First 1 -ExpandProperty IPAddress
  if ($lanIp) { $base = "http://$lanIp`:3000"; Write-Host "Loopback không đáp, dùng LAN: $base" }
}

# --- Version handshake: backend dang chay phai dung git HEAD local ---
$gitHead = (git -C C:\Project rev-parse HEAD).Trim()
try {
  $health = Invoke-RestMethod -Method Get -Uri "$base/health" -TimeoutSec 5
} catch {
  throw "Khong goi duoc $base/health - backend chua chay? Chay MO-DASHBOARD.bat roi thu lai. ($($_.Exception.Message))"
}
$running = $health.codeVersion
Write-Host "Backend: codeVersion=$running branch=$($health.codeBranch) startedAt=$($health.startedAt)"
Write-Host "Git HEAD local: $gitHead"
if (-not $running) {
  throw "Backend khong bao codeVersion - day la process CODE CU giu cong 3000. Dong cua so MathBits-BE/FE, chay lai MO-DASHBOARD.bat, roi chay lai script. KHONG render."
}
if ($running -ne $gitHead) {
  throw "Backend dang chay code khac git HEAD (running=$running, HEAD=$gitHead) - process cu chua restart sau checkout. Dong cua so MathBits-BE/FE, chay lai MO-DASHBOARD.bat, roi chay lai script. KHONG render."
}
Write-Host "Version handshake OK: backend dung code HEAD."

$headers = @{ Authorization = "Bearer $token"; "Idempotency-Key" = "cofer32-" + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() }

# --- CREATE + canh job ---
$body = Get-Content $payloadPath -Raw -Encoding UTF8
$created = Invoke-RestMethod -Method Post -Uri "$base/api/v1/autonomous-creator/create" -Headers $headers -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($body))
$data = if ($created.data) { $created.data } else { $created }
$job = if ($data.job) { $data.job } else { $data }
$jobId = $job.jobId
Write-Host "Job: $jobId  state=$($job.state)"

while ($true) {
  Start-Sleep -Seconds 15
  $resp = Invoke-RestMethod -Method Get -Uri "$base/api/v1/autonomous-creator/jobs/$jobId" -Headers $headers
  $job = if ($resp.data) { $resp.data } else { $resp }
  Write-Host "$(Get-Date -Format HH:mm:ss)  $($job.state)  outcome=$($job.outcome)"
  if ($job.state -in @("COMPLETED","FAILED","CANCELLED","AWAITING_CLARIFICATION")) { break }
}

Write-Host ""
Write-Host "=== KẾT QUẢ ==="
Write-Host "state=$($job.state) outcome=$($job.outcome)"
if ($job.qaReports -and $job.qaReports.Count -gt 0) {
  $qa = $job.qaReports[-1]
  Write-Host "QA score=$($qa.overallScore) decision=$($qa.decision)"
  $qa.issues | ForEach-Object { Write-Host " - [$($_.severity)] $($_.code): $($_.message)" }
}
if ($job.error) { Write-Host "error: $($job.error.code) - $($job.error.message)" }
$job.warnings | ForEach-Object { Write-Host "warning: $_" }
$job.artifacts | ForEach-Object { Write-Host "artifact: $($_.fileName) $($_.bytes) bytes" }

# In riêng các dòng liên quan giọng để Barish xác nhận voiceUsed/fallback.
Write-Host ""
Write-Host "=== GIỌNG (voiceUsed/fallback) ==="
$jobJson = $job | ConvertTo-Json -Depth 12
$voiceLines = $jobJson -split "`n" | Where-Object { $_ -match "voiceUsed|fallbackReason|EDGE_TTS|SAPI|audioMode" }
if ($voiceLines) { $voiceLines | ForEach-Object { Write-Host $_.Trim() } }
else { Write-Host "(job JSON không có trường voiceUsed/fallbackReason - gửi Barish toàn bộ output)" }

Write-Host ""
Write-Host "Gửi Barish toàn bộ output trên + file MP4 trong dashboard Jobs."
