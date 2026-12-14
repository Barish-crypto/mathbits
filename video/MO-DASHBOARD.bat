@echo off
setlocal EnableExtensions
title MathBits - MO Dashboard
REM One double-click all-in-one starter (API + dashboard). No split helpers.
REM MathBits stack: M8.11 Autonomous Creator -> 30fps Viral TikTok Motion Engine -> FFmpeg Full HD 1080p
REM   API  HOST=0.0.0.0 PORT=3000 (tsx). Health via LAN -- NOT 127.0.0.1:3000
REM        when Cursor owns loopback :3000/:3001.
REM   FE   http://127.0.0.1:3002/ with BACKEND_URL=http://LAN_IP:3000
REM LAN IP is detected (192.168.*) -- not hardcoded.
REM HOST=0.0.0.0 is explicit here: server default bind is loopback-only.
REM Demo mint auto-disables on non-loopback HOST; dashboard uses the token file.
REM Audio default: music_only (-14 LUFS epic tracks, no voice/TTS).

set "PATH=C:\Program Files\nodejs;%LOCALAPPDATA%\Microsoft\WindowsApps;%PATH%"
set "ROOT=C:\Project\video"
set "DASH=%ROOT%\dashboard"
set "SERVER=%ROOT%\server"
set "TOKEN_FILE=%SERVER%\data\.nightly_api_token"
set "FREELLM_KEY_FILE=%SERVER%\data\.freellm_api_key"
set "PIXABAY_KEY_FILE=%SERVER%\data\.pixabay_api_key"
set "PEXELS_KEY_FILE=%SERVER%\data\.pexels_api_key"
set "EPIDEMIC_KEY_FILE=%SERVER%\data\.epidemic_mcp_api_key"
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
set "TEACHER_LIVE=0"
set "FREE_AUDIO_MODE=music_only"
set "BRAND_NAME=MathBits"
set "M89_VIDEO_LOCALE=vi"
set "M89_DISABLE_VIRAL_ENGINE=0"
set "MAINTENANCE_MODE=0"
set "M18_OPS_ENABLED=0"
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

echo.
echo ========================================
echo  %BRAND_NAME% - M8.11 Autonomous Creator Studio (1080p 60fps)
echo  FE (Create Studio): %FE_URL%
echo  BE bind: 0.0.0.0:%BE_PORT%
echo  Brand: %BRAND_NAME% ^| Locale: %M89_VIDEO_LOCALE% ^| Audio: %FREE_AUDIO_MODE% (no voice)
echo  Maintenance Mode: %MAINTENANCE_MODE%
echo  BE loopback probe: %BE_LOCAL%/health  (Cursor may own :%BE_PORT%/:3001)
if defined BE_LAN (
  echo  BE LAN probe: %BE_LAN%/health
) else (
  echo  BE LAN probe: no 192.168.* IP detected
)
echo ========================================
echo.

if not exist "%SERVER%\src\index.ts" (
  echo [ERROR] Missing server: %SERVER%
  pause
  exit /b 1
)
if not exist "%DASH%\package.json" (
  echo [ERROR] Missing dashboard: %DASH%
  pause
  exit /b 1
)
if not exist "%TOKEN_FILE%" (
  echo [ERROR] Missing token file:
  echo   %TOKEN_FILE%
  pause
  exit /b 1
)

set /p BACKEND_API_TOKEN=<"%TOKEN_FILE%"
if not defined BACKEND_API_TOKEN (
  echo [ERROR] Token file empty
  pause
  exit /b 1
)

REM Verify local video toolchain (FFmpeg + Python Pillow/NumPy for 30fps Viral Motion Engine)
where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo [WARN] ffmpeg not found on PATH - video export will fail until ffmpeg is installed.
) else (
  echo [OK] FFmpeg ready
)

python -c "import PIL, numpy" >nul 2>nul
if errorlevel 1 (
  echo [WARN] Python PIL/numpy not detected - using FFmpeg lavfi fallback renderer
) else (
  echo [OK] Viral 30fps Motion Engine ready ^(Python + Pillow + NumPy^)
)

