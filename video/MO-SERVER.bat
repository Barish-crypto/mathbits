@echo off
setlocal EnableExtensions
title AI Reel Factory - API server
REM Starts tsx API on 0.0.0.0:3000.
REM Health: prefer LAN http://LAN_IP:3000/health -- Cursor often owns 127.0.0.1:3000/:3001.

call "%~dp0MO-env.bat"

echo.
echo ========================================
echo  AI Reel Factory - API only
echo  Bind: 0.0.0.0:%BE_PORT%
echo  Loopback health: %BE_LOCAL%/health  (may fail if Cursor holds :%BE_PORT%)
if defined BE_LAN echo  LAN health: %BE_LAN%/health
echo ========================================
echo.

if not exist "%SERVER%\src\index.ts" (
  echo [ERROR] Missing server: %SERVER%
  pause
  exit /b 1
)

call :health_ok "%BE_LOCAL%"
if not errorlevel 1 (
  echo [OK] Already healthy on loopback: %BE_LOCAL%/health
  exit /b 0
)

if defined BE_LAN (
  call :health_ok "%BE_LAN%"
  if not errorlevel 1 (
    echo [OK] Already healthy on LAN: %BE_LAN%/health
    echo [WARN] Cursor likely holds 127.0.0.1:%BE_PORT% -- use LAN URL for clients
    exit /b 0
  )
)

if exist "%FREELLM_KEY_FILE%" (echo [OK] FreeLLM key file found) else (echo [..] No FreeLLM key file)
if exist "%PIXABAY_KEY_FILE%" (echo [OK] Pixabay key file found) else (echo [..] No Pixabay key file)
if exist "%PEXELS_KEY_FILE%" (echo [OK] Pexels key file found) else (echo [..] No Pexels key file)
if exist "%PROMPTS_CHAT_KEY_FILE%" (echo [OK] prompts.chat MCP key file found) else (echo [..] No prompts.chat MCP key file)

echo [..] Starting backend on 0.0.0.0:%BE_PORT% ...
start "AI-Reel-BE" /D "%SERVER%" cmd /k "set PATH=C:\Program Files\nodejs;%%PATH%%&& set DATABASE_PATH=%DB%&& set COST_MODE=%COST_MODE%&& set AUTO_SEED_DEMO=%AUTO_SEED_DEMO%&& set AUTH_REQUIRED=%AUTH_REQUIRED%&& set CORS_ORIGIN=%CORS_ORIGIN%&& set JWT_SECRET=%JWT_SECRET%&& set ENCRYPTION_KEY=%ENCRYPTION_KEY%&& set FREELLM_BASE_URL=%FREELLM_BASE_URL%&& set FREELLM_API_KEY=%FREELLM_API_KEY%&& set PIXABAY_API_KEY=%PIXABAY_API_KEY%&& set PEXELS_API_KEY=%PEXELS_API_KEY%&& set PROMPTS_API_KEY=%PROMPTS_API_KEY%&& set PROVIDER_MODE=%PROVIDER_MODE%&& set LLM_PROVIDER=%LLM_PROVIDER%&& set PORT=%BE_PORT%&& set HOST=0.0.0.0&& npx --yes tsx src/index.ts"

set /a N=0
:WAIT_BE
call :sleep2
if defined BE_LAN (
  call :health_ok "%BE_LAN%"
  if not errorlevel 1 (
    echo [OK] Backend healthy: %BE_LAN%/health
    echo [WARN] Prefer LAN health -- Cursor often owns 127.0.0.1:%BE_PORT%
    exit /b 0
  )
)
call :health_ok "%BE_LOCAL%"
if not errorlevel 1 (
  echo [OK] Backend healthy: %BE_LOCAL%/health
  exit /b 0
)
set /a N+=1
if %N% LSS 45 goto WAIT_BE
echo [ERROR] Backend /health not ready. See window AI-Reel-BE.
pause
exit /b 1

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