#!/usr/bin/env python3
"""
analyze_backtest.py -- Tinh chi so hieu suat tu bao cao CSV cua MetaTrader 5 Strategy Tester.

Su dung:
    python analyze_backtest.py report.csv --oos-frac 0.3

Bao cao CSV cua MT5 co nhieu dang (da nguon / tab). Script tu nhan cac cot:
    Time / Open time / Close time
    Profit / Profit (USD)
    Swap
    Commission
    Type (de loc BUY/SELL)

Khong tao ra du lieu. Neu file khong co du lieu hop le -> bao loi ro rang.
"""
import argparse
import csv
import sys
from pathlib import Path

CANDIDATES = {
    "time": ["time", "close time", "closed time", "order time", "open time", "date"],
    "profit": ["profit", "profit (usd)", "net profit"],
    "swap": ["swap", "swap (usd)"],
    "commission": ["commission", "commission (usd)", "commissions"],
    "type": ["type", "direction", "side"],
}


def pick(header, names):
    h = [x.strip().lower() for x in header]
    for n in names:
        if n in h:
            return h.index(n)
    return None


def load_rows(path: Path):
    # MT5 CSV sometimes UTF-16 with BOM, sometimes cp1252
    for enc in ("utf-8-sig", "utf-16", "cp1252"):
        try:
            with path.open("r", encoding=enc, newline="") as f:
                rows = [r for r in csv.reader(f) if len(r) >= 3]
            if rows:
                return rows
        except (UnicodeDecodeError, UnicodeError):
            continue
    raise ValueError("Khong doc duoc file CSV (ma hoa khong xac dinh)")


def parse(path: Path):
    rows = load_rows(path)
    if len(rows) < 2:
        raise ValueError("File khong co du lieu dong (chi co header)")

    header = rows[0]
    idx = {k: pick(header, v) for k, v in CANDIDATES.items()}
    if idx["profit"] is None:
        raise ValueError("Khong tim thay cot Profit trong header: %r" % header)

    trades = []
    for r in rows[1:]:
        if len(r) <= idx["profit"]:
            continue
        if idx["type"] is not None and len(r) > idx["type"]:
            t = r[idx["type"]].strip().lower()
            if t and t not in ("buy", "sell", "market buy", "market sell", "0", "1"):
                continue  # balance / credit row
        def num(i):
            if i is None or i >= len(r):
                return 0.0
            v = r[i].strip().replace(" ", "").replace(",", ".")
            try:
                return float(v)
            except ValueError:
                return 0.0
        profit = num(idx["profit"])
        swap = num(idx["swap"])
        comm = num(idx["commission"])
        ts = r[idx["time"]].strip() if idx["time"] is not None and idx["time"] < len(r) else ""
        trades.append({"time": ts, "net": profit + swap + comm,
                       "profit": profit, "swap": swap, "commission": comm})
    return trades


def metrics(trades):
    if not trades:
        return None
    n = len(trades)
    wins = [t["net"] for t in trades if t["net"] > 0]
    losses = [t["net"] for t in trades if t["net"] < 0]
    gross_win = sum(wins)
    gross_loss = abs(sum(losses))
    net = sum(t["net"] for t in trades)

    equity = 0.0
    peak = 0.0
    max_dd = 0.0
    for t in trades:
        equity += t["net"]
        peak = max(peak, equity)
        max_dd = max(max_dd, peak - equity)

    return {
        "trades": n,
        "wins": len(wins),
        "losses": len(losses),
        "win_rate": 100.0 * len(wins) / n,
        "profit_factor": (gross_win / gross_loss) if gross_loss > 0 else float("inf"),
        "expectancy": net / n,
        "total_net": net,
        "max_drawdown": max_dd,
        "total_commission": sum(t["commission"] for t in trades),
        "total_swap": sum(t["swap"] for t in trades),
        "total_fees": sum(t["commission"] + t["swap"] for t in trades),
        "avg_win": (gross_win / len(wins)) if wins else 0.0,
        "avg_loss": (sum(losses) / len(losses)) if losses else 0.0,
    }


def show(title, m):
    if m is None:
        print(f"\n--- {title}: KHONG CO GIAO DICH ---")
        return
    print(f"\n--- {title} ---")
    print(f"So giao dich         : {m['trades']}")
    print(f"Thang / Thua         : {m['wins']} / {m['losses']}")
    print(f"Win Rate             : {m['win_rate']:.2f}%")
    pf = m["profit_factor"]
    print(f"Profit Factor        : {'inf' if pf == float('inf') else format(pf, '.3f')}")
    print(f"Expectancy (USD/lenh): {m['expectancy']:.4f}")
    print(f"Loi nhuan rong       : {m['total_net']:.2f} USD")
    print(f"Max Drawdown         : {m['max_drawdown']:.2f} USD")
    print(f"Tong commission      : {m['total_commission']:.2f} USD")
    print(f"Tong swap            : {m['total_swap']:.2f} USD")
    print(f"Tong phi             : {m['total_fees']:.2f} USD")
    print(f"Trung binh thang     : {m['avg_win']:.4f} USD")
    print(f"Trung binh thua      : {m['avg_loss']:.4f} USD")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("csv_file")
    ap.add_argument("--oos-frac", type=float, default=0.3,
                    help="Ty le du lieu out-of-sample o cuoi (0-1)")
    a = ap.parse_args()

    p = Path(a.csv_file)
    if not p.exists():
        print("LOI: khong tim thay file: %s" % p, file=sys.stderr)
        sys.exit(1)
    if not (0.0 <= a.oos_frac < 1.0):
        print("LOI: --oos-frac phai nam trong [0, 1)", file=sys.stderr)
        sys.exit(1)

    try:
        trades = parse(p)
    except Exception as e:
        print("LOI doc du lieu: %s" % e, file=sys.stderr)
        sys.exit(1)

    print("Nguon: %s" % p.name)
    show("TOAN BO", metrics(trades))

    if trades:
        cut = int(len(trades) * (1.0 - a.oos_frac))
        cut = max(1, min(cut, len(trades) - 1))
        show("IN-SAMPLE", metrics(trades[:cut]))
        show("OUT-OF-SAMPLE", metrics(trades[cut:]))

        m = metrics(trades)
        print("\n--- KIEM TRA DIEU KIEN ---")
        print("So giao dich >= 200      : %s" % ("DAT" if m["trades"] >= 200 else "CHUA DAT"))
        print("Profit Factor > 1        : %s" % ("DAT" if m["profit_factor"] > 1 else "CHUA DAT"))
        print("Expectancy > 0           : %s" % ("DAT" if m["expectancy"] > 0 else "CHUA DAT"))
        print("Max DD <= 2 USD/ngay x so ngay: can kiem tra bang tay")


if __name__ == "__main__":
    main()
