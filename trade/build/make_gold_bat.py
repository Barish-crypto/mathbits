"""Write GOLD.bat. One double-click compiles, installs and launches the scalper.

Three presets are emitted. GSV2_100.set is the safe single-order default.
GSV2_BASKET.set opts into the 5 x 0.01 basket with a 15 percent stop.
Passing a preset name as the first argument selects it.
"""
import os

ROOT = r"C:\Project\trade"
PRESET_SAFE = "GSV2_100.set"
PRESET_BASKET = "GSV2_BASKET.set"
PRESET_SMOKE = "GSV2_SMOKE.set"
PRESET_FAST = "GSV2_FAST.set"
PRESET_PB = "GSV2_PB_OFF.set"

COMMON = [
    "InpRiskPercent=3.0",
    "InpDailyMoneyHalt=true",
    "InpContinuousDemo=false",
    "InpDailyLossLimitUSD=9.0",
    "InpDailyProfitTargetUSD=30.0",
    "InpWeeklyLossLimitUSD=18.0",
    "InpMaxDrawdownPercent=15.0",
    "InpMaxTradesPerDay=5",
    "InpMaxConsecLosses=3",
    "InpMinRR=2.0",
    "InpFlexibleTP=true",
    "InpRunnerR=8.0",
    "InpFallbackEntry=false",
    "InpMaxLossPerTradeUSD=5.0",
    "InpMaxStopPercent=10.0",
    "InpDcaEnabled=false",
    "InpDcaMaxAdds=0",
    "InpDcaStepAtr=0.5",
    "InpFallbackCooldownMin=0",
    "InpSwingLookback=20",
    "InpEMAFast=50",
    "InpEMASlow=200",
    "InpATRPeriod=14",
    "InpATRMultiplier=1.0",
    "InpBOSLookback=7",
    "InpRetestLookback=6",
    "InpRetestTolerancePts=15",
    "InpConfirmBodyMin=0.25",
    "InpFrameMode=1",
    "InpSweepRequired=true",
    "InpRetestRequired=true",
    "InpAllowCounterTrend=false",
    "InpFibEnabled=true",
    "InpFibLookback=50",
    "InpFastEntry=false",
    "InpPullbackRequired=true",
    "InpLivermoreMode=true",
    "InpMaxSpreadPoints=50",
    "InpMinTickVolume=30",
    "InpMinATRPoints=20",
    "InpMaxATRPoints=600",
    "InpTradeWeekdaysOnly=true",
    "InpStartHour=0",
    "InpEndHour=24",
    "InpSkipHours=",
    "InpNewsGuardEnabled=true",
    "InpNewsBlackoutMin=30",
    "InpNewsFile=news_blackout.csv",
    "InpBreakEvenEnabled=true",
    "InpBERtriggerR=1.0",
    "InpBEBufferPoints=10",
    "InpTrailingEnabled=true",
    "InpTrailStartR=1.0",
    "InpTrailStepR=0.05",
    "InpMagic=2026112702",
    "InpComment=GSV2",
    "InpLogFile=GOLD_SCALPER_V2.log",
    "InpSelfMonitorEnabled=true",
    "InpHealthCheckSec=15",
    "InpMaxDataLatencySec=30",
    "InpMinTicksPerMin=2",
    "InpMinFreeMarginUSD=5.0",
    "InpMaxPriceJumpPct=2.0",
    "InpRetryMaxAttempts=3",
    "InpSafeModeRecoverSec=60",
    "InpAllowRealAccount=false",
]

SAFE_HEADER = [
    "; GOLD_SCALPER_V2 v6.35 - 100 USD account - SAFE profile",
    "; Single order. 5 USD nominal cap; the effective budget is 3% of equity (3.00 USD at 100 USD).",
    "; DCA and fallback off. Daily profit is a pause ceiling, not an order to trade.",
    "; News calendar has known events only. Top it up before live trading.",
]

