@echo off
REM Shared env for MO-SERVER / MO-FE / MO-DASHBOARD (no setlocal so vars persist to caller).
REM Working local layout (Cursor often owns loopback :3000/:3001):
REM   API  HOST=0.0.0.0 PORT=3000  -> health via LAN http://LAN_IP:3000/health
REM   FE   http://127.0.0.1:3002/  with BACKEND_URL=http://LAN_IP:3000
REM Do not hardcode LAN IP -- detected below.

set "PATH=C:\Program Files\nodejs;%PATH%"
set "ROOT=C:\Project\video"
set "DASH=%ROOT%\dashboard"
set "SERVER=%ROOT%\server"
set "TOKEN_FILE=%SERVER%\data\.nightly_api_token"
set "FREELLM_KEY_FILE=%SERVER%\data\.freellm_api_key"
set "PIXABAY_KEY_FILE=%SERVER%\data\.pixabay_api_key"
set "PEXELS_KEY_FILE=%SERVER%\data\.pexels_api_key"
set "PROMPTS_CHAT_KEY_FILE=%SERVER%\data\.prompts_chat_mcp_key"
set "DB=%SERVER%\data\reel_factory.db"

set "FE_PORT=3002"
set "BE_PORT=3000"
set "FE_HOST=127.0.0.1"
set "FE_URL=http://127.0.0.1:%FE_PORT%"
set "BE_LOCAL=http://127.0.0.1:%BE_PORT%"
set "BE_URL=%BE_LOCAL%"
set "FORCE_FE_RESTART=0"

set "COST_MODE=free_only"
set "AUTO_SEED_DEMO=false"
set "AUTH_REQUIRED=true"
set "CORS_ORIGIN=http://127.0.0.1:3002"
set "JWT_SECRET=local-nightly-jwt-secret-ai-reel-2026"
set "ENCRYPTION_KEY=cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd"
set "FREELLM_BASE_URL=http://127.0.0.1:31415/v1"
set "PROVIDER_MODE=real"
set "LLM_PROVIDER=real"

set "LAN_IP="
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -like '192.168.*' } | Select-Object -First 1 -ExpandProperty IPAddress)"`) do set "LAN_IP=%%I"
if defined LAN_IP (
  set "BE_LAN=http://%LAN_IP%:%BE_PORT%"
) else (
  set "BE_LAN="
)

set "FREELLM_API_KEY="
if exist "%FREELLM_KEY_FILE%" set /p FREELLM_API_KEY=<"%FREELLM_KEY_FILE%"

set "PIXABAY_API_KEY="
if exist "%PIXABAY_KEY_FILE%" set /p PIXABAY_API_KEY=<"%PIXABAY_KEY_FILE%"

set "PEXELS_API_KEY="
if exist "%PEXELS_KEY_FILE%" set /p PEXELS_API_KEY=<"%PEXELS_KEY_FILE%"

set "PROMPTS_API_KEY="
if exist "%PROMPTS_CHAT_KEY_FILE%" set /p PROMPTS_API_KEY=<"%PROMPTS_CHAT_KEY_FILE%"

set "BACKEND_API_TOKEN="
if exist "%TOKEN_FILE%" set /p BACKEND_API_TOKEN=<"%TOKEN_FILE%"