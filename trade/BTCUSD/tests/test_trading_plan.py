"""Kiểm playbook BTC 100 USDT còn đủ quy tắc đã chốt."""

import unittest
from pathlib import Path

PLAN = Path(__file__).resolve().parents[1] / "TRADING_PLAN.md"


def load_plan() -> str:
    text = PLAN.read_text(encoding="utf-8")
    if not text.strip():
        raise AssertionError("TRADING_PLAN.md đang trống")
    return text


class TradingPlanTest(unittest.TestCase):
    def test_plan_file_exists(self):
        self.assertTrue(PLAN.is_file())

    def test_daily_caps_and_risk(self):
        text = load_plan()
        for phrase in (
            "100 USDT",
            "+10 USDT",
            "−3 USDT",
            "+6 USDT",
            "1 USDT",
            "0,5 USDT",
            "90 USDT",
            "80 USDT",
            "130 USDT",
            "5x",
            "2 lệnh mới/ngày",
            "isolated",
        ):
            with self.subTest(phrase=phrase):
                self.assertIn(phrase, text)

    def test_size_formula_and_skip_rule(self):
        text = load_plan()
        self.assertIn("qty_BTC = risk_USDT / (gia_BTC * stop_phan_tram)", text)
        self.assertIn("ky_quy_isolated ≈ notional / 5", text)
        self.assertIn("50 USDT", text)
        self.assertIn("0,25%–0,60%", text)

    def test_setup_and_checklist(self):
        text = load_plan()
        for phrase in (
            "EMA20",
            "HH/HL",
            "LH/LL",
            "M15",
            "1,5R",
            "3R",
            "Checklist trước lệnh",
            "20:00–23:30",
            "CPI, FOMC, NFP",
            "0,03%",
        ):
            with self.subTest(phrase=phrase):
                self.assertIn(phrase, text)
        self.assertIn("Không martingale.", text)
        self.assertIn("Không grid.", text)
        self.assertIn(
            "P(x) = a_n x^n + a_{n-1} x^{n-1} + ... + a_1 x + a_0",
            text,
        )
        self.assertIn("huong=long bac=2 do_doc_pct=0.260 rmse_pct=0.000", text)
        self.assertIn("0,20%", text)
        self.assertIn("0,25%", text)

    def test_worked_example_matches_risk_math(self):
        """BTC 100.000, stop 0,40%, risk 1 USDT → 0,0025 BTC, TP cộng dồn 2,25 USDT."""
        price = 100_000
        stop_pct = 0.004
        risk = 1.0
        qty = risk / (price * stop_pct)
        self.assertEqual(qty, 0.0025)
        self.assertEqual(round(qty * price, 2), 250)
        self.assertEqual(qty * price / 5, 50)

        stop_price = price * (1 - stop_pct)
        self.assertEqual(stop_price, 99_600)
        one_r = price * stop_pct
        self.assertEqual(price + 1.5 * one_r, 100_600)
        self.assertEqual(price + 3 * one_r, 101_200)

        half = qty / 2
        pnl = half * (100_600 - price) + half * (101_200 - price)
        self.assertEqual(pnl, 2.25)

        text = load_plan()
        self.assertIn("0,0025 BTC", text)
        self.assertIn("100.600", text)
        self.assertIn("101.200", text)
        self.assertIn("+2,25 USDT", text)


if __name__ == "__main__":
    unittest.main()
