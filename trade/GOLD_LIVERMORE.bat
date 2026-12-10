@echo off
setlocal
title DOW LIVERMORE XAU
pushd "%~dp0"

set "MT5=C:\Program Files\MetaTrader 5"
set "TERM=%APPDATA%\MetaQuotes\Terminal\D0E8209F77C8CF37AD8BF550E51FF075"
set "EXPERT=DOW_LIVERMORE_XAU"

echo ============================================================
echo   DOW LIVERMORE XAU   single-click launcher (DEMO)
echo   Chart: XAUUSD H1   Risk: 3%% equity, News Guard ON
echo   News calendar has known events only. Top it up before live trading.
echo ============================================================
echo.

echo [1/4] checking MetaTrader...
if not exist "%MT5%\terminal64.exe" (
  echo   ERROR: MetaTrader not found at %MT5%
  pause
  goto END
)
if not exist "%TERM%\MQL5\Experts" mkdir "%TERM%\MQL5\Experts"
if not exist "%TERM%\MQL5\Files" mkdir "%TERM%\MQL5\Files"

echo [2/4] compiling %EXPERT%.mq5 ...
if not exist "%EXPERT%.mq5" (
  echo   ERROR: %EXPERT%.mq5 missing next to this file
  pause
  goto END
)
"%MT5%\MetaEditor64.exe" /compile:"%CD%\%EXPERT%.mq5" /log:"%CD%\compile_dow_livermore.log" >nul 2>&1
ping -n 7 127.0.0.1 >nul
powershell -NoProfile -Command "$t = Get-Content -LiteralPath 'compile_dow_livermore.log' -Encoding Unicode -Raw; if ($t -notmatch 'Result: 0 errors') { exit 1 }"
if errorlevel 1 (
  echo   ERROR: compile failed. See compile_dow_livermore.log
  pause
  goto END
)
if not exist "%EXPERT%.ex5" (
  echo   ERROR: %EXPERT%.ex5 was not produced
  pause
  goto END
)
echo   ok

echo [3/4] installing expert and news file...
copy /y "%EXPERT%.ex5" "%TERM%\MQL5\Experts\%EXPERT%.ex5" >nul
copy /y "%EXPERT%.mq5" "%TERM%\MQL5\Experts\%EXPERT%.mq5" >nul
if exist "news_blackout.csv" copy /y "news_blackout.csv" "%TERM%\MQL5\Files\news_blackout.csv" >nul
python build\system_check.py
echo   ok

echo [4/4] launching MetaTrader...
> "%CD%\startup_livermore.ini" echo [StartUp]
>>"%CD%\startup_livermore.ini" echo Expert=%EXPERT%
>>"%CD%\startup_livermore.ini" echo Symbol=XAUUSD
>>"%CD%\startup_livermore.ini" echo Period=H1
taskkill /f /im terminal64.exe >nul 2>&1
ping -n 3 127.0.0.1 >nul
start "" "%MT5%\terminal64.exe" /config:"%CD%\startup_livermore.ini"
echo.
echo   Chart: XAUUSD H1
echo   Log:   %TERM%\MQL5\Files\DOW_LIVERMORE_XAU_status.log
echo.
pause

:END
popd
endlocal
exit /b 0
