@echo off
setlocal
title GOLD SCALPER
pushd "%~dp0"

set "MT5=C:\Program Files\MetaTrader 5"
set "TERM=%APPDATA%\MetaQuotes\Terminal\D0E8209F77C8CF37AD8BF550E51FF075"
set "EXPERT=GOLD_SCALPER_V2"
set "PRESET=GSV2_100.set"
set "PRESET_BASKET=GSV2_BASKET.set"
set "PRESET_SMOKE=GSV2_SMOKE.set"
set "PRESET_FAST=GSV2_FAST.set"
set "PRESET_PB=GSV2_PB_OFF.set"
if not "%~1"=="" set "PRESET=%~1"

echo ============================================================
echo   GOLD SCALPER   single-click launcher
echo   Capital: 100 USD; effective budget 3% equity = 3.00 USD
echo   Default: GSV2_100.set - single order, 5 USD nominal cap
echo   Basket:  GOLD_BASKET.bat or GOLD.bat GSV2_BASKET.set
echo   Smoke:   GOLD_SMOKE.bat - demo only, news guard OFF
echo   Fast:    GOLD_FAST.bat  - demo only, UNVALIDATED high-frequency
echo   PB off:  GOLD_PB.bat    - SAFE money, no extra pullback wait
echo   News calendar has known events only. Top it up before live trading.
echo ============================================================
echo.

echo [1/5] checking MetaTrader...
if not exist "%MT5%\terminal64.exe" (
  echo   ERROR: MetaTrader not found at %MT5%
  pause
  goto END
)
if not exist "%TERM%\MQL5\Experts" mkdir "%TERM%\MQL5\Experts"
if not exist "%TERM%\MQL5\Presets" mkdir "%TERM%\MQL5\Presets"
if not exist "%TERM%\MQL5\Files" mkdir "%TERM%\MQL5\Files"

echo [2/5] compiling %EXPERT%.mq5 ...
if not exist "%EXPERT%.mq5" (
  echo   ERROR: %EXPERT%.mq5 missing next to this file
  pause
  goto END
)
if not exist "Trade.mqh" (
  echo   ERROR: Trade.mqh missing next to this file
  pause
  goto END
)
"%MT5%\MetaEditor64.exe" /compile:"%CD%\%EXPERT%.mq5" /log:"%CD%\compile_gsv2.log" >nul 2>&1
ping -n 7 127.0.0.1 >nul
powershell -NoProfile -Command "$t = Get-Content -LiteralPath 'compile_gsv2.log' -Encoding Unicode -Raw; if ($t -notmatch 'Result: 0 errors') { exit 1 }"
if errorlevel 1 (
  echo   ERROR: compile failed. See compile_gsv2.log
  pause
  goto END
)
if not exist "%EXPERT%.ex5" (
  echo   ERROR: %EXPERT%.ex5 was not produced
  pause
  goto END
)
echo   ok

echo [3/5] installing expert and news file...
copy /y "%EXPERT%.ex5" "%TERM%\MQL5\Experts\%EXPERT%.ex5" >nul
if exist "news_blackout.csv" copy /y "news_blackout.csv" "%TERM%\MQL5\Files\news_blackout.csv" >nul
python build\system_check.py
echo   ok
echo   News calendar has known events only. Top it up before live trading.