set "FREELLM_API_KEY="
if exist "%FREELLM_KEY_FILE%" (
  set /p FREELLM_API_KEY=<"%FREELLM_KEY_FILE%"
  echo [OK] FreeLLM key file found
) else (
  echo [..] No FreeLLM key file - continuing free_only
)

set "PIXABAY_API_KEY="
if exist "%PIXABAY_KEY_FILE%" (
  set /p PIXABAY_API_KEY=<"%PIXABAY_KEY_FILE%"
  echo [OK] Pixabay key file found
) else (
  echo [..] No Pixabay key file
)

set "PEXELS_API_KEY="
if exist "%PEXELS_KEY_FILE%" (
  set /p PEXELS_API_KEY=<"%PEXELS_KEY_FILE%"
  echo [OK] Pexels key file found
) else (
  echo [..] No Pexels key file
)

set "EPIDEMIC_SOUND_MCP_API_KEY="
if exist "%EPIDEMIC_KEY_FILE%" (
  set /p EPIDEMIC_SOUND_MCP_API_KEY=<"%EPIDEMIC_KEY_FILE%"
  echo [OK] Epidemic Sound MCP key file found
) else (
  echo [..] No Epidemic Sound MCP key file
)

set "PROMPTS_API_KEY="
if exist "%PROMPTS_CHAT_KEY_FILE%" (
  set /p PROMPTS_API_KEY=<"%PROMPTS_CHAT_KEY_FILE%"
  echo [OK] prompts.chat MCP key file found
) else (
  echo [..] No prompts.chat MCP key file
)

REM Cleanly stop previous MathBits BE/FE windows & node listeners (without killing Cursor)
:START_BE
echo [..] Stopping previous MathBits BE/FE windows and stale Node listeners on :%BE_PORT% / :%FE_PORT% ...
taskkill /FI "WINDOWTITLE eq MathBits-BE*" /T /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq MathBits-FE*" /T /F >nul 2>nul
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort %BE_PORT%,%FE_PORT% -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { $p = Get-Process -Id $_ -ErrorAction SilentlyContinue; if ($p -and $p.ProcessName -match '^(node|tsx|cmd)$') { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } }" >nul 2>nul
call :sleep2
echo [..] Starting %BRAND_NAME% backend on 0.0.0.0:%BE_PORT% (fresh tsx source) ...
start "MathBits-BE" /D "%SERVER%" cmd /k "set PATH=C:\Program Files\nodejs;%LOCALAPPDATA%\Microsoft\WindowsApps;%%PATH%%&& set DATABASE_PATH=%DB%&& set COST_MODE=%COST_MODE%&& set AUTO_SEED_DEMO=%AUTO_SEED_DEMO%&& set AUTH_REQUIRED=%AUTH_REQUIRED%&& set TEACHER_LIVE=%TEACHER_LIVE%&& set FREE_AUDIO_MODE=%FREE_AUDIO_MODE%&& set BRAND_NAME=%BRAND_NAME%&& set M89_VIDEO_LOCALE=%M89_VIDEO_LOCALE%&& set M89_DISABLE_VIRAL_ENGINE=%M89_DISABLE_VIRAL_ENGINE%&& set MAINTENANCE_MODE=%MAINTENANCE_MODE%&& set M18_OPS_ENABLED=%M18_OPS_ENABLED%&& set CORS_ORIGIN=%CORS_ORIGIN%&& set HOST=0.0.0.0&& set JWT_SECRET=%JWT_SECRET%&& set ENCRYPTION_KEY=%ENCRYPTION_KEY%&& set FREELLM_BASE_URL=%FREELLM_BASE_URL%&& set FREELLM_API_KEY=%FREELLM_API_KEY%&& set PIXABAY_API_KEY=%PIXABAY_API_KEY%&& set PEXELS_API_KEY=%PEXELS_API_KEY%&& set EPIDEMIC_SOUND_MCP_API_KEY=%EPIDEMIC_SOUND_MCP_API_KEY%&& set PROMPTS_API_KEY=%PROMPTS_API_KEY%&& set PROVIDER_MODE=%PROVIDER_MODE%&& set LLM_PROVIDER=%LLM_PROVIDER%&& set PORT=%BE_PORT%&& set HOST=0.0.0.0&& npx --yes tsx src/index.ts"

