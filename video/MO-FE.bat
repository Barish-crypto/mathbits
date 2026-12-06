@echo off
setlocal EnableExtensions
title AI Reel Factory - Dashboard FE
REM Starts Next dashboard on 127.0.0.1:3002 with BACKEND_URL at the reachable API.
REM If Cursor owns 127.0.0.1:3000, BACKEND_URL uses detected LAN IP (same as MO-DASHBOARD).

call "%~dp0MO-env.bat"

echo.
echo ========================================
echo  AI Reel Factory - dashboard only
echo  FE: %FE_URL%
echo  BE probe loopback: %BE_LOCAL%/health
if defined BE_LAN echo  BE probe LAN: %BE_LAN%/health
echo ========================================
echo.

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

REM Resolve reachable API -- prefer LAN when loopback is Cursor/dead.
call :health_ok "%BE_LOCAL%"
if not errorlevel 1 (
  set "BE_URL=%BE_LOCAL%"
  goto HAVE_BE
)
if defined BE_LAN (
  call :health_ok "%BE_LAN%"
  if not errorlevel 1 (
    echo [WARN] Cursor holds 127.0.0.1:%BE_PORT% - using LAN BACKEND_URL
    set "BE_URL=%BE_LAN%"
    goto HAVE_BE
  )
)
echo [ERROR] API /health not reachable on loopback or LAN.
echo   Start API first: double-click MO-SERVER.bat  (or MO-DASHBOARD.bat)
if defined BE_LAN echo   Expected LAN: %BE_LAN%/health
pause
exit /b 1

:HAVE_BE
set "BACKEND_URL=%BE_URL%"
if defined BE_LAN set "BACKEND_LAN_URL=%BE_LAN%"
echo [OK] Backend healthy: %BACKEND_URL%/health

call :fe_ok
if not errorlevel 1 goto FE_READY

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