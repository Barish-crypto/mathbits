"""The report parser must reproduce the numbers the changelog cites.

If the tester ever changes its HTML, or the parser starts reading the wrong
column, these tests fail instead of the audit quietly reporting zeros.
"""
import importlib.util
import os
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODULE = os.path.join(ROOT, "build", "report_audit.py")
REPORTS = os.path.join(ROOT, "backtests", "reports")


def load_module():
    spec = importlib.util.spec_from_file_location("report_audit", MODULE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class ReportAuditTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mod = load_module()

    def parse(self, name):
        path = os.path.join(REPORTS, name)
        if not os.path.exists(path):
            self.skipTest("%s not present" % name)
        return self.mod.parse_report(path)

    def test_safe_v622_matches_the_changelog(self):
        # The historical v6.22 baseline lives in its own file now: GSV2_safe.htm
        # was refreshed by the v6.31 A/B run (42 trades, multiplier 1.0).
        report = self.parse("GSV2_safe_v6.22.htm")
        metrics = report["metrics"]
        self.assertEqual(metrics["trades"], 22)
        self.assertAlmostEqual(metrics["net"], 38.73, places=2)
        self.assertAlmostEqual(metrics["pf"], 4.30, places=2)
        self.assertAlmostEqual(metrics["win_rate"], 77.27, places=2)

    def test_v631_ab_reports_are_reproducible(self):
        safe = self.parse("GSV2_safe.htm")["metrics"]
        fast = self.parse("GSV2_fast.htm")["metrics"]
        mid = self.parse("GSV2_mid10.htm")["metrics"]
        self.assertEqual((safe["trades"], round(safe["net"], 2)), (42, 5.55))
        self.assertEqual((fast["trades"], round(fast["net"], 2)), (33, 41.75))
        self.assertEqual((mid["trades"], round(mid["net"], 2)), (49, 13.94))

    def test_basket_profile_is_parsed_too(self):
        report = self.parse("GSV2_basket.htm")
        metrics = report["metrics"]
        self.assertEqual(metrics["trades"], 120)
        self.assertAlmostEqual(metrics["net"], 5.55, places=2)
        self.assertEqual(report["profile"], "basket")

    def test_losing_baseline_is_reproduced(self):
        report = self.parse("GSV2_safe_v6.13.htm")
        metrics = report["metrics"]
        self.assertEqual(metrics["trades"], 103)
        self.assertAlmostEqual(metrics["net"], -8.78, places=2)

    def test_every_trade_has_an_entry_and_an_exit(self):
        report = self.parse("GSV2_safe.htm")
        entries = sum(1 for d in report["deals"] if d["direction"] == "in")
        exits = sum(1 for d in report["deals"] if d["direction"] == "out")
        self.assertEqual(entries, exits)
        self.assertEqual(entries, report["metrics"]["trades"])

    def test_hours_are_bucketed_by_entry_time(self):
        report = self.parse("GSV2_safe.htm")
        hours = report["metrics"]["per_hour"]
        self.assertTrue(hours)
        self.assertTrue(all(0 <= hour <= 23 for hour in hours))
        self.assertEqual(sum(slot["n"] for slot in hours.values()), report["metrics"]["trades"])

    def test_markdown_names_the_offset_and_the_sample(self):
        reports = self.mod.collect()
        text = self.mod.build_markdown(reports)
        self.assertIn("# Audit báo cáo backtest", text)
        self.assertIn("## 3. Độ ổn định", text)
        self.assertIn("## 6. Kết luận kiểm chứng", text)
        self.assertIn("## 7. A/B bộ lọc giờ", text)
        self.assertIn("## 8. Basket stop", text)


if __name__ == "__main__":
    unittest.main()
