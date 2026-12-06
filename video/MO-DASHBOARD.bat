@echo off
setlocal
title AI Reel Dashboard
set "PATH=C:\Program Files\nodejs;%PATH%"
set "ROOT=C:\Project\video"
set "DASH=%ROOT%\dashboard"
set "SERVER=%ROOT%\server"
set "TOKEN_FILE=%SERVER%\data\.nightly_api_token"
set "PORT=3001"
set "BE_PORT=3000"
set "LAN=172.24.128.1"
set "FE_URL=http://%LAN%:%PORT%"
set "BE_URL=http://%LAN%:%BE_PORT%"

echo.
echo ========================================
echo  AI Reel Factory - Dashboard
echo  FE: %FE_URL%
echo  BE: %BE_URL%/health
echo  Use LAN URL - not localhost
echo ========================================
echo.

if not exist "%TOKEN_FILE%" (
  echo [ERROR] Missing token file
  echo %TOKEN_FILE%
  pause
  exit /b 1
)

set /p BACKEND_API_TOKEN=<"%TOKEN_FILE%"
set "BACKEND_URL=%BE_URL%"

curl.exe -s -o NUL -w "%%{http_code}" --max-time 3 "%BE_URL%/health" > "%TEMP%\reel_be.txt" 2>nul
set /p BE_CODE=<"%TEMP%\reel_be.txt"
if "%BE_CODE%" == "200" goto CHECK_FE
echo [..] Starting backend ...
start "AI-Reel-BE" /D "%SERVER%" cmd /k "set PATH=C:\Program Files\nodejs;%%PATH%%&& set DATABASE_PATH=%SERVER%\data\reel_factory.db&& set COST_MODE=free_only&& set AUTH_REQUIRED=true&& npx tsx src/index.ts"
timeout /t 5 /nobreak >nul

:CHECK_FE
curl.exe -s -o NUL -w "%%{http_code}" --max-time 3 "%FE_URL%/" > "%TEMP%\reel_fe.txt" 2>nul
set /p FE_CODE=<"%TEMP%\reel_fe.txt"
if "%FE_CODE%" == "200" goto OPEN_BROWSER
echo [..] Starting dashboard ...
start "AI-Reel-FE" /D "%DASH%" cmd /k "set PATH=C:\Program Files\nodejs;%%PATH%%&& set BACKEND_API_TOKEN=%BACKEND_API_TOKEN%&& set BACKEND_URL=%BE_URL%&& npm run dev -- -p %PORT% -H 0.0.0.0"
set /a N=0

:WAIT_FE
timeout /t 2 /nobreak >nul
curl.exe -s -o NUL -w "%%{http_code}" --max-time 3 "%FE_URL%/" > "%TEMP%\reel_fe.txt" 2>nul
set /p FE_CODE=<"%TEMP%\reel_fe.txt"
if "%FE_CODE%" == "200" goto OPEN_BROWSER
set /a N+=1
if %N% LSS 30 goto WAIT_FE
echo [ERROR] Dashboard not ready. See window AI-Reel-FE.
pause
exit /b 1

:OPEN_BROWSER
echo [OK] Opening %FE_URL%
start "" "%FE_URL%"
echo Jobs: %FE_URL%/jobs
timeout /t 4 >nul
exit /b 0