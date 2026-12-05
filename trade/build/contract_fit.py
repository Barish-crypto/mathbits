"""Feasibility of XAUUSD contract specs against a 0.25 USD risk budget.

Stop distances are the medians measured on 5 Dec 2026 from the gold files
then in build/ (daily ATR, hourly ATR, and a daily-to-M1 random-walk sketch).
Contract rows are the published specifications checked that day. A row marked
published=False was not found on a broker specification page and is only a
comparison. Volume below a symbol minimum is refused.
"""
from __future__ import annotations

BUDGET_USD = 0.25
PRICE = 4000.0

# Price distance of the stop, in dollars of the gold quote.
STOPS = {
    "M1 sketch median": 4.58,
    "H1 1.5 ATR median": 24.84,
    "D1 1.5 ATR median": 22.45,
    "D1 1.5 ATR 90th": 57.83,
    "Donchian early median": 11.30,
    "Donchian later median": 28.39,
}

# spread_price is the quoted gold spread in price units when the page states it.
# margin_frac is margin / notional when the page states it.
SPECS = [
    {
        "name": "Standard 100 oz, min 0.01",
        "source": "Exness commodities page, IC Markets, Pepperstone, HFM Premium/Pro",
        "contract_oz": 100.0,
        "vol_min": 0.01,
        "vol_step": 0.01,
        "published": True,
        "spread_price": None,
        "margin_frac": 1.0 / 500.0,
    },
    {
        "name": "Hypothetical 0.001 of a 100 oz contract",
        "source": "Not on the Exness, HFM, IC Markets, Pepperstone, FXCC, NordFX or Vanto pages checked",
        "contract_oz": 100.0,
        "vol_min": 0.001,
        "vol_step": 0.001,
        "published": False,
        "spread_price": None,
        "margin_frac": 1.0 / 500.0,
    },
    {
        "name": "HFM Cent, 1 oz lot, min 0.01",
        "source": "https://www.hfmbrok.com/en/trading-instruments/single-product?symbol=XAUUSD",
        "contract_oz": 1.0,
        "vol_min": 0.01,
        "vol_step": 0.01,
        "published": True,
        "spread_price": 0.32,
        "margin_frac": 0.0005,
    },
]


def min_loss_usd(spec, stop_distance):
    """Real USD lost at the symbol minimum if gold moves stop_distance."""
    return spec["vol_min"] * spec["contract_oz"] * stop_distance


def ounces_at_minimum(spec):
    return spec["vol_min"] * spec["contract_oz"]


def margin_usd(spec, price=PRICE):
    return ounces_at_minimum(spec) * price * spec["margin_frac"]


def normalize_volume(requested, spec):
    """Return a legal volume, or None. Never raises a size to the minimum and never goes below it."""
    step = spec["vol_step"]
    minimum = spec["vol_min"]
    if requested + 1e-12 < minimum or step <= 0.0:
        return None
    steps = int((requested + 1e-12) // step)
    volume = steps * step
    if volume + 1e-12 < minimum:
        return None
    return volume


def fits(spec, stop_distance, budget_usd=BUDGET_USD):
    loss = min_loss_usd(spec, stop_distance)
    return loss <= budget_usd + 1e-12, loss


def account_cap(usd_limit, currency):
    """Keep a dollar limit equal to the same dollars when the balance is in cents."""
    if currency in ("USC", "EUC", "GBC", "CHC", "AUC", "CAC", "NZC"):
        return usd_limit * 100.0
    return usd_limit


def report():
    lines = []
    lines.append("budget %.2f USD. Leverage changes margin, not the loss at the stop." % BUDGET_USD)
    lines.append("")
    for spec in SPECS:
        oz = ounces_at_minimum(spec)
        lines.append("%s" % spec["name"])
        lines.append("  source: %s" % spec["source"])
        lines.append("  published=%s  min exposure=%.4f oz  margin at %.0f=%.4f USD" % (
            spec["published"], oz, PRICE, margin_usd(spec)))
        if spec["spread_price"] is not None:
            lines.append("  spread %.2f price costs %.4f USD at the minimum" % (
                spec["spread_price"], spec["spread_price"] * oz))
        for label, dist in STOPS.items():
            ok, loss = fits(spec, dist)
            lines.append("  %-24s stop %6.2f  loss %8.4f USD  %s" % (
                label, dist, loss, "FITS" if ok else "NO TRADE"))
        lines.append("")
    text = "\n".join(lines)
    print(text)
    return text


if __name__ == "__main__":
    report()
