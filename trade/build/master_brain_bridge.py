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
import time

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
DEFAULT_NEWS_CSV = os.path.join(ROOT, "news_blackout.csv")
NEWS_BLACKOUT_MIN = 30
NEWS_REDUCE_RISK_MIN = 60
EA_HEARTBEAT_LIMIT_SEC = 300  # 5 minutes without EA status log update -> STALE
DEFAULT_EA_LOGS = (
    ("DOW_LIVERMORE_XAU", "DOW_LIVERMORE_XAU_status.log"),
    ("GOLD_SCALPER_V2", "GOLD_SCALPER_V2.log"),
)


def evaluate_ea_heartbeat(log_path, now_utc, max_age_sec=EA_HEARTBEAT_LIMIT_SEC, ea_name=None):
    if not log_path or not os.path.exists(log_path):
        res = {"status": "MISSING", "age_sec": None, "last_line": None}
        if ea_name:
            res["ea"] = ea_name
        return res
    try:
        mtime = os.path.getmtime(log_path)
        age_sec = max(0, round(now_utc.timestamp() - mtime))
        last_line = None
        with open(log_path, "r", encoding="utf-8", errors="ignore") as handle:
            for raw in handle:
                line = raw.strip()
                if line:
                    last_line = line
        if last_line and len(last_line) > 200:
            last_line = last_line[:200]
        res = {
            "status": "ALIVE" if age_sec <= max_age_sec else "STALE",
            "age_sec": age_sec,
            "last_line": last_line,
        }
        if ea_name:
            res["ea"] = ea_name
        return res
    except OSError:
        res = {"status": "MISSING", "age_sec": None, "last_line": None}
        if ea_name:
            res["ea"] = ea_name
        return res


def evaluate_all_ea_heartbeats(data_path, now_utc, max_age_sec=EA_HEARTBEAT_LIMIT_SEC):
    """Inspect all known EA logs in MQL5\\Files and return (freshest, per_ea_map)."""
    per_ea = {}
    candidates = []
    for name, fname in DEFAULT_EA_LOGS:
        path = os.path.join(data_path, "MQL5", "Files", fname) if data_path else None
        hb = evaluate_ea_heartbeat(path, now_utc, max_age_sec=max_age_sec, ea_name=name)
        per_ea[name] = hb
        if hb["age_sec"] is not None:
            candidates.append(hb)
    if not candidates:
        return {"status": "MISSING", "age_sec": None, "last_line": None, "ea": None}, per_ea
    freshest = min(candidates, key=lambda item: item["age_sec"])
    return freshest, per_ea


def evaluate_news_csv(
    csv_path,
    now_utc,
    server_offset_hours=DEFAULT_SERVER_OFFSET_HOURS,
    blackout_min=NEWS_BLACKOUT_MIN,
    reduce_risk_min=NEWS_REDUCE_RISK_MIN,
):
    if not csv_path or not os.path.exists(csv_path):
        return "BLOCK_NEW_ENTRIES", "news_blackout.csv missing"
    stamps = []
    with open(csv_path, "r", encoding="ascii", errors="ignore") as handle:
        for raw in handle:
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            try:
                stamps.append(datetime.datetime.strptime(line, "%Y.%m.%d %H:%M"))
            except ValueError:
                continue
    if not stamps:
        return "BLOCK_NEW_ENTRIES", "no active events in news_blackout.csv"
    server_now = (now_utc + datetime.timedelta(hours=server_offset_hours)).replace(tzinfo=None)
    future = [t for t in stamps if t >= server_now]
    if not future:
        return "BLOCK_NEW_ENTRIES", "no future events in news_blackout.csv"
    window = datetime.timedelta(minutes=blackout_min)
    for t in stamps:
        if abs(t - server_now) <= window:
            return "BLOCK_NEW_ENTRIES", f"within +/-{blackout_min}m of {t.strftime('%Y.%m.%d %H:%M')} server time"
    next_event = min(future)
    if next_event - server_now <= datetime.timedelta(minutes=reduce_risk_min):
        mins = round((next_event - server_now).total_seconds() / 60)
        return "REDUCE_RISK", f"{mins}m before {next_event.strftime('%Y.%m.%d %H:%M')} server time"
    return "NORMAL", f"next event {next_event.strftime('%Y.%m.%d %H:%M')} server time"


TRADE_MODE_NAMES = {0: "DEMO", 1: "CONTEST", 2: "REAL"}


def mask_login(login):
    text = str(login)
    return "****" + text[-4:] if len(text) > 4 else "****"


def server_to_utc(epoch, offset_hours):
    return datetime.datetime.fromtimestamp(epoch - offset_hours * 3600, UTC)


