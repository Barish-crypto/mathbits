"""Audit DOW_LIVERMORE_XAU trade history (CSV) and skip reasons (status log).

Computes exact closed-trade metrics (net P/L, profit factor, win rate, max
drawdown, breakdown by close reason) from DOW_LIVERMORE_XAU.csv and skip-gate
counts from DOW_LIVERMORE_XAU_status.log without fabricating any numbers.

Usage:
    python build/livermore_audit.py
    python build/livermore_audit.py --csv <path> --log <path>
"""
import argparse
import collections
import json
import os
import sys

TERMINAL = os.path.join(
    os.environ.get("APPDATA", ""),
    "MetaQuotes", "Terminal", "D0E8209F77C8CF37AD8BF550E51FF075",
)
DEFAULT_CSV = os.path.join(TERMINAL, "MQL5", "Files", "DOW_LIVERMORE_XAU.csv")
DEFAULT_LOG = os.path.join(TERMINAL, "MQL5", "Files", "DOW_LIVERMORE_XAU_status.log")


def parse_trade_csv(path):
    """Parse tab-delimited DOW_LIVERMORE_XAU.csv and return closed trade dicts."""
    if not path or not os.path.exists(path):
        return []
    trades = []
    with open(path, "r", encoding="utf-8", errors="ignore") as handle:
        for raw in handle:
            line = raw.strip()
            if not line:
                continue
            parts = line.split("\t")
            if len(parts) < 6:
                continue
            action = parts[1].strip().upper()
            if action != "CLOSE":
                continue
            try:
                profit = float(parts[5].strip())
                lots = float(parts[3].strip())
            except ValueError:
                continue
            trades.append({
                "time": parts[0].strip(),
                "reason": parts[2].strip(),
                "lots": lots,
                "profit": profit,
            })
    return trades


def compute_metrics(trades):
    """Compute PF, win rate, net P/L, max drawdown, and reason counts."""
    if not trades:
        return {
            "count": 0,
            "wins": 0,
            "losses": 0,
            "win_rate": 0.0,
            "gross_profit": 0.0,
            "gross_loss": 0.0,
            "avg_win": 0.0,
            "avg_loss": 0.0,
            "payoff_ratio": 0.0,
            "expectancy": 0.0,
            "worst_trade": 0.0,
            "net_pnl": 0.0,
            "profit_factor": 0.0,
            "max_dd": 0.0,
            "reasons": {},
            "daily_pnl": {},
        }
    wins = sum(1 for t in trades if t["profit"] > 0)
    losses = sum(1 for t in trades if t["profit"] < 0)
    gross_profit = sum(t["profit"] for t in trades if t["profit"] > 0)
    gross_loss = abs(sum(t["profit"] for t in trades if t["profit"] < 0))
    avg_win = gross_profit / wins if wins > 0 else 0.0
    avg_loss = gross_loss / losses if losses > 0 else 0.0
    payoff = round(avg_win / avg_loss, 3) if avg_loss > 0 else (float("inf") if avg_win > 0 else 0.0)
    net_pnl = sum(t["profit"] for t in trades)
    expectancy = net_pnl / len(trades)
    worst_trade = min(t["profit"] for t in trades)
    pf = round(gross_profit / gross_loss, 3) if gross_loss > 0 else (float("inf") if gross_profit > 0 else 0.0)

    cum = 0.0
    peak = 0.0
    max_dd = 0.0
    reasons = collections.Counter()
    daily = collections.defaultdict(float)
    for t in trades:
        cum += t["profit"]
        if cum > peak:
            peak = cum
        dd = peak - cum
        if dd > max_dd:
            max_dd = dd
        reasons[t["reason"]] += 1
        day = t["time"].split(" ")[0] if t.get("time") else "unknown"
        daily[day] += t["profit"]

    return {
        "count": len(trades),
        "wins": wins,
        "losses": losses,
        "win_rate": round(100.0 * wins / len(trades), 1),
        "gross_profit": round(gross_profit, 2),
        "gross_loss": round(gross_loss, 2),
        "avg_win": round(avg_win, 2),
        "avg_loss": round(avg_loss, 2),
        "payoff_ratio": payoff,
        "expectancy": round(expectancy, 2),
        "worst_trade": round(worst_trade, 2),
        "net_pnl": round(net_pnl, 2),
        "profit_factor": pf,
        "max_dd": round(max_dd, 2),
        "reasons": dict(reasons.most_common()),
        "daily_pnl": {d: round(v, 2) for d, v in sorted(daily.items())},
    }


def parse_skip_reasons(log_path):
    """Count trailing skip reasons from pipe-delimited status log lines."""
    if not log_path or not os.path.exists(log_path):
        return {}
    counts = collections.Counter()
    with open(log_path, "r", encoding="utf-8", errors="ignore") as handle:
        for raw in handle:
            line = raw.strip()
            if "|" not in line:
                continue
            reason = line.split("|")[-1].strip()
            if reason:
                counts[reason] += 1
    return dict(counts.most_common())


def main(argv=None):
    parser = argparse.ArgumentParser(description="Audit DOW_LIVERMORE_XAU trade CSV and status log.")
    parser.add_argument("--csv", default=DEFAULT_CSV)
    parser.add_argument("--log", default=DEFAULT_LOG)
    parser.add_argument("--json", action="store_true", help="emit machine-readable JSON")
    args = parser.parse_args(argv)

    trades = parse_trade_csv(args.csv)
    m = compute_metrics(trades)
    skips = parse_skip_reasons(args.log)

    if args.json:
        print(json.dumps({"metrics": m, "skip_reasons": skips}, ensure_ascii=False, indent=2))
        return 0

    print(
        f"Closed={m['count']} | W/L={m['wins']}/{m['losses']} ({m['win_rate']}%) "
        f"| Net={m['net_pnl']:+.2f} USD | PF={m['profit_factor']} | MaxDD={m['max_dd']:.2f} USD"
    )
    print(
        f"AvgWin={m['avg_win']:.2f} | AvgLoss={m['avg_loss']:.2f} "
        f"| Payoff={m['payoff_ratio']} | Exp={m['expectancy']:+.2f}/trade | Worst={m['worst_trade']:.2f} USD"
    )
    if m["reasons"]:
        print("Close reasons:", ", ".join(f"{k}={v}" for k, v in m["reasons"].items()))
    if m.get("daily_pnl"):
        print("Daily P/L:", ", ".join(f"{d}={v:+.2f}" for d, v in m["daily_pnl"].items()))
    if skips:
        top = list(skips.items())[:5]
        print("Top skip reasons:", ", ".join(f"{k}={v}" for k, v in top))
    return 0


if __name__ == "__main__":
    sys.exit(main())