echo [4/5] writing presets...
> "%TERM%\MQL5\Presets\GSV2_100.set" echo ; GOLD_SCALPER_V2 v6.35 - 100 USD account - SAFE profile
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo ; Single order. 5 USD nominal cap; the effective budget is 3%% of equity (3.00 USD at 100 USD).
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo ; DCA and fallback off. Daily profit is a pause ceiling, not an order to trade.
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo ; News calendar has known events only. Top it up before live trading.
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpRiskPercent=3.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpDailyMoneyHalt=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpContinuousDemo=false
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpDailyLossLimitUSD=9.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpDailyProfitTargetUSD=30.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpWeeklyLossLimitUSD=18.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMaxDrawdownPercent=15.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMaxTradesPerDay=5
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMaxConsecLosses=3
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMinRR=2.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpFlexibleTP=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpRunnerR=8.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpFallbackEntry=false
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMaxLossPerTradeUSD=5.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMaxStopPercent=10.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpDcaEnabled=false
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpDcaMaxAdds=0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpDcaStepAtr=0.5
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpFallbackCooldownMin=0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpSwingLookback=20
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpEMAFast=50
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpEMASlow=200
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpATRPeriod=14
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpATRMultiplier=1.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpBOSLookback=7
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpRetestLookback=6
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpRetestTolerancePts=15
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpConfirmBodyMin=0.25
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpFrameMode=1
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpSweepRequired=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpRetestRequired=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpAllowCounterTrend=false
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpFibEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpFibLookback=50
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpFastEntry=false
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpPullbackRequired=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpLivermoreMode=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMaxSpreadPoints=50
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMinTickVolume=30
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMinATRPoints=20
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMaxATRPoints=600
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpTradeWeekdaysOnly=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpStartHour=0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpEndHour=24
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpSkipHours=
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpNewsGuardEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpNewsBlackoutMin=30
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpNewsFile=news_blackout.csv
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpBreakEvenEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpBERtriggerR=1.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpBEBufferPoints=10
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpTrailingEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpTrailStartR=1.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpTrailStepR=0.05
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMagic=2026112702
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpComment=GSV2
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpLogFile=GOLD_SCALPER_V2.log
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpSelfMonitorEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpHealthCheckSec=15
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMaxDataLatencySec=30
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMinTicksPerMin=2
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMinFreeMarginUSD=5.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpMaxPriceJumpPct=2.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpRetryMaxAttempts=3
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpSafeModeRecoverSec=60
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpAllowRealAccount=false
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpBasketEnabled=false
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpBasketOrders=5
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpBasketLot=0.01
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpBasketLossPercent=15.0
>> "%TERM%\MQL5\Presets\GSV2_100.set" echo InpBasketProfitOverCost=0.20
> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo ; GOLD_SCALPER_V2 v6.35 - 100 USD account - BASKET profile
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo ; 5 orders of 0.01 lot. Basket stop is 15 percent of balance.
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo ; This is NOT the 3%% equity single-order budget. Use only if that loss is acceptable.
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo ; Fully guarded: risk halt, spread, ATR, session hours and news.
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpRiskPercent=3.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpDailyMoneyHalt=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpContinuousDemo=false
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpDailyLossLimitUSD=9.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpDailyProfitTargetUSD=30.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpWeeklyLossLimitUSD=18.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMaxDrawdownPercent=15.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMaxTradesPerDay=5
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMaxConsecLosses=3
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMinRR=2.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpFlexibleTP=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpRunnerR=8.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpFallbackEntry=false
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMaxLossPerTradeUSD=5.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMaxStopPercent=10.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpDcaEnabled=false
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpDcaMaxAdds=0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpDcaStepAtr=0.5
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpFallbackCooldownMin=0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpSwingLookback=20
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpEMAFast=50
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpEMASlow=200
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpATRPeriod=14
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpATRMultiplier=1.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpBOSLookback=7
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpRetestLookback=6
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpRetestTolerancePts=15
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpConfirmBodyMin=0.25
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpFrameMode=1
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpSweepRequired=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpRetestRequired=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpAllowCounterTrend=false
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpFibEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpFibLookback=50
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpFastEntry=false
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpPullbackRequired=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpLivermoreMode=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMaxSpreadPoints=50
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMinTickVolume=30
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMinATRPoints=20
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMaxATRPoints=600
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpTradeWeekdaysOnly=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpStartHour=0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpEndHour=24
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpSkipHours=
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpNewsGuardEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpNewsBlackoutMin=30
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpNewsFile=news_blackout.csv
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpBreakEvenEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpBERtriggerR=1.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpBEBufferPoints=10
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpTrailingEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpTrailStartR=1.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpTrailStepR=0.05
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMagic=2026112702
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpComment=GSV2
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpLogFile=GOLD_SCALPER_V2.log
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpSelfMonitorEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpHealthCheckSec=15
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMaxDataLatencySec=30
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMinTicksPerMin=2
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMinFreeMarginUSD=5.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpMaxPriceJumpPct=2.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpRetryMaxAttempts=3
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpSafeModeRecoverSec=60
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpAllowRealAccount=false
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpBasketEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpBasketOrders=5
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpBasketLot=0.01
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpBasketLossPercent=15.0
>> "%TERM%\MQL5\Presets\GSV2_BASKET.set" echo InpBasketProfitOverCost=0.20
> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo ; GOLD_SCALPER_V2 v6.35 - DEMO ONLY - SMOKE profile
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo ; Same guards as SAFE, except news guard is OFF for a short demo check.
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo ; Do not use this preset for live trading.
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpRiskPercent=3.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpDailyMoneyHalt=true
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpContinuousDemo=false
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpDailyLossLimitUSD=9.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpDailyProfitTargetUSD=30.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpWeeklyLossLimitUSD=18.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMaxDrawdownPercent=15.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMaxTradesPerDay=5
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMaxConsecLosses=3
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMinRR=2.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpFlexibleTP=true
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpRunnerR=8.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpFallbackEntry=false
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMaxLossPerTradeUSD=5.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMaxStopPercent=10.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpDcaEnabled=false
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpDcaMaxAdds=0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpDcaStepAtr=0.5
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpFallbackCooldownMin=0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpSwingLookback=20
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpEMAFast=50
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpEMASlow=200
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpATRPeriod=14
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpATRMultiplier=1.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpBOSLookback=7
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpRetestLookback=6
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpRetestTolerancePts=15
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpConfirmBodyMin=0.25
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpFrameMode=1
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpSweepRequired=true
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpRetestRequired=true
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpAllowCounterTrend=false
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpFibEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpFibLookback=50
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpFastEntry=false
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpPullbackRequired=true
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpLivermoreMode=true
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMaxSpreadPoints=50
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMinTickVolume=30
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMinATRPoints=20
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMaxATRPoints=600
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpTradeWeekdaysOnly=true
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpStartHour=0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpEndHour=24
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpSkipHours=
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpNewsBlackoutMin=30
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpNewsFile=news_blackout.csv
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpBreakEvenEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpBERtriggerR=1.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpBEBufferPoints=10
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpTrailingEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpTrailStartR=1.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpTrailStepR=0.05
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMagic=2026112702
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpComment=GSV2
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpLogFile=GOLD_SCALPER_V2.log
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpSelfMonitorEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpHealthCheckSec=15
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMaxDataLatencySec=30
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMinTicksPerMin=2
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMinFreeMarginUSD=5.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpMaxPriceJumpPct=2.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpRetryMaxAttempts=3
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpSafeModeRecoverSec=60
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpAllowRealAccount=false
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpNewsGuardEnabled=false
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpBasketEnabled=false
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpBasketOrders=5
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpBasketLot=0.01
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpBasketLossPercent=15.0
>> "%TERM%\MQL5\Presets\GSV2_SMOKE.set" echo InpBasketProfitOverCost=0.20
> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo ; GOLD_SCALPER_V2 v6.35 - DEMO ONLY - FAST profile (UNVALIDATED)
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo ; Same money guards as SAFE. The difference is how easily a setup qualifies.
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo ; Stop 0.6xATR, BOS 3 bars, retest tolerance 40 pt, body 0.10, no pullback wait.
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo ; The 9 USD daily loss halt still ends the day after roughly two losses.
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo ; No backtest exists for this profile. Do not run it on real money.
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpRiskPercent=3.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpDailyMoneyHalt=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpContinuousDemo=false
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpDailyLossLimitUSD=9.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpDailyProfitTargetUSD=30.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpWeeklyLossLimitUSD=18.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMaxDrawdownPercent=15.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMaxConsecLosses=3
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpFlexibleTP=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpRunnerR=8.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpFallbackEntry=false
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMaxLossPerTradeUSD=5.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMaxStopPercent=10.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpDcaEnabled=false
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpDcaMaxAdds=0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpDcaStepAtr=0.5
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpFallbackCooldownMin=0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpSwingLookback=20
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpEMAFast=50
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpEMASlow=200
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpATRPeriod=14
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpRetestLookback=6
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpFrameMode=1
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpSweepRequired=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpRetestRequired=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpAllowCounterTrend=false
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpFibEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpFibLookback=50
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpPullbackRequired=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpLivermoreMode=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMaxSpreadPoints=50
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMinTickVolume=30
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMinATRPoints=20
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpTradeWeekdaysOnly=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpStartHour=0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpEndHour=24
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpSkipHours=
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpNewsGuardEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpNewsBlackoutMin=30
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpNewsFile=news_blackout.csv
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpBreakEvenEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpBEBufferPoints=10
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpTrailingEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpTrailStepR=0.05
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMagic=2026112702
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpComment=GSV2
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpLogFile=GOLD_SCALPER_V2.log
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpSelfMonitorEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpHealthCheckSec=15
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMaxDataLatencySec=30
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMinTicksPerMin=2
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMinFreeMarginUSD=5.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMaxPriceJumpPct=2.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpRetryMaxAttempts=3
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpSafeModeRecoverSec=60
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpAllowRealAccount=false
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpATRMultiplier=0.6
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpBOSLookback=3
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpRetestTolerancePts=40
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpConfirmBodyMin=0.10
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpFastEntry=true
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMinRR=1.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpBERtriggerR=0.5
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpTrailStartR=0.5
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMaxTradesPerDay=20
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpMaxATRPoints=900
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpBasketEnabled=false
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpBasketOrders=5
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpBasketLot=0.01
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpBasketLossPercent=15.0
>> "%TERM%\MQL5\Presets\GSV2_FAST.set" echo InpBasketProfitOverCost=0.20
> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo ; GOLD_SCALPER_V2 v6.35 - 100 USD account - SAFE-PLUS profile
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo ; Identical to SAFE except the pullback switch is off: entry fires on the
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo ; confirmation candle instead of waiting one more M1 bar to pull back.
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo ; Money guards, sweep/BOS/retest chain, ATR stop and caps are unchanged.
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo ; Evidence: the 100 USD A/B logged 23,003 pullback waits against 42-49
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo ; entries, so this switch targets exactly the widest gate.
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpRiskPercent=3.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpDailyMoneyHalt=true
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpContinuousDemo=false
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpDailyLossLimitUSD=9.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpDailyProfitTargetUSD=30.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpWeeklyLossLimitUSD=18.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMaxDrawdownPercent=15.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMaxTradesPerDay=5
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMaxConsecLosses=3
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMinRR=2.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpFlexibleTP=true
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpRunnerR=8.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpFallbackEntry=false
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMaxLossPerTradeUSD=5.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMaxStopPercent=10.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpDcaEnabled=false
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpDcaMaxAdds=0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpDcaStepAtr=0.5
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpFallbackCooldownMin=0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpSwingLookback=20
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpEMAFast=50
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpEMASlow=200
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpATRPeriod=14
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpATRMultiplier=1.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpBOSLookback=7
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpRetestLookback=6
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpRetestTolerancePts=15
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpConfirmBodyMin=0.25
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpFrameMode=1
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpSweepRequired=true
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpRetestRequired=true
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpAllowCounterTrend=false
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpFibEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpFibLookback=50
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpFastEntry=false
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpLivermoreMode=true
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMaxSpreadPoints=50
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMinTickVolume=30
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMinATRPoints=20
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMaxATRPoints=600
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpTradeWeekdaysOnly=true
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpStartHour=0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpEndHour=24
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpSkipHours=
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpNewsGuardEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpNewsBlackoutMin=30
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpNewsFile=news_blackout.csv
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpBreakEvenEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpBERtriggerR=1.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpBEBufferPoints=10
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpTrailingEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpTrailStartR=1.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpTrailStepR=0.05
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMagic=2026112702
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpComment=GSV2
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpLogFile=GOLD_SCALPER_V2.log
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpSelfMonitorEnabled=true
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpHealthCheckSec=15
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMaxDataLatencySec=30
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMinTicksPerMin=2
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMinFreeMarginUSD=5.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpMaxPriceJumpPct=2.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpRetryMaxAttempts=3
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpSafeModeRecoverSec=60
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpAllowRealAccount=false
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpPullbackRequired=false
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpBasketEnabled=false
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpBasketOrders=5
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpBasketLot=0.01
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpBasketLossPercent=15.0
>> "%TERM%\MQL5\Presets\GSV2_PB_OFF.set" echo InpBasketProfitOverCost=0.20
echo   ok   (using %PRESET%)

echo [5/5] launching MetaTrader...
> "%CD%\startup.ini" echo [StartUp]
>>"%CD%\startup.ini" echo Expert=%EXPERT%
>>"%CD%\startup.ini" echo Symbol=XAUUSD
>>"%CD%\startup.ini" echo Period=M1
>>"%CD%\startup.ini" echo ExpertParameters=%PRESET%
taskkill /f /im terminal64.exe >nul 2>&1
ping -n 3 127.0.0.1 >nul
start "" "%MT5%\terminal64.exe" /config:"%CD%\startup.ini"
echo.
echo   Chart: XAUUSD M1
echo   Preset: %PRESET%
echo   Log:   %TERM%\MQL5\Files\GOLD_SCALPER_V2.log
echo   A line containing NO TRADE means the order was refused.
echo.
pause

:END
popd
endlocal
exit /b 0
