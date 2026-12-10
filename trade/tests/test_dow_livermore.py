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


if __name__ == "__main__":
    unittest.main()