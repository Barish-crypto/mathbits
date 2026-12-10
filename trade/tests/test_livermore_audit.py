"""Unit tests for build/livermore_audit.py."""
import importlib.util
import os
import tempfile
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODULE = os.path.join(ROOT, "build", "livermore_audit.py")


def load_module():
    spec = importlib.util.spec_from_file_location("livermore_audit", MODULE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class LivermoreAuditTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mod = load_module()

    def test_parse_and_compute_metrics_from_csv(self):
        sample = (
            "2026.12.02 05:03\tBUY\tpivotal break\t0.01\t3579.72\t0.00\t1\t-1\n"
            "2026.12.02 05:05\tCLOSE\ttake profit\t0.01\t3580.79\t2.00\t1\t-1\n"
            "2026.12.02 05:16\tSELL\tpivotal break\t0.01\t3571.73\t0.00\t1\t-1\n"
            "2026.12.02 05:20\tCLOSE\tstop loss\t0.01\t3575.30\t-1.00\t1\t-1\n"
            "2026.12.02 05:30\tCLOSE\ttake profit\t0.01\t3579.68\t1.00\t1\t-1\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = os.path.join(tmp, "DOW_LIVERMORE_XAU.csv")
            with open(csv_path, "w", encoding="utf-8") as handle:
                handle.write(sample)
            trades = self.mod.parse_trade_csv(csv_path)
            m = self.mod.compute_metrics(trades)
        self.assertEqual(m["count"], 3)
        self.assertEqual(m["wins"], 2)
        self.assertEqual(m["losses"], 1)
        self.assertEqual(m["net_pnl"], 2.0)
        self.assertEqual(m["profit_factor"], 3.0)
        self.assertEqual(m["avg_win"], 1.5)
        self.assertEqual(m["avg_loss"], 1.0)
        self.assertEqual(m["payoff_ratio"], 1.5)
        self.assertEqual(m["expectancy"], 0.67)
        self.assertEqual(m["worst_trade"], -1.0)
        self.assertEqual(m["max_dd"], 1.0)
        self.assertEqual(m["reasons"]["take profit"], 2)
        self.assertEqual(m["reasons"]["stop loss"], 1)
        self.assertEqual(m["daily_pnl"], {"2026.12.02": 2.0})

    def test_parse_skip_reasons_from_status_log(self):
        sample = (
            "2026.12.10 16:14 | flat | no downside pivotal break\n"
            "2026.12.10 16:15 | flat | no downside pivotal break\n"
            "2026.12.10 16:16 | flat | volume does not confirm\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            log_path = os.path.join(tmp, "status.log")
            with open(log_path, "w", encoding="utf-8") as handle:
                handle.write(sample)
            skips = self.mod.parse_skip_reasons(log_path)
        self.assertEqual(skips["no downside pivotal break"], 2)
        self.assertEqual(skips["volume does not confirm"], 1)

    def test_missing_files_return_empty_metrics(self):
        self.assertEqual(self.mod.parse_trade_csv(None), [])
        self.assertEqual(self.mod.compute_metrics([])["count"], 0)
        self.assertEqual(self.mod.parse_skip_reasons(None), {})

    def test_main_json_outputs_parseable_payload(self):
        import io
        import json
        from contextlib import redirect_stdout
        buf = io.StringIO()
        with redirect_stdout(buf):
            rc = self.mod.main(["--csv", "", "--log", "", "--json"])
        self.assertEqual(rc, 0)
        payload = json.loads(buf.getvalue())
        self.assertEqual(payload["metrics"]["count"], 0)
        self.assertEqual(payload["skip_reasons"], {})


if __name__ == "__main__":
    unittest.main()
