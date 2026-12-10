"""Static risk guards for DOW_LIVERMORE_XAU.mq5."""
import os
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SOURCE = os.path.join(ROOT, "DOW_LIVERMORE_XAU.mq5")


class DowLivermoreGuardTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(SOURCE, "r", encoding="utf-8", errors="ignore") as f:
            cls.src = f.read()

    def test_risk_percent_is_capped_at_3_percent(self):
        self.assertIn("InpRiskPercent           = 3.0;", self.src)
        self.assertIn("InpDailyLossPercent      = 3.0;", self.src)
        self.assertIn("InpAllowUnaffordable     = false;", self.src)

    def test_news_guard_is_enabled_by_default(self):
        self.assertIn("InpNewsGuardEnabled      = true;", self.src)

    def test_relaxed_pivotal_entry_defaults(self):
        self.assertIn("InpSecMode        = SEC_OFF;", self.src)
        self.assertIn("InpPivotLookback         = 10;", self.src)
        self.assertIn("InpBreakBufferATR        = 0.00;", self.src)
        self.assertIn("InpVolMult               = 1.00;", self.src)

    def test_livermore_launcher_bat_is_valid_ascii_crlf(self):
        bat = os.path.join(ROOT, "GOLD_LIVERMORE.bat")
        with open(bat, "rb") as f:
            raw = f.read()
        self.assertTrue(raw.startswith(b"@echo off\r\n"))
        self.assertNotIn(b"\n", raw.replace(b"\r\n", b""))
        text = raw.decode("ascii")
        self.assertIn("DOW_LIVERMORE_XAU", text)
        self.assertIn("Symbol=XAUUSD", text)
        self.assertIn("Period=H1", text)
        self.assertIn("news_blackout.csv", text)
        self.assertIn("system_check.py", text)
        self.assertNotIn("timeout /t", text)

    def test_breakeven_protection_enabled_at_1r(self):
        self.assertIn("InpBreakEvenEnabled      = true;", self.src)
        self.assertIn("InpBreakEvenR            = 1.0;", self.src)
        self.assertIn("InpBreakEvenBufferPts    = 10;", self.src)
        self.assertIn("if(InpBreakEvenEnabled && rMult >= InpBreakEvenR)", self.src)

    def test_news_guard_fails_closed_when_calendar_missing_or_expired(self):
        self.assertNotIn("if(!InpNewsGuardEnabled || g_newsCount == 0) return false;", self.src)
        self.assertIn("if(g_newsCount == 0) return true;", self.src)
        self.assertIn("if(!hasFuture) return true;", self.src)

    def test_oninit_rejects_unsafe_risk_parameters(self):
        self.assertIn("if(InpRiskPercent <= 0.0 || InpRiskPercent > 3.0)", self.src)
        self.assertIn("if(InpDailyLossPercent <= 0.0 || InpDailyLossPercent > 10.0)", self.src)
        self.assertIn("if(InpMaxDrawdownPercent <= 0.0 || InpMaxDrawdownPercent > 25.0)", self.src)
        self.assertIn("return INIT_PARAMETERS_INCORRECT;", self.src)

    def test_stale_market_data_guard_blocks_entries(self):
        self.assertIn("InpMaxDataLatencySec     = 30;", self.src)
        self.assertIn('reason = "stale market data"; return true;', self.src)

    def test_demo_only_default_blocks_real_account_without_opt_in(self):
        self.assertIn("InpAllowRealAccount      = false;", self.src)
        self.assertIn("AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_REAL", self.src)

    def test_duplicate_instance_lock_acquired_and_released(self):
        self.assertIn("bool AcquireInstanceLock()", self.src)
        self.assertIn("if(!AcquireInstanceLock())", self.src)
        self.assertIn("ReleaseInstanceLock();", self.src)

    def test_status_heartbeat_writes_to_status_log(self):
        self.assertIn('InpStatusLogFile         = "DOW_LIVERMORE_XAU_status.log";', self.src)
        self.assertIn("void WriteStatusHeartbeat(bool force = false)", self.src)
        self.assertIn("WriteStatusHeartbeat(false);", self.src)

    def test_free_margin_and_order_calc_margin_guards(self):
        self.assertIn("InpMinFreeMarginUSD      = 5.0;", self.src)
        self.assertIn('reason = "low free margin"; return true;', self.src)
        self.assertIn("OrderCalcMargin(otype, _Symbol, lot, entry, reqMargin)", self.src)

    def test_pyramiding_respects_circuit_breakers_and_margin(self):
        self.assertIn("if(GuardBlocked(pyrBlock)) return;", self.src)
        self.assertIn("OrderCalcMargin(addType, _Symbol, addLot, price, addMargin)", self.src)

    def test_friday_close_actually_flattens_open_positions(self):
        self.assertIn('CloseAllPositions("friday close");', self.src)

    def test_close_all_positions_resets_state_only_when_all_closed(self):
        self.assertIn("bool allClosed = true;", self.src)
        self.assertIn("allClosed = false;", self.src)
        self.assertIn("if(allClosed)", self.src)

    def test_backtest_ini_exists_and_pins_safe_defaults(self):
        ini = os.path.join(ROOT, "backtests", "DOW_LIVERMORE_XAU.XAUUSD.H1.ini")
        with open(ini, "rb") as f:
            raw = f.read()
        self.assertTrue(raw.startswith(b"\xff\xfe"), "MT5 Strategy Tester INI must be UTF-16 LE with BOM")
        text = raw.decode("utf-16")
        self.assertIn("Expert=DOW_LIVERMORE_XAU.ex5", text)
        self.assertIn("Symbol=XAUUSD", text)
        self.assertIn("Period=H1", text)
        self.assertIn("Deposit=100", text)
        self.assertIn("InpRiskPercent=3.0", text)
        self.assertIn("InpAllowUnaffordable=false", text)
        self.assertIn("InpBreakEvenEnabled=true", text)

    def test_update_day_context_reconstructs_daily_loss_after_restart(self):
        self.assertIn("double todayPL = ClosedPL(dayStart, TimeCurrent(), todayClosed);", self.src)
        self.assertIn("g_dayStartEquity = MathMax(curEq, curEq - todayPL);", self.src)
        self.assertIn("g_dayTrades = todayClosed;", self.src)


if __name__ == "__main__":
    unittest.main()