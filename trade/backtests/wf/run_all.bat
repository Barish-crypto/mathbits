@echo off
setlocal
title GSV2 walk-forward - hour filter A/B
set "MT5=C:\Program Files\MetaTrader 5\terminal64.exe"
set "TERM=%APPDATA%\MetaQuotes\Terminal\D0E8209F77C8CF37AD8BF550E51FF075"
set "HERE=%~dp0"
set "PROJ=%~dp0..\.."
set "OUT=%~dp0..\reports"

if not exist "%MT5%" (
  echo ERROR: MetaTrader not found at %MT5%
  pause
  exit /b 1
)
if not exist "%OUT%" mkdir "%OUT%"

echo Closing any running terminal...
taskkill /f /im terminal64.exe >nul 2>&1
ping -n 3 127.0.0.1 >nul

rem Keep startup.ini out of the way. If the terminal ignores /config it would
rem otherwise attach the EA to a live chart instead of running the tester.
if exist "%PROJ%\startup.ini" ren "%PROJ%\startup.ini" startup.ini.off

for %%F in ("%HERE%wf_*.ini") do (
  echo.
  echo === %%~nxF ===
  start /wait "" "%MT5%" /config:"%%~fF"
  ping -n 4 127.0.0.1 >nul
)

for %%F in ("%HERE%bs_*.ini") do (
  echo.
  echo === %%~nxF ===
  start /wait "" "%MT5%" /config:"%%~fF"
  ping -n 4 127.0.0.1 >nul
)

if exist "%PROJ%\startup.ini.off" ren "%PROJ%\startup.ini.off" startup.ini

echo.
echo Collecting reports...
copy /y "%TERM%\wf_*.htm" "%OUT%\" >nul 2>&1
copy /y "%TERM%\bs_*.htm" "%OUT%\" >nul 2>&1
dir /b "%OUT%\wf_*.htm" "%OUT%\bs_*.htm"

echo.
echo Done. Next:  python build\report_audit.py
pause
