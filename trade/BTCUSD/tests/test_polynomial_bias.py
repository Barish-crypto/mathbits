"""Kiểm fit bậc n và cổng hướng trên 7 nến H1."""

import unittest

from polynomial_bias import (
    WINDOW,
    assess_bias,
    derivative_at,
    fit_polynomial,
    polynomial_value,
    solve_linear,
)


class SolveLinearTest(unittest.TestCase):
    def test_two_by_two(self):
        solution = solve_linear([[2.0, 1.0], [1.0, 3.0]], [5.0, 10.0])
        self.assertAlmostEqual(solution[0], 1.0)
        self.assertAlmostEqual(solution[1], 3.0)


class PolynomialBiasTest(unittest.TestCase):
    def test_exact_quadratic_allows_long(self):
        closes = [99000 + 80 * x + 15 * x * x for x in range(WINDOW)]
        result = assess_bias(closes)
        self.assertEqual(result["degree"], 2)
        self.assertEqual(result["bias"], "long")
        self.assertAlmostEqual(result["coeffs"][0], 99000.0, places=4)
        self.assertAlmostEqual(result["coeffs"][1], 80.0, places=4)
        self.assertAlmostEqual(result["coeffs"][2], 15.0, places=4)
        self.assertAlmostEqual(derivative_at(result["coeffs"], 6), 260.0, places=4)
        self.assertAlmostEqual(polynomial_value(result["coeffs"], 6), 100020.0, places=4)
        self.assertAlmostEqual(result["slope_pct"], 260.0 / 100020.0, places=6)
        self.assertGreaterEqual(result["slope_pct"], 0.0015)
        self.assertLess(result["rmse_pct"], 1e-9)

    def test_exact_negative_slope_allows_short(self):
        closes = [100020 - 260 * (x - 6) for x in range(WINDOW)]
        # Đường thẳng giảm 260 USDT mỗi nến, kết thúc tại 100020.
        # Độ dốc ≈ -0,260% nên cửa short mở.
        result = assess_bias(closes)
        self.assertEqual(result["bias"], "short")
        self.assertLessEqual(result["slope_pct"], -0.0015)

    def test_flat_closes_stand_aside(self):
        result = assess_bias([100000.0] * WINDOW)
        self.assertEqual(result["bias"], "dung_ngoai")
        self.assertLess(abs(result["slope_pct"]), 0.0015)

    def test_spike_drops_degree_to_one(self):
        closes = [100000.0, 100000.0, 100000.0, 130000.0, 100000.0, 100000.0, 100000.0]
        result = assess_bias(closes)
        self.assertEqual(result["degree"], 1)
        coeffs = fit_polynomial(closes, 2)
        rmse = _rmse(closes, coeffs)
        self.assertGreater(rmse, 0.002)

    def test_window_must_be_seven_positive_closes(self):
        with self.assertRaises(ValueError):
            assess_bias([100000.0] * 6)
        with self.assertRaises(ValueError):
            assess_bias([100000.0] * 5 + [0.0, 100000.0])


def _rmse(closes, coeffs) -> float:
    from polynomial_bias import rmse_pct

    return rmse_pct(closes, coeffs)


if __name__ == "__main__":
    unittest.main()
