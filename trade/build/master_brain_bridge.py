"""Read-only MT5 snapshot for the Gold Master Brain.

Writes C:\\Project\\.cursor\\state\\market_snapshot.json from the running MT5
terminal: account summary, XAUUSD tick, spread, and last closed bars.

Safety: this module never places, modifies, or closes orders. It references no
order API, and a test pins that. When the terminal is closed or the package is
missing, the snapshot reports Unavailable, so the Master Brain stays in WAIT.

Broker time: MT5 timestamps are broker (server) time. The default offset is
GMT+2, which matches the demo broker confirmed in the terminal journal. Pass
--server-offset-hours if the broker moves to another zone (winter only, see README).
"""
import argparse
import datetime
import json
import os
import sys

try:
    import MetaTrader5 as mt5
except ImportError:  # the package is optional; the snapshot then says Unavailable
    mt5 = None

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
STATE_DIR = os.path.normpath(os.path.join(ROOT, "..", ".cursor", "state"))
OUT = os.path.join(STATE_DIR, "market_snapshot.json")
UTC = datetime.timezone.utc

TICK_LIMIT_SEC = 30  # same as InpMaxDataLatencySec in the EA
BAR_LIMIT_SEC = 90  # 60 + 30, same as the EA's last-closed-M1 check
BAR_PERIODS = {"M1": 60, "M5": 300, "M15": 900, "H1": 3600, "H4": 14400, "D1": 86400}
DEFAULT_SYMBOL = "XAUUSD"
DEFAULT_SERVER_OFFSET_HOURS = 2


def mask_login(login):
    text = str(login)
    return "****" + text[-4:] if len(text) > 4 else "****"


def server_to_utc(epoch, offset_hours):
    return datetime.datetime.fromtimestamp(epoch - offset_hours * 3600, UTC)


def unavailable(reason, now):
    return {
        "generated_utc": now.isoformat(),
        "mt5_connection": "Unavailable",
        "market_data_status": "Unavailable",
        "errors": [reason],
    }


def collect(api, symbol=DEFAULT_SYMBOL, server_offset_hours=DEFAULT_SERVER_OFFSET_HOURS, now=None):
    now = now or datetime.datetime.now(UTC)
    if api is None:
        return unavailable("MetaTrader5 package not installed", now)
    if not api.initialize():
        return unavailable(f"terminal not reachable: {api.last_error()}", now)
    try:
        return _read(api, symbol, server_offset_hours, now)
    finally:
        api.shutdown()


def _read(api, symbol, offset, now):
    info = api.account_info()
    term = api.terminal_info()
    tick = api.symbol_info_tick(symbol)
    sym = api.symbol_info(symbol)

    snap = {
        "generated_utc": now.isoformat(),
        "mt5_connection": "Connected",
        "symbol": symbol,
        "server_offset_hours": offset,
        "errors": [],
    }
    if info is not None:
        snap["account"] = {
            "login_masked": mask_login(info.login),
            "server": info.server,
            "currency": info.currency,
            "balance": info.balance,
            "equity": info.equity,
            "margin_free": info.margin_free,
            "trade_allowed": bool(term.trade_allowed) if term is not None else None,
        }
    else:
        snap["errors"].append("account_info unavailable")

    if tick is None or sym is None:
        snap["market_data_status"] = "Unavailable"
        snap["errors"].append(f"symbol {symbol} unavailable")
        return snap

    tick_lag = (now - server_to_utc(tick.time, offset)).total_seconds()
    snap["price"] = {
        "bid": tick.bid,
        "ask": tick.ask,
        "spread_points": round((tick.ask - tick.bid) / sym.point),
    }
    snap["tick_lag_sec"] = round(tick_lag)

    bars = {}
    for name, period in BAR_PERIODS.items():
        rates = api.copy_rates_from_pos(symbol, getattr(api, "TIMEFRAME_" + name), 1, 1)
        if rates is None or len(rates) == 0:
            bars[name] = None
            continue
        close_utc = server_to_utc(int(rates[0]["time"]), offset) + datetime.timedelta(seconds=period)
        bars[name] = {"closed_utc": close_utc.isoformat(), "age_sec": round((now - close_utc).total_seconds())}
    snap["closed_bars"] = bars

    reasons = []
    if tick_lag > TICK_LIMIT_SEC:
        reasons.append(f"tick lag {round(tick_lag)} s > {TICK_LIMIT_SEC} s")
    m1 = bars.get("M1")
    if m1 is None:
        reasons.append("last closed M1 bar unavailable")
    elif m1["age_sec"] > BAR_LIMIT_SEC:
        reasons.append(f"last closed M1 bar {m1['age_sec']} s old > {BAR_LIMIT_SEC} s")
    snap["market_data_status"] = "Stale" if reasons else "Fresh & Synchronized"
    snap["stale_reasons"] = reasons
    return snap


def write_snapshot(snap, path=OUT):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as handle:
        json.dump(snap, handle, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Write a read-only MT5 snapshot for the Master Brain.")
    parser.add_argument("--symbol", default=DEFAULT_SYMBOL)
    parser.add_argument("--server-offset-hours", type=int, default=DEFAULT_SERVER_OFFSET_HOURS)
    parser.add_argument("--out", default=OUT)
    args = parser.parse_args(argv)
    snap = collect(mt5, args.symbol, args.server_offset_hours)
    write_snapshot(snap, args.out)
    print(f"{snap['mt5_connection']} | market data: {snap['market_data_status']} -> {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
