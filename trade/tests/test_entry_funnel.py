"""The funnel tool must agree with the EA's own arithmetic, not with a guess."""
import os
import sys
import tempfile
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "build"))

import entry_funnel as ef  # noqa: E402

LOG = """\
[2026.12.07 02:55:45] [INFO] === GOLD SCALPER V6 started ===
[2026.12.07 02:56:00] [INFO] Preservation profile: risk=3.00% dailyLoss=9.00
[2026.12.07 02:57:00] [SKIP] M1 BOS not confirmed
[2026.12.07 02:58:00] [SKIP] M1 BOS not confirmed
[2026.12.07 02:59:00] [SKIP] M1 retest not confirmed
[2026.12.07 03:00:00] [SKIP] M1 ATR 786.0 points outside [20, 600]
[2026.12.07 03:01:00] [SKIP] Waiting for an M5 liquidity sweep
[2026.12.07 03:02:00] [SKIP] Min lot loss 5.6571 USD at stop 5.65714 exceeds budget 4.8204 USD - NO TRADE
"""


class FunnelTest(unittest.TestCase):
    def setUp(self):
        handle = tempfile.NamedTemporaryFile("w", suffix=".log", delete=False,
                                            encoding="utf-8")
        handle.write(LOG)
        handle.close()
        self.path = handle.name

    def tearDown(self):
        os.unlink(self.path)

    def test_groups_separate_chain_from_money(self):
        self.assertEqual(ef.group_of("M1 BOS not confirmed"), "Chain")
        self.assertEqual(ef.group_of("M1 confirmation candle rejected"), "Chain")
        self.assertEqual(ef.group_of("Min lot loss 5.65 USD"), "Money")
        self.assertEqual(ef.group_of("M1 ATR 700.0 points outside [20, 600]"), "Volatility")
        self.assertEqual(ef.group_of("Market data stale: symbol time lag 1260 s"), "Data")
        self.assertEqual(ef.group_of("Waiting for an M5 liquidity sweep"), "Setup")
        self.assertEqual(ef.group_of("Livermore setup rejected: D1/H1 trend neutral"), "Livermore")

    def test_counts_only_the_last_session(self):
        lines = [
            "[2026.12.07 01:00:00] [SKIP] M1 BOS not confirmed",
            "[2026.12.07 02:55:45] [INFO] === GOLD SCALPER V6 started ===",
            "[2026.12.07 02:57:00] [SKIP] M1 retest not confirmed",
        ]
        counts = ef.funnel(ef.last_session(lines))
        self.assertEqual(sum(counts.values()), 1)
        self.assertIn("M1 retest not confirmed", counts)

    def test_budget_is_the_weaker_of_risk_percent_and_the_usd_cap(self):
        # 160.68 USD at 3% is 4.82, below the 5.00 cap, so risk% binds.
        info = ef.arithmetic(160.68, 3.0, 5.0, 1.5, 0.01)
        self.assertAlmostEqual(info["budget"], 4.8204, places=4)
        self.assertAlmostEqual(info["effective"], 4.8204, places=4)
        self.assertEqual(info["binding"], "risk%")
        self.assertAlmostEqual(info["atr_ceiling_points"], 321.0, places=0)

    def test_usd_cap_binds_once_equity_is_large(self):
        info = ef.arithmetic(2000.0, 3.0, 5.0, 1.5, 0.01)
        self.assertEqual(info["binding"], "MaxLossPerTradeUSD")
        self.assertAlmostEqual(info["effective"], 5.0, places=4)

    def test_more_equity_alone_never_fixes_a_fixed_usd_cap(self):
        rows = ef.ladder(3.0, 5.0, 1.5, 0.01, 3.771)
        self.assertTrue(all(not ok for _, _, _, _, ok, _ in rows))
        # The ceiling stops moving once the USD cap takes over.
        ceilings = {round(ceiling) for equity, _, ceiling, _, _, _ in rows if equity >= 200}
        self.assertEqual(ceilings, {333})

    def test_report_states_the_verdict_and_the_ladder(self):
        text = ef.build_markdown(self.path, point=0.01)
        self.assertIn("# Vì sao EA vào lệnh ít", text)
        self.assertIn("Không thể vào lệnh", text)
        self.assertIn("482 points", text)
        self.assertIn("InpRiskPercent` bị chặn cứng ở 3.0", text)
        # The grouped funnel must show the chain as the largest slice.
        self.assertIn("| Chain |", text)
        # A literal %% would mean a format string leaked into the report.
        self.assertNotIn("%%", text)


if __name__ == "__main__":
    unittest.main()
