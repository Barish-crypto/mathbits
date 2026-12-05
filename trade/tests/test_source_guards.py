"""Static guards for the MQL5 source.

Python cannot execute MQL5 here, so these tests read the source and assert the
guard chain inside RunBasket is still present.
"""
import os
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SOURCE = os.path.join(ROOT, "GOLD_SCALPER_V2.mq5")


def read_source():
    with open(SOURCE, "r", encoding="utf-8", errors="ignore") as f:
        return f.read()


def run_basket_body(src):
    start = src.index("void RunBasket()")
    end = src.index("\nvoid OnTick()", start)
    return src[start:end]


class SourceGuardTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.src = read_source()
        cls.body = run_basket_body(cls.src)

    def test_version_is_6_22(self):
        self.assertIn('#property version   "6.22"', self.src)
        self.assertNotIn('#property version   "6.21"', self.src)

    def test_bos_lookback_is_seven(self):
        self.assertIn("InpBOSLookback        = 7", self.src)
        self.assertNotIn("InpBOSLookback        = 8", self.src)

    def test_countertrend_scalp_is_off(self):
        self.assertIn("InpAllowCounterTrend  = false", self.src)
        self.assertNotIn("InpAllowCounterTrend  = true", self.src)

    def test_trailing_step_is_tighter(self):
        self.assertIn("InpTrailStepR         = 0.05", self.src)
        self.assertNotIn("InpTrailStepR         = 0.25", self.src)
        self.assertNotIn("InpTrailStepR         = 0.5", self.src)

    def test_session_ends_at_15(self):
        self.assertIn("InpStartHour          = 7", self.src)
        self.assertIn("InpEndHour            = 15", self.src)
        self.assertNotIn("InpEndHour            = 20", self.src)

    def test_session_skips_the_losing_hour_cluster(self):
        self.assertIn('InpSkipHours          = "11,12,14"', self.src)
        self.assertNotIn('InpSkipHours          = "11,12"', self.src)
        body = self.src[self.src.index("bool TimeFilterOK"):self.src.index("// The score learns")]
        self.assertIn("StringSplit(InpSkipHours, ',', excluded)", body)
        self.assertIn("Inside an excluded hour", body)

    def test_pullback_entry_is_the_default(self):
        self.assertIn("InpFastEntry          = false", self.src)
        self.assertIn("MeasuredPullback(want_buy, stop_dist)", self.src)

    def test_basket_exposure_is_reduced(self):
        self.assertIn("InpBasketOrders         = 5", self.src)
        self.assertIn("InpBasketLossPercent    = 15.0", self.src)

    def test_active_cap_is_three_usd(self):
        self.assertIn("InpRiskPercent        = 3.0", self.src)
        self.assertIn("InpMaxLossPerTradeUSD = 3.0", self.src)
        self.assertIn("InpRiskPercent > 3.0", self.src)

    def test_basket_target_is_twenty_percent_over_cost(self):
        self.assertIn("InpBasketProfitOverCost = 0.20", self.src)
        self.assertNotIn("InpBasketProfitOverCost = 0.15", self.src)
        self.assertIn("InpBasketProfitOverCost > 0.20", self.src)

    def test_basket_default_is_opt_in(self):
        self.assertIn("InpBasketEnabled        = false", self.src)

    def test_run_basket_keeps_every_guard(self):
        required = [
            "g_risk.CanTrade(reason)",
            "InpDailyProfitTargetUSD",
            "g_spread.IsSpreadOK(reason)",
            "g_spread.IsLiquidityOK(reason)",
            "InpMinATRPoints",
            "TimeFilterOK(reason)",
            "g_news.CanTrade(reason)",
            "g_monitor.BeforeTrade()",
        ]
        for token in required:
            self.assertIn(token, self.body, token)
        self.assertNotIn("g_news.HasLoadedEvents()", self.body)

    def test_self_monitor_applies_spread_to_both_modes(self):
        self.assertNotIn(
            "!InpBasketEnabled && SymbolInfoInteger(m_symbol, SYMBOL_SPREAD)",
            self.src,
        )

    def test_self_monitor_uses_basket_budget(self):
        audit = self.src[self.src.index("void AuditTrades()"):self.src.index("void Check()")]
        self.assertIn("InpBasketEnabled", audit)
        self.assertIn("InpBasketLossPercent", audit)
        self.assertIn("InpBasketOrders", audit)


if __name__ == "__main__":
    unittest.main()