BASKET_HEADER = [
    "; GOLD_SCALPER_V2 v6.35 - 100 USD account - BASKET profile",
    "; 5 orders of 0.01 lot. Basket stop is 15 percent of balance.",
    "; This is NOT the 3% equity single-order budget. Use only if that loss is acceptable.",
    "; Fully guarded: risk halt, spread, ATR, session hours and news.",
]

SMOKE_HEADER = [
    "; GOLD_SCALPER_V2 v6.35 - DEMO ONLY - SMOKE profile",
    "; Same guards as SAFE, except news guard is OFF for a short demo check.",
    "; Do not use this preset for live trading.",
]

# Every value here is a deliberate departure from SAFE, chosen to raise the
# number of entries. None of it has been backtested: the shipped evidence was
# measured on SAFE. Treat the numbers as unknown, not as good.
#
# The ATR multiplier is the only one that changes whether a trade can exist at
# all. The stop is InpATRMultiplier x ATR and the effective budget is 3% of
# equity, capped at 5 USD; OnInit forbids InpRiskPercent above 3. On the stated
# 100 USD account that budget is 3.00 USD, so at the validated 1.0 default the
# EA needs ATR <= 300 points. FAST at 0.6 covers ATR up to 500 points, but its
# backtest breached the 9 USD daily limit and the 15% drawdown lock, so it stays
# demo-only and unvalidated.
FAST_OVERRIDES = {
    "InpATRMultiplier": "0.6",
    "InpBOSLookback": "3",
    "InpRetestTolerancePts": "40",
    "InpConfirmBodyMin": "0.10",
    "InpFastEntry": "true",
    "InpMinRR": "1.0",
    "InpBERtriggerR": "0.5",
    "InpTrailStartR": "0.5",
    "InpMaxTradesPerDay": "20",
    "InpMaxATRPoints": "900",
}

FAST_HEADER = [
    "; GOLD_SCALPER_V2 v6.35 - DEMO ONLY - FAST profile (UNVALIDATED)",
    "; Same money guards as SAFE. The difference is how easily a setup qualifies.",
    "; Stop 0.6xATR, BOS 3 bars, retest tolerance 40 pt, body 0.10, no pullback wait.",
    "; The 9 USD daily loss halt still ends the day after roughly two losses.",
    "; No backtest exists for this profile. Do not run it on real money.",
]

SAFE_PRESET = SAFE_HEADER + COMMON + [
    "InpBasketEnabled=false",
    "InpBasketOrders=5",
    "InpBasketLot=0.01",
    "InpBasketLossPercent=15.0",
    "InpBasketProfitOverCost=0.20",
]

BASKET_PRESET = BASKET_HEADER + COMMON + [
    "InpBasketEnabled=true",
    "InpBasketOrders=5",
    "InpBasketLot=0.01",
    "InpBasketLossPercent=15.0",
    "InpBasketProfitOverCost=0.20",
]

SMOKE_PRESET = SMOKE_HEADER + [
    line for line in COMMON
    if not line.startswith("InpNewsGuardEnabled=")
] + [
    "InpNewsGuardEnabled=false",
    "InpBasketEnabled=false",
    "InpBasketOrders=5",
    "InpBasketLot=0.01",
    "InpBasketLossPercent=15.0",
    "InpBasketProfitOverCost=0.20",
]


def override(base, changes):
    """Replace only the named keys so a variant differs exactly where it says."""
    replaced = [line for line in base if line.split("=", 1)[0] not in changes]
    return replaced + ["%s=%s" % (key, value) for key, value in changes.items()]


FAST_PRESET = FAST_HEADER + override(COMMON, FAST_OVERRIDES) + [
    "InpBasketEnabled=false",
    "InpBasketOrders=5",
    "InpBasketLot=0.01",
    "InpBasketLossPercent=15.0",
    "InpBasketProfitOverCost=0.20",
]


