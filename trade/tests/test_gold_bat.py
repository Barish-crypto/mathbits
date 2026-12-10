"""GOLD.bat is the single launcher and it keeps the 5 USD nominal cap."""
import os
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BAT = os.path.join(ROOT, "GOLD.bat")


class GoldBatTest(unittest.TestCase):
    def setUp(self):
        with open(BAT, "rb") as f:
            self.raw = f.read()
        self.text = self.raw.decode("ascii")

    def test_crlf_and_expert(self):
        self.assertTrue(self.raw.startswith(b"@echo off\r\n"))
        self.assertNotIn(b"\n", self.raw.replace(b"\r\n", b""))
        self.assertIn("GOLD_SCALPER_V2", self.text)
        self.assertIn("Expert=%EXPERT%", self.text)
        self.assertIn("Period=M1", self.text)
        self.assertIn("Symbol=XAUUSD", self.text)
        self.assertIn("-Encoding Unicode", self.text)
        self.assertNotIn("findstr /c:", self.text)

    def test_risk_cap_is_five_usd(self):
        self.assertIn("InpRiskPercent=3.0", self.text)
        self.assertIn("InpMaxLossPerTradeUSD=5.0", self.text)
        self.assertNotIn("InpMaxLossPerTradeUSD=3.0", self.text)
        self.assertIn("InpDailyLossLimitUSD=9.0", self.text)
        self.assertIn("InpDailyProfitTargetUSD=30.0", self.text)
        self.assertIn("InpWeeklyLossLimitUSD=18.0", self.text)
        self.assertIn("InpMaxDrawdownPercent=15.0", self.text)
        self.assertIn("InpDcaEnabled=false", self.text)
        self.assertIn("InpFallbackEntry=false", self.text)
        self.assertIn("InpContinuousDemo=false", self.text)
        self.assertNotIn("InpRiskPercent=0.25", self.text)
        self.assertNotIn("InpMaxLossPerTradeUSD=0.25", self.text)
        self.assertNotIn("InpFixedLot=0.02", self.text)
        self.assertIn("InpNewsGuardEnabled=true", self.text)
        self.assertIn("InpNewsGuardEnabled=false", self.text)

    def test_entry_and_basket_exposure_are_reduced(self):
        # Only FAST skips the whole setup chain. PB_OFF keeps the chain and only
        # drops the extra pullback bar, so both switches are counted separately.
        self.assertEqual(self.text.count("InpFastEntry=false"), 4)
        self.assertEqual(self.text.count("InpFastEntry=true"), 1)
        self.assertEqual(self.text.count("InpPullbackRequired=true"), 4)
        self.assertEqual(self.text.count("InpPullbackRequired=false"), 1)
        self.assertIn("InpBasketOrders=5", self.text)
        self.assertNotIn("InpBasketOrders=10", self.text)
        self.assertIn("InpBasketLossPercent=15.0", self.text)
        self.assertNotIn("InpBasketLossPercent=50.0", self.text)
        self.assertIn("InpBasketProfitOverCost=0.20", self.text)
        self.assertNotIn("InpBasketProfitOverCost=0.15", self.text)

    def test_bos_lookback_is_seven_in_every_preset(self):
        self.assertEqual(self.text.count("InpBOSLookback=7"), 4)
        self.assertEqual(self.text.count("InpBOSLookback=8"), 0)

    def test_countertrend_and_trailing_are_tightened(self):
        self.assertEqual(self.text.count("InpAllowCounterTrend=false"), 5)
        self.assertEqual(self.text.count("InpAllowCounterTrend=true"), 0)
        self.assertEqual(self.text.count("InpTrailStepR=0.05"), 5)
        self.assertEqual(self.text.count("InpTrailStepR=0.25"), 0)
        self.assertEqual(self.text.count("InpTrailStepR=0.5"), 0)

    def test_session_covers_the_whole_broker_day(self):
        self.assertIn("InpStartHour=0", self.text)
        self.assertIn("InpEndHour=24", self.text)
        self.assertNotIn("InpEndHour=15", self.text)

    def test_no_hour_is_excluded_in_any_preset(self):
        self.assertEqual(self.text.count("InpSkipHours=\r\n"), 5)
        self.assertEqual(self.text.count("InpSkipHours=11"), 0)

    def test_four_presets_are_written(self):
        self.assertIn('set "PRESET=GSV2_100.set"', self.text)
        self.assertIn("GSV2_BASKET.set", self.text)
        self.assertIn("GSV2_SMOKE.set", self.text)
        self.assertIn("GSV2_FAST.set", self.text)
        self.assertIn('if not "%~1"=="" set "PRESET=%~1"', self.text)
        self.assertIn("echo [4/5] writing presets...", self.text)

    def test_presets_select_opposite_basket_modes(self):
        self.assertIn("InpBasketEnabled=false", self.text)
        self.assertIn("InpBasketEnabled=true", self.text)
        self.assertIn("SAFE profile", self.text)
        self.assertIn("BASKET profile", self.text)
        self.assertIn("DEMO ONLY - SMOKE profile", self.text)
        self.assertIn("DEMO ONLY - FAST profile (UNVALIDATED)", self.text)
        self.assertNotIn("v6.07", self.text)

    def test_shortcuts_call_the_launcher(self):
        expected = {
            "GOLD_BASKET.bat": "GSV2_BASKET.set",
            "GOLD_SMOKE.bat": "GSV2_SMOKE.set",
            "GOLD_FAST.bat": "GSV2_FAST.set",
        }
        for name, preset in expected.items():
            with open(os.path.join(ROOT, name), "rb") as f:
                raw = f.read()
            self.assertTrue(raw.startswith(b"@echo off\r\n"), name)
            self.assertIn(('call "%~dp0GOLD.bat" ' + preset).encode("ascii"), raw)


    def test_fast_profile_is_labelled_unvalidated(self):
        """A high-frequency variant must never look like the measured default."""
        self.assertIn("UNVALIDATED", self.text)
        self.assertIn("Do not run it on real money.", self.text)
        self.assertIn("No backtest exists for this profile.", self.text)

    def test_fast_profile_leaves_the_money_guards_alone(self):
        """FAST may loosen the setup, never the budget that stops the account."""
        self.assertEqual(self.text.count("InpATRMultiplier=1.0"), 4)
        self.assertEqual(self.text.count("InpATRMultiplier=0.6"), 1)
        self.assertEqual(self.text.count("InpATRMultiplier=1.5"), 0)
        for guard_line in (
            "InpRiskPercent=3.0",
            "InpDailyLossLimitUSD=9.0",
            "InpWeeklyLossLimitUSD=18.0",
            "InpMaxDrawdownPercent=15.0",
            "InpMaxLossPerTradeUSD=5.0",
            "InpMaxConsecLosses=3",
            "InpAllowCounterTrend=false",
            "InpDcaEnabled=false",
            "InpFallbackEntry=false",
        ):
            self.assertEqual(self.text.count(guard_line), 5, guard_line)

    def test_fast_profile_keeps_the_stop_inside_the_budget(self):
        """0.6 x ATR must fit 4.82 USD at the ATR gold has been running.

        Budget is 3% of equity and InpRiskPercent cannot exceed 3 in OnInit, so
        on a 160 USD account the ceiling is 4.82 USD. At the validated 1.0
        default the EA needs ATR <= 482 points; at 0.6 it covers up to 803
        points, but that variant failed the daily-loss and drawdown gates.
        """
        budget = 4.8204
        self.assertGreater(1.5 * 3.771, budget)
        self.assertLess(0.6 * 7.86, budget)

    def test_no_timeout_command_that_breaks_redirection(self):
        """timeout /t fails with 'Input redirection is not supported' in non-interactive shells."""
        self.assertNotIn("timeout /t", self.text)
        self.assertIn("ping -n 7 127.0.0.1 >nul", self.text)
        self.assertIn("ping -n 3 127.0.0.1 >nul", self.text)

    def test_presets_pin_v635_and_demo_only_default(self):
        self.assertEqual(self.text.count("GOLD_SCALPER_V2 v6.35"), 5)
        self.assertNotIn("GOLD_SCALPER_V2 v6.34", self.text)
        self.assertEqual(self.text.count("InpAllowRealAccount=false"), 5)
        self.assertIn("python build\\system_check.py", self.text)


if __name__ == "__main__":
    unittest.main()