def evaluate_session(now_utc, server_offset_hours=DEFAULT_SERVER_OFFSET_HOURS):
    """Classify the active XAUUSD trading session from UTC and broker server time."""
    wd = now_utc.weekday()  # Mon=0 .. Sun=6
    if wd == 5 or (wd == 6 and now_utc.hour < 22) or (wd == 4 and now_utc.hour >= 22):
        return "WEEKEND"
    server_hour = (now_utc + datetime.timedelta(hours=server_offset_hours)).hour
    if server_hour in (23, 0):
        return "ROLLOVER_BREAK"
    h = now_utc.hour
    if 13 <= h < 17:
        return "LONDON_NY_OVERLAP"
    if 8 <= h < 13:
        return "LONDON"
    if 17 <= h < 21:
        return "NEW_YORK"
    return "ASIA"


def evaluate_risk_budget(
    equity,
    m1_atr_points,
    risk_pct=3.0,
    nominal_cap_usd=5.0,
    min_lot_usd_per_pt=0.01,
    spread_points=None,
    max_spread_points=50,
):
    """Check whether a 0.01-lot 1.0x M1-ATR stop fits inside min(equity*risk%, nominal_cap) and spread limit."""
    spread_ok = None if spread_points is None else (spread_points <= max_spread_points)
    if equity is None or equity <= 0 or m1_atr_points is None or m1_atr_points <= 0:
        return {
            "effective_cap_usd": None,
            "m1_atr_stop_usd": None,
            "m1_affordable": None,
            "spread_points": spread_points,
            "spread_ok": spread_ok,
        }
    cap = round(min(equity * risk_pct / 100.0, nominal_cap_usd), 2)
    stop_usd = round(m1_atr_points * min_lot_usd_per_pt, 2)
    return {
        "effective_cap_usd": cap,
        "m1_atr_stop_usd": stop_usd,
        "m1_affordable": stop_usd <= cap,
        "spread_points": spread_points,
        "spread_ok": spread_ok,
    }


def evaluate_maintenance_readiness(snap):
    """Evaluate automated Exit Conditions 2-6 for turning OFF Maintenance Mode."""
    blockers = []
    if snap.get("mt5_connection") != "Connected":
        blockers.append(f"mt5_connection={snap.get('mt5_connection')}")
    if snap.get("market_data_status") != "Fresh & Synchronized":
        blockers.append(f"market_data_status={snap.get('market_data_status')}")
    if snap.get("news_control_state") not in ("NORMAL", "REDUCE_RISK"):
        blockers.append(f"news_control_state={snap.get('news_control_state')}")
    if snap.get("monitoring_status") != "HEALTHY":
        blockers.append(f"monitoring_status={snap.get('monitoring_status')}")
    if snap.get("reconciliation_status") != "MATCHED":
        blockers.append(f"reconciliation_status={snap.get('reconciliation_status')}")
    acct = snap.get("account") or {}
    if acct.get("trade_allowed") is not True or (acct.get("equity") or 0) <= 0:
        blockers.append("risk_engine_or_account_not_ready")
    return {
        "ready_for_user_disable": len(blockers) == 0,
        "blockers": blockers,
    }


def unavailable(reason, now):
    snap = {
        "generated_utc": now.isoformat(),
        "mt5_connection": "Unavailable",
        "market_data_status": "Unavailable",
        "monitoring_status": "Unavailable",
        "reconciliation_status": "UNVERIFIED",
        "news_control_state": "BLOCK_NEW_ENTRIES",
        "errors": [reason],
    }
    snap["maintenance_exit_check"] = evaluate_maintenance_readiness(snap)
    return snap


def collect(
    api,
    symbol=DEFAULT_SYMBOL,
    server_offset_hours=DEFAULT_SERVER_OFFSET_HOURS,
    now=None,
    news_csv=DEFAULT_NEWS_CSV,
    ea_log=None,
):
    now = now or datetime.datetime.now(UTC)
    if api is None:
        return unavailable("MetaTrader5 package not installed", now)
    if not api.initialize():
        return unavailable(f"terminal not reachable: {api.last_error()}", now)
    try:
        return _read(api, symbol, server_offset_hours, now, news_csv, ea_log)
    finally:
        api.shutdown()


def _summarize_positions(raw_positions):
    if raw_positions is None:
        return None
    buy_lots = 0.0
    sell_lots = 0.0
    floating_pnl = 0.0
    for pos in raw_positions:
        vol = float(getattr(pos, "volume", 0.0))
        ptype = int(getattr(pos, "type", 0))
        if ptype == 0:
            buy_lots += vol
        else:
            sell_lots += vol
        floating_pnl += float(getattr(pos, "profit", 0.0))
    return {
        "count": len(raw_positions),
        "buy_lots": round(buy_lots, 2),
        "sell_lots": round(sell_lots, 2),
        "net_lots": round(buy_lots - sell_lots, 2),
        "floating_pnl": round(floating_pnl, 2),
    }