PULLBACK_OFF_HEADER = [
    "; GOLD_SCALPER_V2 v6.35 - 100 USD account - SAFE-PLUS profile",
    "; Identical to SAFE except the pullback switch is off: entry fires on the",
    "; confirmation candle instead of waiting one more M1 bar to pull back.",
    "; Money guards, sweep/BOS/retest chain, ATR stop and caps are unchanged.",
    "; Evidence: the 100 USD A/B logged 23,003 pullback waits against 42-49",
    "; entries, so this switch targets exactly the widest gate.",
]

PULLBACK_OFF_PRESET = PULLBACK_OFF_HEADER + override(COMMON, {"InpPullbackRequired": "false"}) + [
    "InpBasketEnabled=false",
    "InpBasketOrders=5",
    "InpBasketLot=0.01",
    "InpBasketLossPercent=15.0",
    "InpBasketProfitOverCost=0.20",
]


def esc(line):
    for a, b in (("^", "^^"), ("&", "^&"), ("|", "^|"), ("<", "^<"), (">", "^>")):
        line = line.replace(a, b)
    return line.replace("%", "%%")


def emit_preset(A, filename, rows):
    path = "%TERM%\\MQL5\\Presets\\" + filename
    A("> \"" + path + "\" echo " + esc(rows[0]))
    for raw in rows[1:]:
        A(">> \"" + path + "\" echo " + esc(raw))


