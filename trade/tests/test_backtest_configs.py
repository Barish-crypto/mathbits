"""Backtest configs must mirror the shipped presets."""
import os
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BACKTESTS = os.path.join(ROOT, "backtests")

CONFIGS = {
    "GOLD_SCALPER_V2.XAUUSD.M1.safe.ini": "InpBasketEnabled=false",
    "GOLD_SCALPER_V2.XAUUSD.M1.basket.ini": "InpBasketEnabled=true",
}


def read_config(filename):
    with open(os.path.join(BACKTESTS, filename), "r", encoding="utf-16") as f:
        return f.read()


class BacktestConfigTest(unittest.TestCase):
    def test_both_configs_exist_and_target_the_expert(self):
        for filename in CONFIGS:
            text = read_config(filename)
            self.assertIn("[Common]", text)
            self.assertIn("[Tester]", text)
            self.assertIn("[TesterInputs]", text)
            self.assertIn("Login=5059836009", text)
            self.assertIn("Server=MetaQuotes-Demo", text)
            self.assertIn("Expert=GOLD_SCALPER_V2.ex5", text)
            self.assertIn("Symbol=XAUUSD", text)
            self.assertIn("Period=M1", text)
            self.assertIn("FromDate=2026.08.01", text)
            self.assertIn("ToDate=2026.12.01", text)
            self.assertIn("Leverage=1:500", text)
            self.assertIn("Optimization=0", text)
            self.assertIn("ShutdownTerminal=1", text)

    def test_configs_select_opposite_basket_modes(self):
        for filename, expected in CONFIGS.items():
            self.assertIn(expected, read_config(filename))

    def test_news_guard_is_off_for_a_meaningful_backtest(self):
        for filename in CONFIGS:
            self.assertIn("InpNewsGuardEnabled=false", read_config(filename))
            self.assertIn("InpAllowRealAccount=false", read_config(filename))

    def test_configs_cover_the_whole_broker_day(self):
        for filename in CONFIGS:
            text = read_config(filename)
            self.assertIn("InpStartHour=0", text)
            self.assertIn("InpEndHour=24", text)
            # Text mode normalises CRLF to LF, so the empty value ends with \n.
            self.assertIn("InpSkipHours=\n", text)
            self.assertNotIn("InpSkipHours=11", text)

    def test_configs_disable_countertrend_and_tighten_trail(self):
        for filename in CONFIGS:
            text = read_config(filename)
            self.assertIn("InpAllowCounterTrend=false", text)
            self.assertNotIn("InpAllowCounterTrend=true", text)
            self.assertIn("InpTrailStepR=0.05", text)
            self.assertNotIn("InpTrailStepR=0.25", text)
            self.assertNotIn("InpTrailStepR=0.5", text)

    def test_configs_use_the_seven_bar_bos(self):
        for filename in CONFIGS:
            text = read_config(filename)
            self.assertIn("InpBOSLookback=7", text)
            self.assertNotIn("InpBOSLookback=8", text)

    def test_each_config_has_its_own_log(self):
        safe = read_config("GOLD_SCALPER_V2.XAUUSD.M1.safe.ini")
        basket = read_config("GOLD_SCALPER_V2.XAUUSD.M1.basket.ini")
        self.assertIn("GOLD_SCALPER_V2_backtest_safe.log", safe)
        self.assertIn("GOLD_SCALPER_V2_backtest_basket.log", basket)

    def test_fast_config_exists_and_matches_its_overrides(self):
        fast = read_config("GOLD_SCALPER_V2.XAUUSD.M1.fast.ini")
        self.assertIn("Deposit=100", fast)
        self.assertIn("InpATRMultiplier=0.6", fast)
        self.assertIn("InpBOSLookback=3", fast)
        self.assertIn("InpFastEntry=true", fast)
        self.assertIn("InpMaxTradesPerDay=20", fast)
        self.assertIn("InpBasketEnabled=false", fast)
        self.assertIn("InpNewsGuardEnabled=false", fast)
        self.assertIn("GOLD_SCALPER_V2_backtest_fast.log", fast)

    def test_fast_config_keeps_every_money_guard(self):
        fast = read_config("GOLD_SCALPER_V2.XAUUSD.M1.fast.ini")
        for line in (
            "InpRiskPercent=3.0",
            "InpDailyLossLimitUSD=9.0",
            "InpWeeklyLossLimitUSD=18.0",
            "InpMaxDrawdownPercent=15.0",
            "InpMaxLossPerTradeUSD=5.0",
        ):
            self.assertIn(line, fast)

    def test_reports_were_saved(self):
        for name in ("GSV2_safe.htm", "GSV2_basket.htm"):
            path = os.path.join(BACKTESTS, "reports", name)
            self.assertTrue(os.path.getsize(path) > 0, name)


if __name__ == "__main__":
    unittest.main()
