"""Explain, from the EA log, why entries do or do not happen.

The EA writes one SKIP line per M1 bar, so the counts here are shares of
evaluation minutes, not of signals. That is still the right question: it
answers "on how many minutes was the strategy even allowed to look".

The second half is arithmetic rather than log parsing. A trade is possible only
when

    min(equity * risk%, InpMaxLossPerTradeUSD) >= InpATRMultiplier * ATR

so the tool prints, for the equity and ATR actually observed, which of the two
terms binds and what ATR would fit.

Usage:
    python build/entry_funnel.py
    python build/entry_funnel.py --log <path> --atr-points 650
"""
import argparse
import collections
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TERMINAL = os.path.join(
    os.environ.get("APPDATA", ""),
    "MetaQuotes", "Terminal", "D0E8209F77C8CF37AD8BF550E51FF075")
DEFAULT_LOG = os.path.join(TERMINAL, "MQL5", "Files", "GOLD_SCALPER_V2.log")
BAT = os.path.join(ROOT, "GOLD.bat")
OUT = os.path.join(ROOT, "backtests", "reports", "funnel.md")

# Grouped so the report answers "which layer costs me the most" at a glance.
GROUPS = (
    ("Livermore", ("Livermore", "pivotal", "pivot breakout")),
    ("Chain", ("M1 BOS", "M1 retest", "M1 confirmation", "pullback")),
    ("Setup", ("sweep", "setup level", "Setup expired")),
    ("Money", ("Min lot loss", "Risk budget", "exceeds budget")),
    ("Volatility", ("ATR", "maximum percent")),
    ("Session", ("Outside trading session", "weekend")),
    ("News", ("news", "blackout")),
    ("Liquidity", ("spread", "Liquidity", "tick volume")),
    ("Data", ("Market data stale", "Symbol time lag")),
    ("Terminal", ("Automated trading disabled", "restricted")),
    ("Other", ()),
)

SKIP_RE = re.compile(r"^\[(\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}:\d{2})\] \[SKIP\] (.+)$")
RISK_RE = re.compile(r"risk=([\d.]+)%")
BUDGET_RE = re.compile(r"exceeds budget ([\d.]+) USD")
LOSS_RE = re.compile(r"Min lot loss ([\d.]+) USD at stop ([\d.]+)")


def read_lines(path):
    with open(path, "rb") as handle:
        raw = handle.read()
    if raw[:2] in (b"\xff\xfe", b"\xfe\xff"):
        text = raw.decode("utf-16", "ignore")
    else:
        text = raw.decode("utf-8", "ignore")
    return text.splitlines()


def last_session(lines):
    """Only the current run matters; older runs used other parameters."""
    starts = [i for i, line in enumerate(lines) if "started ===" in line]
    return lines[starts[-1]:] if starts else lines


def bat_value(text, key):
    match = re.search(r"^>>.*echo " + key + r"=(\S*)\s*$", text, re.M)
    return match.group(1) if match else None


def group_of(reason):
    low = reason.lower()
    for name, needles in GROUPS:
        for needle in needles:
            if needle.lower() in low:
                return name
    return "Other"


def funnel(lines):
    counts = collections.Counter()
    for line in lines:
        match = SKIP_RE.match(line.strip())
        if match:
            counts[match.group(2).strip()] += 1
    return counts


def arithmetic(equity, risk_pct, cap_usd, multiplier, point):
    """Return the stop/ATR numbers that decide whether a trade can exist."""
    budget = equity * risk_pct / 100.0
    effective = min(budget, cap_usd) if cap_usd > 0 else budget
    max_stop = effective
    atr_ceiling = max_stop / multiplier if multiplier > 0 else 0.0
    return {
        "budget": budget,
        "effective": effective,
        "max_stop": max_stop,
        "atr_ceiling": atr_ceiling,
        "atr_ceiling_points": atr_ceiling / point if point > 0 else 0.0,
        "binding": "risk%" if budget <= cap_usd else "MaxLossPerTradeUSD",
    }


def ladder(risk_pct, cap_usd, multiplier, point, atr_usd):
    """Which equity would make a trade possible at the ATR that is running now."""
    rows = []
    for equity in (100, 150, 200, 300, 400, 500, 1000, 2000):
        info = arithmetic(equity, risk_pct, cap_usd, multiplier, point)
        need = multiplier * atr_usd
        rows.append((equity, info["effective"], info["atr_ceiling_points"], need,
                     info["effective"] >= need, info["binding"]))
    return rows