lines = []
A = lines.append
A("@echo off")
A("setlocal")
A("title GOLD SCALPER")
A("pushd \"%~dp0\"")
A("")
A("set \"MT5=C:\\Program Files\\MetaTrader 5\"")
A("set \"TERM=%APPDATA%\\MetaQuotes\\Terminal\\D0E8209F77C8CF37AD8BF550E51FF075\"")
A("set \"EXPERT=GOLD_SCALPER_V2\"")
A("set \"PRESET=GSV2_100.set\"")
A("set \"PRESET_BASKET=GSV2_BASKET.set\"")
A("set \"PRESET_SMOKE=GSV2_SMOKE.set\"")
A("set \"PRESET_FAST=GSV2_FAST.set\"")
A("set \"PRESET_PB=GSV2_PB_OFF.set\"")
A("if not \"%~1\"==\"\" set \"PRESET=%~1\"")
A("")
A("echo ============================================================")
A("echo   GOLD SCALPER   single-click launcher")
A("echo   Capital: 100 USD; effective budget 3% equity = 3.00 USD")
A("echo   Default: GSV2_100.set - single order, 5 USD nominal cap")
A("echo   Basket:  GOLD_BASKET.bat or GOLD.bat GSV2_BASKET.set")
A("echo   Smoke:   GOLD_SMOKE.bat - demo only, news guard OFF")
A("echo   Fast:    GOLD_FAST.bat  - demo only, UNVALIDATED high-frequency")
A("echo   PB off:  GOLD_PB.bat    - SAFE money, no extra pullback wait")
A("echo   News calendar has known events only. Top it up before live trading.")
A("echo ============================================================")
A("echo.")
A("")
A("echo [1/5] checking MetaTrader...")
A("if not exist \"%MT5%\\terminal64.exe\" (")
A("  echo   ERROR: MetaTrader not found at %MT5%")
A("  pause")
A("  goto END")
A(")")
A("if not exist \"%TERM%\\MQL5\\Experts\" mkdir \"%TERM%\\MQL5\\Experts\"")
A("if not exist \"%TERM%\\MQL5\\Presets\" mkdir \"%TERM%\\MQL5\\Presets\"")
A("if not exist \"%TERM%\\MQL5\\Files\" mkdir \"%TERM%\\MQL5\\Files\"")
A("")
A("echo [2/5] compiling %EXPERT%.mq5 ...")
A("if not exist \"%EXPERT%.mq5\" (")
A("  echo   ERROR: %EXPERT%.mq5 missing next to this file")
A("  pause")
A("  goto END")
A(")")
A("if not exist \"Trade.mqh\" (")
A("  echo   ERROR: Trade.mqh missing next to this file")
A("  pause")
A("  goto END")
A(")")
A("\"%MT5%\\MetaEditor64.exe\" /compile:\"%CD%\\%EXPERT%.mq5\" /log:\"%CD%\\compile_gsv2.log\" >nul 2>&1")
A("ping -n 7 127.0.0.1 >nul")
A("powershell -NoProfile -Command \"$t = Get-Content -LiteralPath 'compile_gsv2.log' -Encoding Unicode -Raw; if ($t -notmatch 'Result: 0 errors') { exit 1 }\"")
A("if errorlevel 1 (")
A("  echo   ERROR: compile failed. See compile_gsv2.log")
A("  pause")
A("  goto END")
A(")")
A("if not exist \"%EXPERT%.ex5\" (")
A("  echo   ERROR: %EXPERT%.ex5 was not produced")
A("  pause")
A("  goto END")
A(")")
A("echo   ok")
A("")
A("echo [3/5] installing expert and news file...")
A("copy /y \"%EXPERT%.ex5\" \"%TERM%\\MQL5\\Experts\\%EXPERT%.ex5\" >nul")
A("if exist \"news_blackout.csv\" copy /y \"news_blackout.csv\" \"%TERM%\\MQL5\\Files\\news_blackout.csv\" >nul")
A("python build\\system_check.py")
A("echo   ok")
A("echo   News calendar has known events only. Top it up before live trading.")
A("")
A("echo [4/5] writing presets...")
emit_preset(A, PRESET_SAFE, SAFE_PRESET)
emit_preset(A, PRESET_BASKET, BASKET_PRESET)
emit_preset(A, PRESET_SMOKE, SMOKE_PRESET)
emit_preset(A, PRESET_FAST, FAST_PRESET)
emit_preset(A, PRESET_PB, PULLBACK_OFF_PRESET)
A("echo   ok   (using %PRESET%)")
A("")
A("echo [5/5] launching MetaTrader...")
A("> \"%CD%\\startup.ini\" echo [StartUp]")
A(">>\"%CD%\\startup.ini\" echo Expert=%EXPERT%")
A(">>\"%CD%\\startup.ini\" echo Symbol=XAUUSD")
A(">>\"%CD%\\startup.ini\" echo Period=M1")
A(">>\"%CD%\\startup.ini\" echo ExpertParameters=%PRESET%")
A("taskkill /f /im terminal64.exe >nul 2>&1")
A("ping -n 3 127.0.0.1 >nul")
A("start \"\" \"%MT5%\\terminal64.exe\" /config:\"%CD%\\startup.ini\"")
A("echo.")
A("echo   Chart: XAUUSD M1")
A("echo   Preset: %PRESET%")
A("echo   Log:   %TERM%\\MQL5\\Files\\GOLD_SCALPER_V2.log")
A("echo   A line containing NO TRADE means the order was refused.")
A("echo.")
A("pause")
A("")
A(":END")
A("popd")
A("endlocal")
A("exit /b 0")

out = "\r\n".join(lines) + "\r\n"
path = os.path.join(ROOT, "GOLD.bat")
with open(path, "w", newline="", encoding="ascii") as f:
    f.write(out)
print("wrote", path, len(out), "bytes")


def write_shortcut(filename, preset):
    text = '@echo off\r\ncall "%~dp0GOLD.bat" ' + preset + '\r\n'
    shortcut = os.path.join(ROOT, filename)
    with open(shortcut, "w", newline="", encoding="ascii") as f:
        f.write(text)
    print("wrote", shortcut, len(text), "bytes")


write_shortcut("GOLD_BASKET.bat", PRESET_BASKET)
write_shortcut("GOLD_SMOKE.bat", PRESET_SMOKE)
write_shortcut("GOLD_FAST.bat", PRESET_FAST)
write_shortcut("GOLD_PB.bat", PRESET_PB)