set /a N=0
:WAIT_BE
call :sleep2
REM Check LAN first after start -- loopback often stays owned by Cursor.
if defined BE_LAN (
  call :health_ok "%BE_LAN%"
  if not errorlevel 1 (
    echo [WARN] Cursor holds 127.0.0.1:%BE_PORT% - using LAN BACKEND_URL
    set "BE_URL=%BE_LAN%"
    set "FORCE_FE_RESTART=1"
    goto BE_READY
  )
)
call :health_ok "%BE_LOCAL%"
if not errorlevel 1 goto BE_READY
set /a N+=1
if %N% LSS 45 goto WAIT_BE
echo [ERROR] Backend /health not ready. See window MathBits-BE.
pause
exit /b 1

:BE_READY
REM If LAN health works, always point FE at LAN (Cursor-safe) even if loopback also answered.
if defined BE_LAN (
  call :health_ok "%BE_LAN%"
  if not errorlevel 1 (
    if /I not "%BE_URL%"=="%BE_LAN%" (
      echo [WARN] Prefer LAN BACKEND_URL over loopback - Cursor owns :%BE_PORT%/:3001
      set "FORCE_FE_RESTART=1"
    )
    set "BE_URL=%BE_LAN%"
  )
)
echo [OK] Backend healthy: %BE_URL%/health
set "BACKEND_URL=%BE_URL%"
if defined BE_LAN set "BACKEND_LAN_URL=%BE_LAN%"

:START_FE
echo [..] Ensuring FE port %FE_PORT% is free before fresh start ...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort %FE_PORT% -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { $p = Get-Process -Id $_ -ErrorAction SilentlyContinue; if ($p -and $p.ProcessName -match '^(node|tsx|cmd)$') { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } }" >nul 2>nul
call :sleep2
echo [..] Starting %BRAND_NAME% dashboard %FE_URL% BACKEND_URL=%BACKEND_URL%
REM next dev keeps site fresh without requiring next build.
start "MathBits-FE" /D "%DASH%" cmd /k "set PATH=C:\Program Files\nodejs;%%PATH%%&& set BRAND_NAME=%BRAND_NAME%&& set FREE_AUDIO_MODE=%FREE_AUDIO_MODE%&& set MAINTENANCE_MODE=%MAINTENANCE_MODE%&& set BACKEND_API_TOKEN=%BACKEND_API_TOKEN%&& set BACKEND_URL=%BACKEND_URL%&& set BACKEND_LAN_URL=%BACKEND_LAN_URL%&& set LAN_IP=%LAN_IP%&& npm run dev -- -p %FE_PORT% -H %FE_HOST%"

set /a N=0
:WAIT_FE
call :sleep2
call :fe_ok
if not errorlevel 1 goto FE_READY
set /a N+=1
if %N% LSS 60 goto WAIT_FE
echo [ERROR] Dashboard not ready. See window MathBits-FE.
pause
exit /b 1

:FE_READY
echo [OK] Mo M8.11 Create Studio: %FE_URL%
echo      Create Studio: %FE_URL%
echo      Direct route:  %FE_URL%/create
start "" "%FE_URL%"
call :sleep2
exit /b 0

:sleep2
ping -n 3 127.0.0.1 >nul
exit /b 0

:health_ok
set "U=%~1"
if "%U%"=="" exit /b 1
curl.exe -s -o "%TEMP%\reel_be_health.json" -w "%%{http_code}" --max-time 3 "%U%/health" > "%TEMP%\reel_be_code.txt" 2>nul
set /p HC=<"%TEMP%\reel_be_code.txt"
if not "%HC%"=="200" exit /b 1
findstr /i /c:"healthy" "%TEMP%\reel_be_health.json" >nul 2>nul
if errorlevel 1 exit /b 1
exit /b 0

:fe_ok
curl.exe -s -o NUL -w "%%{http_code}" --max-time 3 "%FE_URL%/" > "%TEMP%\reel_fe_code.txt" 2>nul
set /p FC=<"%TEMP%\reel_fe_code.txt"
if "%FC%"=="200" exit /b 0
exit /b 1
