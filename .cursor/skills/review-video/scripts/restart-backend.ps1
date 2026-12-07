# Restart the local backend on port 3000 with the free-only env. Reads API keys from
# server/data/.*_api_key files into env vars and never prints them.
$ErrorActionPreference = "Continue"
$server = "C:\Project\video\server"
$data = Join-Path $server "data"

$conn = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($conn) {
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$($conn.OwningProcess)"
  if ($proc) {
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
    if ($proc.ParentProcessId) { Stop-Process -Id $proc.ParentProcessId -Force -ErrorAction SilentlyContinue }
  }
  Start-Sleep -Seconds 2
}

$env:HOST = "0.0.0.0"
$env:PORT = "3000"
$env:AUTO_SEED_DEMO = "false"
$env:AUTH_REQUIRED = "true"
$env:COST_MODE = "free_only"
$env:CORS_ORIGIN = "http://127.0.0.1:3002"
$env:DATABASE_PATH = Join-Path $data "reel_factory.db"
$env:JWT_SECRET = "local-nightly-jwt-secret-ai-reel-2026"
$env:ENCRYPTION_KEY = "cd" * 32
$env:FREELLM_BASE_URL = "http://127.0.0.1:31415/v1"
$env:PROVIDER_MODE = "real"
$env:LLM_PROVIDER = "real"
$keys = @{
  FREELLM_API_KEY      = ".freellm_api_key"
  PIXABAY_API_KEY      = ".pixabay_api_key"
  PEXELS_API_KEY       = ".pexels_api_key"
  PROMPTS_CHAT_MCP_KEY = ".prompts_chat_mcp_key"
}
foreach ($name in $keys.Keys) {
  $f = Join-Path $data $keys[$name]
  if (Test-Path $f) { Set-Item -Path "env:$name" -Value ((Get-Content $f -Raw).Trim()) }
}

$log = Join-Path $data "backend_m301.log"
Start-Process -WindowStyle Hidden -WorkingDirectory $server cmd.exe -ArgumentList '/c', "npm.cmd exec tsx src/index.ts > `"$log`" 2>&1"
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Seconds 2
  try {
    $h = Invoke-RestMethod -Uri "http://127.0.0.1:3000/health" -TimeoutSec 3
    "health: $($h.status)  (log: $log)"
    exit 0
  } catch {}
}
"backend did not become healthy; see $log"
exit 1
