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

    def test_one_thousandth_lot_of_100oz_fits_the_m1_median(self):
        spec = spec_by_name("Hypothetical")
        self.assertFalse(spec["published"])
        ok, loss = fit.fits(spec, fit.STOPS["M1 sketch median"])
        self.assertTrue(ok)
        self.assertAlmostEqual(loss, 0.458, places=3)

    def test_hfm_cent_minimum_fits_every_measured_stop(self):
        spec = spec_by_name("HFM")
        self.assertTrue(spec["published"])
        self.assertAlmostEqual(fit.ounces_at_minimum(spec), 0.01)
        for label, dist in fit.STOPS.items():
            ok, loss = fit.fits(spec, dist)
            self.assertTrue(ok, label)
            self.assertLessEqual(loss, fit.BUDGET_USD)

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
        self.assertAlmostEqual(fit.account_cap(3.0, "USD"), 3.0)
        self.assertAlmostEqual(fit.account_cap(3.0, "USC"), 300.0)
        # 0.01 oz moving 4.58 is 0.0458 USD, which is 4.58 cents.
        loss_cents = 4.58
        self.assertGreater(loss_cents, fit.account_cap(3.0, "USD"))
        self.assertLess(loss_cents, fit.account_cap(3.0, "USC"))


if __name__ == "__main__":
    unittest.main()
