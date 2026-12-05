"""Published contract specs against the 0.25 USD cap. No volume is invented."""
import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "build")))
import contract_fit as fit


def spec_by_name(fragment):
    for row in fit.SPECS:
        if fragment in row["name"]:
            return row
    raise KeyError(fragment)


class ContractFitTest(unittest.TestCase):
    def test_standard_minimum_misses_every_measured_stop(self):
        spec = spec_by_name("Standard")
        for dist in fit.STOPS.values():
            ok, loss = fit.fits(spec, dist)
            self.assertFalse(ok)
            self.assertGreater(loss, fit.BUDGET_USD)

    def test_one_thousandth_lot_of_100oz_still_misses_the_m1_median(self):
        spec = spec_by_name("Hypothetical")
        self.assertFalse(spec["published"])
        ok, loss = fit.fits(spec, fit.STOPS["M1 sketch median"])
        self.assertFalse(ok)
        self.assertAlmostEqual(loss, 0.458, places=3)

    def test_hfm_cent_minimum_fits_the_median_stops_and_not_the_wide_tail(self):
        spec = spec_by_name("HFM")
        self.assertTrue(spec["published"])
        self.assertAlmostEqual(fit.ounces_at_minimum(spec), 0.01)
        for label in ("M1 sketch median", "H1 1.5 ATR median", "D1 1.5 ATR median", "Donchian early median"):
            ok, loss = fit.fits(spec, fit.STOPS[label])
            self.assertTrue(ok, label)
            self.assertLessEqual(loss, fit.BUDGET_USD)
        for label in ("D1 1.5 ATR 90th", "Donchian later median"):
            ok, _ = fit.fits(spec, fit.STOPS[label])
            self.assertFalse(ok, label)

    def test_margin_is_not_what_rejects_the_standard_minimum(self):
        spec = spec_by_name("Standard")
        self.assertLess(fit.margin_usd(spec), 100.0)
        ok, _ = fit.fits(spec, fit.STOPS["M1 sketch median"])
        self.assertFalse(ok)

    def test_volume_below_the_symbol_minimum_is_refused(self):
        spec = spec_by_name("HFM")
        self.assertIsNone(fit.normalize_volume(0.001, spec))
        self.assertEqual(fit.normalize_volume(0.01, spec), 0.01)

    def test_cent_currency_keeps_the_same_dollar_cap(self):
        self.assertAlmostEqual(fit.account_cap(0.25, "USD"), 0.25)
        self.assertAlmostEqual(fit.account_cap(0.25, "USC"), 25.0)
        # 0.01 oz moving 4.58 is 0.0458 USD, which is 4.58 cents.
        loss_cents = 4.58
        self.assertGreater(loss_cents, fit.account_cap(0.25, "USD"))
        self.assertLess(loss_cents, fit.account_cap(0.25, "USC"))


if __name__ == "__main__":
    unittest.main()