def _ema(values, period):
    if len(values) < period:
        return None
    k = 2.0 / (period + 1)
    ema = sum(values[:period]) / period
    for v in values[period:]:
        ema = v * k + ema * (1.0 - k)
    return ema


def _atr14_points(rates, point):
    if len(rates) < 15 or point <= 0:
        return None
    trs = []
    for i in range(1, len(rates)):
        high = float(rates[i]["high"])
        low = float(rates[i]["low"])
        prev_close = float(rates[i - 1]["close"])
        trs.append(max(high - low, abs(high - prev_close), abs(low - prev_close)))
    if len(trs) < 14:
        return None
    return round((sum(trs[-14:]) / 14.0) / point, 1)


def _has_ohlc(bar):
    if isinstance(bar, dict):
        return "close" in bar and "high" in bar and "low" in bar
    names = getattr(getattr(bar, "dtype", None), "names", None)
    return bool(names and "close" in names and "high" in names and "low" in names)


def _analyze_tf(rates, point):
    if rates is None or len(rates) == 0:
        return None
    closes = [float(r["close"]) for r in rates]
    highs = [float(r["high"]) for r in rates]
    lows = [float(r["low"]) for r in rates]
    last_close = closes[-1]
    ema20 = _ema(closes, 20)
    ema50 = _ema(closes, 50)
    if ema20 is not None and ema50 is not None:
        if last_close > ema20 > ema50:
            bias = "BULLISH"
        elif last_close < ema20 < ema50:
            bias = "BEARISH"
        else:
            bias = "NEUTRAL"
    else:
        bias = "INSUFFICIENT_BARS"
    lookback = min(20, len(highs))
    return {
        "close": round(last_close, 2),
        "ema20": round(ema20, 2) if ema20 is not None else None,
        "ema50": round(ema50, 2) if ema50 is not None else None,
        "bias": bias,
        "atr14_points": _atr14_points(rates, point),
        "swing_high_20": round(max(highs[-lookback:]), 2),
        "swing_low_20": round(min(lows[-lookback:]), 2),
    }


def _read(api, symbol, offset, now, news_csv, ea_log=None):
    info = api.account_info()
    term = api.terminal_info()
    tick = api.symbol_info_tick(symbol)
    sym = api.symbol_info(symbol)
    raw_positions = api.positions_get(symbol=symbol) if hasattr(api, "positions_get") else None
    news_state, news_detail = evaluate_news_csv(news_csv, now, offset)
    if ea_log is not None:
        ea_hb = evaluate_ea_heartbeat(ea_log, now)
        ea_hbs = None
    else:
        data_path = getattr(term, "data_path", None) if term is not None else None
        ea_hb, ea_hbs = evaluate_all_ea_heartbeats(data_path, now)

    snap = {
        "generated_utc": now.isoformat(),
        "mt5_connection": "Connected",
        "symbol": symbol,
        "server_offset_hours": offset,
        "session": evaluate_session(now, offset),
        "news_control_state": news_state,
        "news_detail": news_detail,
        "ea_heartbeat": ea_hb,
        "errors": [],
    }
    if ea_hbs is not None:
        snap["ea_heartbeats"] = ea_hbs
    trade_allowed = bool(term.trade_allowed) if term is not None else None
    if info is not None:
        raw_mode = getattr(info, "trade_mode", None)
        snap["account"] = {
            "login_masked": mask_login(info.login),
            "server": info.server,
            "trade_mode": TRADE_MODE_NAMES.get(raw_mode, "UNKNOWN"),
            "currency": info.currency,
            "balance": info.balance,
            "equity": info.equity,
            "margin_free": info.margin_free,
            "trade_allowed": trade_allowed,
        }
    else:
        snap["errors"].append("account_info unavailable")

    pos_summary = _summarize_positions(raw_positions)
    if pos_summary is not None:
        snap["positions"] = pos_summary
    else:
        snap["errors"].append("positions_get unavailable")

    snap["reconciliation_status"] = (
        "MATCHED" if (info is not None and pos_summary is not None) else "UNVERIFIED"
    )

    if tick is None or sym is None:
        snap["market_data_status"] = "Unavailable"
        snap["monitoring_status"] = "DEGRADED"
        snap["errors"].append(f"symbol {symbol} unavailable")
        snap["maintenance_exit_check"] = evaluate_maintenance_readiness(snap)
        return snap

    tick_lag = (now - server_to_utc(tick.time, offset)).total_seconds()
    snap["price"] = {
        "bid": tick.bid,
        "ask": tick.ask,
        "spread_points": round((tick.ask - tick.bid) / sym.point),
    }
    snap["tick_lag_sec"] = round(tick_lag)

    bars = {}
    mtf = {}
    bull_count = 0
    bear_count = 0
    for name, period in BAR_PERIODS.items():
        rates = api.copy_rates_from_pos(symbol, getattr(api, "TIMEFRAME_" + name), 1, 60)
        if rates is None or len(rates) == 0:
            bars[name] = None
            mtf[name] = None
            continue
        last_bar = rates[-1]
        close_utc = server_to_utc(int(last_bar["time"]), offset) + datetime.timedelta(seconds=period)
        bars[name] = {"closed_utc": close_utc.isoformat(), "age_sec": round((now - close_utc).total_seconds())}
        if _has_ohlc(last_bar):
            tf_info = _analyze_tf(rates, sym.point)
            mtf[name] = tf_info
            if tf_info["bias"] == "BULLISH":
                bull_count += 1
            elif tf_info["bias"] == "BEARISH":
                bear_count += 1
        else:
            mtf[name] = None
    snap["closed_bars"] = bars
    snap["mtf_summary"] = mtf
    snap["mtf_alignment"] = {
        "bullish": bull_count,
        "bearish": bear_count,
        "total": len(BAR_PERIODS),
        "dominant": "BULLISH" if bull_count > bear_count else ("BEARISH" if bear_count > bull_count else "NEUTRAL"),
    }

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
    healthy = (
        snap["market_data_status"] == "Fresh & Synchronized"
        and snap["reconciliation_status"] == "MATCHED"
        and trade_allowed is True
    )
    snap["monitoring_status"] = "HEALTHY" if healthy else "DEGRADED"
    m1_atr = (mtf.get("M1") or {}).get("atr14_points")
    eq = info.equity if info is not None else None
    sp = (snap.get("price") or {}).get("spread_points")
    snap["risk_budget_check"] = evaluate_risk_budget(eq, m1_atr, spread_points=sp)
    snap["maintenance_exit_check"] = evaluate_maintenance_readiness(snap)
    return snap


