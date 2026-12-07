"""GOLD.bat is the single launcher and it keeps the 3 USD risk cap."""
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
        self.assertIn("InpFastEntry=false", self.text)
        self.assertNotIn("InpFastEntry=true", self.text)
        self.assertIn("InpBasketOrders=5", self.text)
        self.assertNotIn("InpBasketOrders=10", self.text)
        self.assertIn("InpBasketLossPercent=15.0", self.text)
        self.assertNotIn("InpBasketLossPercent=50.0", self.text)
        self.assertIn("InpBasketProfitOverCost=0.20", self.text)
        self.assertNotIn("InpBasketProfitOverCost=0.15", self.text)

    def test_bos_lookback_is_seven_in_every_preset(self):
        self.assertEqual(self.text.count("InpBOSLookback=7"), 3)
        self.assertEqual(self.text.count("InpBOSLookback=8"), 0)

    def test_countertrend_and_trailing_are_tightened(self):
        self.assertEqual(self.text.count("InpAllowCounterTrend=false"), 3)
        self.assertEqual(self.text.count("InpAllowCounterTrend=true"), 0)
        self.assertEqual(self.text.count("InpTrailStepR=0.05"), 3)
        self.assertEqual(self.text.count("InpTrailStepR=0.25"), 0)
        self.assertEqual(self.text.count("InpTrailStepR=0.5"), 0)

    def test_session_covers_the_whole_broker_day(self):
        self.assertIn("InpStartHour=0", self.text)
        self.assertIn("InpEndHour=24", self.text)
        self.assertNotIn("InpEndHour=15", self.text)

    def test_no_hour_is_excluded_in_any_preset(self):
        self.assertEqual(self.text.count("InpSkipHours=\r\n"), 3)
        self.assertEqual(self.text.count("InpSkipHours=11"), 0)

    def test_three_presets_are_written(self):
        self.assertIn('set "PRESET=GSV2_100.set"', self.text)
        self.assertIn("GSV2_BASKET.set", self.text)
        self.assertIn("GSV2_SMOKE.set", self.text)
        self.assertIn('if not "%~1"=="" set "PRESET=%~1"', self.text)
        self.assertIn("echo [4/5] writing presets...", self.text)

    def test_presets_select_opposite_basket_modes(self):
        self.assertIn("InpBasketEnabled=false", self.text)
        self.assertIn("InpBasketEnabled=true", self.text)
        self.assertIn("SAFE profile", self.text)
        self.assertIn("BASKET profile", self.text)
        self.assertIn("DEMO ONLY - SMOKE profile", self.text)
        self.assertNotIn("v6.07", self.text)

    def test_shortcuts_call_the_launcher(self):
        expected = {
            "GOLD_BASKET.bat": "GSV2_BASKET.set",
            "GOLD_SMOKE.bat": "GSV2_SMOKE.set",
        }
        for name, preset in expected.items():
            with open(os.path.join(ROOT, name), "rb") as f:
                raw = f.read()
            self.assertTrue(raw.startswith(b"@echo off\r\n"), name)
            self.assertIn(('call "%~dp0GOLD.bat" ' + preset).encode("ascii"), raw)


if __name__ == "__main__":
    unittest.main()
