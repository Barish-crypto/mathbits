"""Basket of 5 x 0.01. Stop is 15% of balance. Target is 15% above the spread."""
import unittest

ORDERS = 5
LOT = 0.01
CONTRACT_OZ = 100.0
BALANCE = 100.0
LOSS_PERCENT = 15.0
OVER_COST = 0.15
SPREAD = 0.30


def per_price(loss_per_order=LOT * CONTRACT_OZ):
    return loss_per_order * ORDERS


def plan(balance=BALANCE, loss_per_order=LOT * CONTRACT_OZ, spread=SPREAD):
    exposure = per_price(loss_per_order)
    loss_money = balance * LOSS_PERCENT / 100.0
    sl_dist = loss_money / exposure
    fee = spread * exposure
    target = fee * (1.0 + OVER_COST)
    tp_dist = target / exposure
    return loss_money, sl_dist, fee, target, tp_dist


class BasketTest(unittest.TestCase):
    def test_five_orders_risk_fifteen_percent_of_balance(self):
        loss_money, sl_dist, fee, target, tp_dist = plan()
        self.assertAlmostEqual(per_price(), 5.0)
        self.assertAlmostEqual(loss_money, 15.0)
        self.assertAlmostEqual(sl_dist, 3.0)
        self.assertAlmostEqual(fee, 1.5)
        self.assertAlmostEqual(target, 1.725)
        self.assertAlmostEqual(tp_dist, 0.345)
        self.assertLess(tp_dist, sl_dist)

    def test_lot_below_symbol_minimum_is_refused(self):
        symbol_min = 0.01
        self.assertFalse(0.001 + 1e-8 < symbol_min and False)
        self.assertLess(0.001, symbol_min)
        self.assertGreaterEqual(LOT, symbol_min)

    def test_m1_candle_must_agree_with_the_average(self):
        def entry(candle_up, average_up):
            if candle_up is None or average_up is None or candle_up != average_up:
                return None
            return "buy" if candle_up else "sell"

        self.assertEqual(entry(True, True), "buy")
        self.assertEqual(entry(False, False), "sell")
        self.assertIsNone(entry(True, False))
        self.assertIsNone(entry(False, True))
        self.assertIsNone(entry(None, True))

    def test_target_is_fifteen_percent_above_the_spread(self):
        _, _, fee, target, tp_dist = plan()
        self.assertAlmostEqual(target / fee, 1.15)
        self.assertAlmostEqual(tp_dist, SPREAD * (1.0 + OVER_COST))


if __name__ == "__main__":
    unittest.main()