def write_snapshot(snap, path=OUT, retries=3, retry_delay=0.05):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as handle:
        json.dump(snap, handle, ensure_ascii=False, indent=2)
    last_err = None
    for attempt in range(max(1, retries)):
        try:
            os.replace(tmp, path)
            return
        except PermissionError as exc:
            last_err = exc
            if attempt + 1 < retries:
                time.sleep(retry_delay)
    raise last_err


def format_status_line(snap, out_path):
    ea_st = (snap.get("ea_heartbeat") or {}).get("status", "N/A")
    mode = (snap.get("account") or {}).get("trade_mode", "UNKNOWN")
    sess = snap.get("session", "UNKNOWN")
    aff = (snap.get("risk_budget_check") or {}).get("m1_affordable")
    budget = "OK" if aff is True else ("OVER" if aff is False else "N/A")
    return (
        f"{snap['mt5_connection']} | mode={mode} | session={sess} "
        f"| data={snap['market_data_status']} | monitor={snap['monitoring_status']} "
        f"| news={snap['news_control_state']} | ea={ea_st} | budget={budget} -> {out_path}"
    )


def main(argv=None):
    parser = argparse.ArgumentParser(description="Write a read-only MT5 snapshot for the Master Brain.")
    parser.add_argument("--symbol", default=DEFAULT_SYMBOL)
    parser.add_argument("--server-offset-hours", type=int, default=DEFAULT_SERVER_OFFSET_HOURS)
    parser.add_argument("--news-csv", default=DEFAULT_NEWS_CSV)
    parser.add_argument("--ea-log", default=None)
    parser.add_argument("--out", default=OUT)
    parser.add_argument("--loop-sec", type=int, default=0, help="If > 0, repeat every N seconds.")
    args = parser.parse_args(argv)
    while True:
        try:
            snap = collect(mt5, args.symbol, args.server_offset_hours, news_csv=args.news_csv, ea_log=args.ea_log)
            write_snapshot(snap, args.out)
            print(format_status_line(snap, args.out), flush=True)
        except KeyboardInterrupt:
            return 0
        except Exception as exc:
            print(f"ERROR: bridge tick failed: {exc}", file=sys.stderr, flush=True)
            if args.loop_sec <= 0:
                return 1
        if args.loop_sec <= 0:
            break
        time.sleep(args.loop_sec)
    return 0


if __name__ == "__main__":
    sys.exit(main())
