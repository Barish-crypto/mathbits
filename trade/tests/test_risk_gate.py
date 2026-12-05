"""Contract for GOLD_SCALPER_V2 PlanHonestStop.

The MQL function must keep this behaviour: the ATR stop is never shortened
so a minimum lot can fit a dollar budget. If that lot would lose more than
the budget, the trade is refused.
"""
import unittest

EQUITY = 100.0
RISK_PERCENT = 3.0
MAX_LOSS_USD = 3.0
MAX_TRADES = 5
RUNNER_R = 8.0
# 0.01 lot on a 100-oz XAUUSD contract loses 1 USD per 1.0 price unit.
USD_PER_PRICE = 1.0


def budget(equity=EQUITY, risk_percent=RISK_PERCENT, max_loss=MAX_LOSS_USD):
    pct = equity * risk_percent / 100.0
    if pct > 0.0 and pct < max_loss:
        return pct
    return max_loss


def plan_honest_stop(atr_dist, min_dist, entry, max_percent,
                     loss_per_price_unit, risk_budget_usd):
    if entry <= 0.0 or max_percent <= 0.0 or atr_dist <= 0.0:
        return False, 0.0, "ATR stop is not ready - NO TRADE"
    dist = atr_dist if atr_dist > min_dist else min_dist
    ceiling = entry * max_percent / 100.0
    if dist > ceiling:
        return False, 0.0, "percent - NO TRADE"
    if loss_per_price_unit <= 0.0 or risk_budget_usd <= 0.0:
        return False, 0.0, "budget - NO TRADE"
    loss_min = dist * loss_per_price_unit
    if loss_min > risk_budget_usd:
        return False, 0.0, "NO TRADE"
    return True, dist, ""


class RiskGateTest(unittest.TestCase):
    def test_budget_on_100_is_three_usd(self):
        self.assertAlmostEqual(budget(), 3.0)

    def test_wide_atr_stop_is_refused_and_not_shrunk(self):
        ok, dist, reason = plan_honest_stop(
            atr_dist=4.50, min_dist=0.02, entry=2650.0, max_percent=10.0,
            loss_per_price_unit=USD_PER_PRICE, risk_budget_usd=budget())
        self.assertFalse(ok)
        self.assertEqual(dist, 0.0)
        self.assertIn("NO TRADE", reason)

    def test_affordable_stop_keeps_the_atr_distance(self):
        ok, dist, reason = plan_honest_stop(
            atr_dist=0.10, min_dist=0.02, entry=2650.0, max_percent=10.0,
            loss_per_price_unit=USD_PER_PRICE, risk_budget_usd=budget())
        self.assertTrue(ok)
        self.assertAlmostEqual(dist, 0.10)
        self.assertEqual(reason, "")
        self.assertLessEqual(dist * USD_PER_PRICE, budget())

    def test_broker_minimum_wider_than_budget_is_refused(self):
        ok, dist, _ = plan_honest_stop(
            atr_dist=0.10, min_dist=4.00, entry=2650.0, max_percent=10.0,
            loss_per_price_unit=USD_PER_PRICE, risk_budget_usd=budget())
        self.assertFalse(ok)
        self.assertEqual(dist, 0.0)

    def test_stop_is_not_widened_to_avoid_a_loss(self):
        ok, dist, _ = plan_honest_stop(
            atr_dist=0.12, min_dist=0.02, entry=2650.0, max_percent=10.0,
            loss_per_price_unit=USD_PER_PRICE, risk_budget_usd=budget())
        self.assertTrue(ok)
        self.assertAlmostEqual(dist, 0.12)

    def test_perfect_day_is_120_usd_at_three_usd_risk(self):
        risk = budget()
        full_win = RUNNER_R * risk
        perfect = MAX_TRADES * full_win
        self.assertAlmostEqual(perfect, 120.0)
        after_one_loss = (MAX_TRADES - 1) * full_win - risk
        self.assertAlmostEqual(after_one_loss, 93.0)
        self.assertLess(after_one_loss, perfect)


if __name__ == "__main__":
    unittest.main()
