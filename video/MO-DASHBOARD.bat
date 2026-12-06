@echo off
setlocal EnableExtensions
title AI Reel Factory - MO Dashboard
REM All-in-one local start (API + dashboard). Matches live restart:
REM   API  bind 0.0.0.0:3000 (tsx). Health via LAN -- NOT 127.0.0.1:3000 when Cursor owns loopback :3000/:3001.
REM   FE   http://127.0.0.1:3002/ with BACKEND_URL=http://LAN_IP:3000
REM Helpers: MO-SERVER.bat (API only), MO-FE.bat (dashboard only), MO-env.bat (shared env).

call "%~dp0MO-env.bat"

echo.
echo ========================================
echo  AI Reel Factory - all-in-one
echo  FE: %FE_URL%
echo  BE bind: 0.0.0.0:%BE_PORT%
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
if not defined BACKEND_API_TOKEN (
  echo [ERROR] Missing/empty token file:
  echo   %TOKEN_FILE%
  pause
  exit /b 1
)

if exist "%FREELLM_KEY_FILE%" (echo [OK] FreeLLM key file found) else (echo [..] No FreeLLM key file - continuing free_only)
if exist "%PIXABAY_KEY_FILE%" (echo [OK] Pixabay key file found) else (echo [..] No Pixabay key file)
if exist "%PEXELS_KEY_FILE%" (echo [OK] Pexels key file found) else (echo [..] No Pexels key file)
if exist "%PROMPTS_CHAT_KEY_FILE%" (echo [OK] prompts.chat MCP key file found) else (echo [..] No prompts.chat MCP key file)

REM Prefer LAN health when loopback is dead/Cursor -- avoid pointing FE at 127.0.0.1:3000.
call :health_ok "%BE_LOCAL%"
if not errorlevel 1 goto BE_READY

echo [..] Backend not healthy on %BE_LOCAL%
if not defined BE_LAN goto START_BE
call :health_ok "%BE_LAN%"
if not errorlevel 1 (
  echo [WARN] Cursor holds 127.0.0.1:%BE_PORT% - BE already OK on LAN
  set "BE_URL=%BE_LAN%"
  set "FORCE_FE_RESTART=1"
  goto BE_READY
)

:START_BE
echo [..] Starting backend on 0.0.0.0:%BE_PORT% ...
start "AI-Reel-BE" /D "%SERVER%" cmd /k "set PATH=C:\Program Files\nodejs;%%PATH%%&& set DATABASE_PATH=%DB%&& set COST_MODE=%COST_MODE%&& set AUTO_SEED_DEMO=%AUTO_SEED_DEMO%&& set AUTH_REQUIRED=%AUTH_REQUIRED%&& set CORS_ORIGIN=%CORS_ORIGIN%&& set JWT_SECRET=%JWT_SECRET%&& set ENCRYPTION_KEY=%ENCRYPTION_KEY%&& set FREELLM_BASE_URL=%FREELLM_BASE_URL%&& set FREELLM_API_KEY=%FREELLM_API_KEY%&& set PIXABAY_API_KEY=%PIXABAY_API_KEY%&& set PEXELS_API_KEY=%PEXELS_API_KEY%&& set PROMPTS_API_KEY=%PROMPTS_API_KEY%&& set PROVIDER_MODE=%PROVIDER_MODE%&& set LLM_PROVIDER=%LLM_PROVIDER%&& set PORT=%BE_PORT%&& set HOST=0.0.0.0&& npx --yes tsx src/index.ts"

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
echo [ERROR] Backend /health not ready. See window AI-Reel-BE.
pause
exit /b 1

:BE_READY
echo [OK] Backend healthy: %BE_URL%/health
set "BACKEND_URL=%BE_URL%"
if defined BE_LAN set "BACKEND_LAN_URL=%BE_LAN%"

if "%FORCE_FE_RESTART%"=="1" goto START_FE
call :fe_ok
if not errorlevel 1 goto FE_READY

:START_FE
echo [..] Starting dashboard %FE_URL% BACKEND_URL=%BACKEND_URL%
start "AI-Reel-FE" /D "%DASH%" cmd /k "set PATH=C:\Program Files\nodejs;%%PATH%%&& set BACKEND_API_TOKEN=%BACKEND_API_TOKEN%&& set BACKEND_URL=%BACKEND_URL%&& set BACKEND_LAN_URL=%BACKEND_LAN_URL%&& set LAN_IP=%LAN_IP%&& npm run dev -- -p %FE_PORT% -H %FE_HOST%"

set /a N=0
:WAIT_FE
call :sleep2
call :fe_ok
if not errorlevel 1 goto FE_READY
set /a N+=1
if %N% LSS 45 goto WAIT_FE
echo [ERROR] Dashboard not ready. See window AI-Reel-FE.
pause
exit /b 1

:FE_READY
echo [OK] Opening %FE_URL%
start "" "%FE_URL%"
echo Jobs: %FE_URL%/jobs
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