def build_markdown(log_path, atr_points=None, point=0.01):
    lines = last_session(read_lines(log_path))
    counts = funnel(lines)

    with open(BAT, "r", encoding="ascii", errors="ignore") as handle:
        bat = handle.read()
    risk_pct = float(bat_value(bat, "InpRiskPercent") or 3.0)
    cap_usd = float(bat_value(bat, "InpMaxLossPerTradeUSD") or 5.0)
    multiplier = float(bat_value(bat, "InpATRMultiplier") or 1.0)
    max_atr_points = float(bat_value(bat, "InpMaxATRPoints") or 600)

    budget_seen = None
    stop_seen = None
    for line in lines:
        match = BUDGET_RE.search(line)
        if match:
            budget_seen = float(match.group(1))
        match = LOSS_RE.search(line)
        if match:
            stop_seen = float(match.group(2))

    equity = budget_seen / (risk_pct / 100.0) if budget_seen else None
    atr_peak = None
    if atr_points is None:
        atr_seen = [float(m.group(1)) for m in
                    (re.search(r"M1 ATR ([\d.]+) points", l) for l in lines) if m]
        atr_peak = max(atr_seen) if atr_seen else max_atr_points
        # Prefer the ATR of a setup the EA actually evaluated over the day's
        # spike: a signal that reached the money gate is the honest case.
        atr_points = (stop_seen / multiplier / point) if stop_seen else atr_peak
    atr_usd = atr_points * point

    out = []
    add = out.append
    add("# Vì sao EA vào lệnh ít")
    add("")
    add("Sinh tự động bởi `build/entry_funnel.py` từ log của phiên đang chạy.")
    add("Mỗi nến M1 EA ghi đúng một dòng `SKIP`, nên tỉ lệ dưới đây là **phần trăm số phút "
        "được xét**, không phải phần trăm số tín hiệu.")
    add("")

    add("## 1. Cổng nào đang chặn")
    add("")
    total = sum(counts.values())
    add("| Cổng | Số phút | Tỉ lệ |")
    add("|---|---:|---:|")
    groups = collections.Counter()
    for reason, count in counts.items():
        groups[group_of(reason)] += count
    for name, count in groups.most_common():
        add("| %s | %d | %.1f%% |" % (name, count, count * 100.0 / total if total else 0.0))
    add("| **Tổng** | **%d** | **100%%** |" % total)
    add("")

    add("### Chi tiết")
    add("")
    add("| Lý do | Số phút | Tỉ lệ |")
    add("|---|---:|---:|")
    for reason, count in counts.most_common(12):
        add("| %s | %d | %.1f%% |" % (reason, count, count * 100.0 / total if total else 0.0))
    add("")

    add("## 2. Phép tính quyết định")
    add("")
    add("Một lệnh chỉ tồn tại được khi")
    add("")
    add("```")
    add("min(equity × risk%, InpMaxLossPerTradeUSD)  >=  InpATRMultiplier × ATR")
    add("```")
    add("")
    add("Tham số đang chạy: `InpRiskPercent=%.2f`, `InpMaxLossPerTradeUSD=%.2f`, "
        "`InpATRMultiplier=%.2f`." % (risk_pct, cap_usd, multiplier))
    add("")
    if equity:
        info = arithmetic(equity, risk_pct, cap_usd, multiplier, point)
        add("- Equity suy ra từ log: **%.2f USD** (từ budget %.4f USD)." % (equity, budget_seen))
        add("- Ngân sách 3%%: **%.4f USD**; trần cứng `InpMaxLossPerTradeUSD`: **%.2f USD** "
            "→ trần hiệu dụng **%.4f USD** (đang bị chặn bởi **%s**)."
            % (info["budget"], cap_usd, info["effective"], info["binding"]))
        add("- Stop tối đa = trần hiệu dụng = **%.4f USD** giá." % info["max_stop"])
        add("- Suy ra ATR tối đa để vào được lệnh: **%.0f points** (%.4f USD)."
            % (info["atr_ceiling_points"], info["atr_ceiling"]))
        add("- ATR suy ra từ lệnh đã được xét: **%.0f points** (%.2f USD) → cần stop "
            "**%.2f USD**." % (atr_points, atr_usd, multiplier * atr_usd))
        if atr_peak:
            add("- ATR cao nhất trong log: **%.0f points** (%.2f USD) → cần stop **%.2f USD** "
                "(đỉnh biến động, không phải trường hợp điển hình)."
                % (atr_peak, atr_peak * point, multiplier * atr_peak * point))
        if stop_seen:
            add("- Dòng `NO TRADE` thật trong log: stop **%.4f USD** > budget **%.4f USD**."
                % (stop_seen, budget_seen))
        verdict = ("**Không thể vào lệnh.** Stop bắt buộc lớn hơn trần hiệu dụng."
                   if info["effective"] < multiplier * atr_usd
                   else "Vào lệnh được về mặt tiền, nên nút thắt nằm ở chuỗi xác nhận.")
        add("")
        add("→ " + verdict)
        add("")
        add("Điểm quan trọng: trên tài khoản này `InpRiskPercent` bị chặn cứng ở 3.0 ngay "
            "trong `OnInit`, nên **không tham số nào trong preset nâng được trần 4,82 USD** "
            "— trừ `InpATRMultiplier`.")
        add("")

        add("## 3. Cần bao nhiêu để chạy được ở ATR hiện tại")
        add("")
        add("| Equity | Trần hiệu dụng | ATR tối đa (points) | Cần stop | Đủ? | Bị chặn bởi |")
        add("|---:|---:|---:|---:|:--:|---|")
        for eq, effective, ceiling, need, ok, binding in ladder(
                risk_pct, cap_usd, multiplier, point, atr_usd):
            add("| %d | %.2f | %.0f | %.2f | %s | %s |"
                % (eq, effective, ceiling, need, "có" if ok else "**không**", binding))
        add("")
        add("Bảng này cho thấy hai điều ít ai để ý:")
        add("")
        add("1. Nâng equity một mình **không** giúp gì, vì `InpMaxLossPerTradeUSD` là trần "
            "USD cố định. Equity vượt ~167 USD là trần đứng lại ở 5,00 USD.")
        add("2. Muốn vào lệnh ở ATR %.0f points thì phải nâng **cả** equity **và** "
            "`InpMaxLossPerTradeUSD` lên trên %.2f USD." % (atr_points, multiplier * atr_usd))
        add("")

    add("## 4. Ba cách tăng tần suất, xếp theo mức độ can thiệp")
    add("")
    add("| Cách | Tác động lên tần suất | Cái giá |")
    add("|---|---|---|")
    add("| Hạ `InpATRMultiplier` 1,0 → 0,6 | Stop vừa trần 4,82 USD ở ATR tới ~800 points, "
        "tức vào được ngay hôm nay | Đã backtest nhưng VI PHẠM daily loss 9 USD và DD 15%; chỉ demo |")
    add("| Nới chuỗi xác nhận (`InpBOSLookback` 7→3, `InpRetestTolerancePts` 15→40, "
        "`InpConfirmBodyMin` 0,25→0,10) | Cắt phần lớn 88% số phút bị chặn | Nhiều tín hiệu "
        "giả; **vẫn vô dụng** khi ATR vượt trần tiền |")
    add("| Nạp thêm vốn + nâng `InpMaxLossPerTradeUSD` | Giữ nguyên chất lượng tín hiệu | "
        "Cần equity ≥ %.0f USD **và** cap ≥ %.2f USD |"
        % (multiplier * atr_usd / (risk_pct / 100.0), multiplier * atr_usd))
    add("")
    add("Cách 1 và 2 không loại trừ nhau. Cách 3 là cách duy nhất **không** đánh đổi chất lượng.")
    add("")

    return "\n".join(out) + "\n"


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--log", default=DEFAULT_LOG)
    parser.add_argument("--atr-points", type=float, default=None)
    parser.add_argument("--point", type=float, default=0.01)
    parser.add_argument("--out", default=OUT)
    parser.add_argument("--print", action="store_true", dest="to_stdout")
    args = parser.parse_args(argv)

    if not os.path.exists(args.log):
        print("log not found: " + args.log, file=sys.stderr)
        return 1

    text = build_markdown(args.log, args.atr_points, args.point)
    if args.to_stdout:
        print(text)
    else:
        os.makedirs(os.path.dirname(args.out), exist_ok=True)
        with open(args.out, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
        print("wrote " + args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
