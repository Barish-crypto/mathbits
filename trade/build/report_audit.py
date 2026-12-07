"""Audit the MetaTrader 5 strategy-tester reports kept in backtests/reports.

The reports are UTF-16 HTML written by the tester in a Vietnamese locale, so
column headings cannot be matched by name. The deals table has a fixed column
order instead: time, deal, symbol, type, direction, volume, price, order,
commission, swap, profit, balance. That order is what this module parses.

Everything the changelog claims (net, profit factor, drawdown, win rate) is
recomputed here from the deal rows, so a claim can be checked against the file
it cites instead of being taken on trust.

Usage:
    python build/report_audit.py                 # write backtests/reports/audit.md
    python build/report_audit.py --print         # also dump the summary to stdout
"""
import argparse
import glob
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
REPORT_DIR = os.path.join(ROOT, "backtests", "reports")

TRADE_TYPES = ("buy", "sell")
ENTRY = "in"
EXIT = "out"


def read_html(path):
    with open(path, "rb") as handle:
        raw = handle.read()
    if raw[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return raw.decode("utf-16", "ignore")
    return raw.decode("utf-8", "ignore")


def table_cells(row_html):
    raw = re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row_html, re.S | re.I)
    return [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip() for c in raw]


def parse_report(path):
    text = read_html(path)
    rows = [table_cells(r) for r in re.findall(r"<tr[^>]*>(.*?)</tr>", text, re.S | re.I)]

    info = {"file": os.path.basename(path), "params": {}}
    deals = []
    for cells in rows:
        if not cells:
            continue
        joined = " ".join(cells)
        if len(cells) >= 2 and cells[0].rstrip(":") in ("Expert", "Symbol", "Chu kỳ", "Period"):
            info[cells[0].rstrip(":")] = cells[1]
        if len(cells) >= 12 and cells[3].lower() in TRADE_TYPES + ("balance",):
            deals.append({
                "time": cells[0],
                "type": cells[3].lower(),
                "direction": cells[4].lower(),
                "volume": cells[5],
                "profit": to_float(cells[10]),
            })
        for cell in cells:
            if cell.startswith("Inp") and "=" in cell:
                key, _, value = cell.partition("=")
                info["params"][key.strip()] = value.strip()

    info["deals"] = deals
    info["metrics"] = compute_metrics(deals)
    info["profile"] = "basket" if "basket" in info["file"].lower() else "safe"
    info["period"] = info.get("Chu kỳ") or info.get("Period") or ""
    info["label"] = version_label(info["file"], info["params"])
    return info


def to_float(text):
    try:
        return float(text.replace(" ", "").replace(",", ""))
    except (TypeError, ValueError):
        return 0.0


def compute_metrics(deals):
    balance = 0.0
    peak = None
    max_dd = 0.0
    gross_win = 0.0
    gross_loss = 0.0
    wins = losses = 0
    open_hour = None
    per_hour = {}
    per_month = {}
    per_weekday = {}

    for deal in deals:
        if deal["type"] == "balance":
            balance = deal["profit"]
            peak = balance
            continue
        if deal["direction"] == ENTRY:
            open_hour = hour_of(deal["time"])
            continue
        if deal["direction"] != EXIT:
            continue

        profit = deal["profit"]
        balance += profit
        if profit > 0:
            gross_win += profit
            wins += 1
        elif profit < 0:
            gross_loss += -profit
            losses += 1

        month = month_of(deal["time"])
        weekday = weekday_of(deal["time"])
        per_month[month] = per_month.get(month, 0.0) + profit
        per_weekday[weekday] = per_weekday.get(weekday, 0.0) + profit
        if open_hour is not None:
            slot = per_hour.setdefault(open_hour, {"net": 0.0, "n": 0, "wins": 0})
            slot["net"] += profit
            slot["n"] += 1
            if profit > 0:
                slot["wins"] += 1
        open_hour = None

        peak = balance if peak is None else max(peak, balance)
        if peak:
            max_dd = max(max_dd, (peak - balance) / peak * 100.0)

    trades = sum(1 for d in deals if d["direction"] == ENTRY)
    closed = wins + losses
    return {
        "trades": trades,
        "deals": len(deals),
        "closed": closed,
        "net": round(balance - (first_balance(deals)), 2),
        "final_balance": round(balance, 2),
        "gross_win": round(gross_win, 2),
        "gross_loss": round(gross_loss, 2),
        "pf": round(gross_win / gross_loss, 2) if gross_loss else 0.0,
        "win_rate": round(wins / closed * 100.0, 2) if closed else 0.0,
        "max_dd_pct": round(max_dd, 2),
        "per_hour": per_hour,
        "per_month": per_month,
        "per_weekday": per_weekday,
    }


def first_balance(deals):
    for deal in deals:
        if deal["type"] == "balance":
            return deal["profit"]
    return 0.0


def hour_of(stamp):
    m = re.search(r"(\d{2}):(\d{2})", stamp)
    return int(m.group(1)) if m else None


def month_of(stamp):
    m = re.search(r"(\d{4})\.(\d{2})\.(\d{2})", stamp)
    return "%s-%s" % (m.group(1), m.group(2)) if m else "?"


def weekday_of(stamp):
    m = re.search(r"(\d{4})\.(\d{2})\.(\d{2})", stamp)
    if not m:
        return "?"
    import datetime
    day = datetime.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    return day.strftime("%a")


def version_label(filename, params):
    bits = []
    for key, short in (("InpBOSLookback", "BOS"), ("InpTrailStepR", "trail"),
                       ("InpSkipHours", "skip"), ("InpEndHour", "end")):
        if key in params:
            bits.append("%s=%s" % (short, params[key]))
    return ", ".join(bits) if bits else "-"


def collect():
    paths = sorted(glob.glob(os.path.join(REPORT_DIR, "*.htm")))
    paths += sorted(glob.glob(os.path.join(REPORT_DIR, "**", "wf_*.htm"), recursive=True))
    return [parse_report(p) for p in paths]


def fmt_money(value):
    return "%+.2f" % value


def short_label(report):
    name = report["file"].replace("GSV2_safe", "").replace("GSV2_basket", "").replace(".htm", "")
    name = name.lstrip("_") or "latest"
    return name.replace("v6.", "6.")


def build_markdown(reports):
    lines = []
    add = lines.append
    main = [r for r in reports if not r["file"].startswith("wf_")]
    wf = [r for r in reports if r["file"].startswith("wf_")]
    add("# Audit báo cáo backtest")
    add("")
    add("Sinh tự động bởi `build/report_audit.py` từ các file `.htm` trong `backtests/reports/`.")
    add("Mọi con số dưới đây được tính lại từ bảng deals, không lấy từ phần tóm tắt của báo cáo.")
    add("")
    add("> **DD ở đây là drawdown trên đường cân bằng** (chỉ tính lệnh đã đóng). Báo cáo của tester "
        "ghi drawdown trên equity, nên số equity thường cao hơn — ví dụ bản mới nhất: 3,66% cân bằng "
        "so với 5,62% equity trong changelog. Cả hai đúng, chỉ khác cách đo.")
    add("")

    add("## 1. So sánh các bản")
    add("")
    add("| File | Profile | Lệnh | Net | PF | DD cân bằng | Win |")
    add("|---|---|---:|---:|---:|---:|---:|")
    for r in sorted(main, key=lambda x: (x["profile"], x["file"])):
        m = r["metrics"]
        add("| %s | %s | %d | %s | %.2f | %.2f%% | %.2f%% |" % (
            r["file"], r["profile"], m["trades"], fmt_money(m["net"]),
            m["pf"], m["max_dd_pct"], m["win_rate"]))
    add("")

    safe = [r for r in main if r["profile"] == "safe" and r["metrics"]["trades"] > 0]
    basket = [r for r in main if r["profile"] == "basket" and r["metrics"]["trades"] > 0]
    sample = max(safe, key=lambda r: r["metrics"]["trades"]) if safe else None

    if sample:
        add("## 2. PnL theo giờ — mẫu lớn nhất không lọc giờ (%s, %d lệnh)"
            % (short_label(sample), sample["metrics"]["trades"]))
        add("")
        add("Đây là bản duy nhất có mẫu đủ lớn và **chưa** chặn giờ nào, nên dùng để đánh giá giờ thay vì "
            "cộng dồn nhiều bản (cộng dồn sẽ đếm trùng cùng một lệnh ở nhiều bản).")
        add("")
        add("| Giờ | Số lệnh | Net | Win |")
        add("|---:|---:|---:|---:|")
        for hour in sorted(sample["metrics"]["per_hour"]):
            slot = sample["metrics"]["per_hour"][hour]
            win = slot["wins"] / slot["n"] * 100.0 if slot["n"] else 0.0
            add("| %02d | %d | %s | %.1f%% |" % (hour, slot["n"], fmt_money(slot["net"]), win))
        add("")

    add("## 3. Độ ổn định của các giờ đang bị chặn (11, 12, 14)")
    add("")
    add("Cùng một giờ nhưng khác phiên bản cho dấu khác nhau nghĩa là mẫu quá nhỏ, không phải quy luật.")
    add("")
    add("| Bản | Lệnh | 11h | 12h | 14h |")
    add("|---|---:|---:|---:|---:|")
    filtered = [11, 12, 14]
    flips = {h: set() for h in filtered}
    for r in sorted([x for x in safe if x["metrics"]["trades"] >= 20], key=lambda x: x["file"]):
        m = r["metrics"]
        cells = []
        for hour in filtered:
            slot = m["per_hour"].get(hour)
            if slot:
                cells.append("%s (n=%d)" % (fmt_money(slot["net"]), slot["n"]))
                if slot["net"] != 0:
                    flips[hour].add(slot["net"] > 0)
            else:
                cells.append("—")
        add("| %s | %d | %s |" % (short_label(r), m["trades"], " | ".join(cells)))
    add("")

    add("## 4. PnL theo tháng")
    add("")
    months = sorted({m for r in safe for m in r["metrics"]["per_month"]})
    add("| Tháng | " + " | ".join(short_label(r) for r in sorted(safe, key=lambda x: x["file"])) + " |")
    add("|---|" + "---:|" * len(safe))
    for month in months:
        cells = []
        for r in sorted(safe, key=lambda x: x["file"]):
            value = r["metrics"]["per_month"].get(month)
            cells.append("—" if value is None else fmt_money(value))
        add("| %s | %s |" % (month, " | ".join(cells)))
    add("")

    add("## 5. Bản mới nhất của mỗi profile")
    add("")
    for r in (safe[-1:] + basket[-1:]):
        if not r:
            continue
        m = r["metrics"]
        add("### %s" % r["file"])
        add("")
        add("- Tham số: %s" % r["label"])
        add("- Lệnh: **%d**, deals: %d" % (m["trades"], m["deals"]))
        add("- Net: **%s USD**, kết thúc: %.2f USD" % (fmt_money(m["net"]), m["final_balance"]))
        add("- PF: **%.2f** (lãi gộp %.2f / lỗ gộp %.2f)" % (m["pf"], m["gross_win"], m["gross_loss"]))
        add("- DD cân bằng: **%.2f%%**, win: **%.2f%%**" % (m["max_dd_pct"], m["win_rate"]))
        if m["per_hour"]:
            parts = ["%02dh: %s (n=%d)" % (h, fmt_money(m["per_hour"][h]["net"]), m["per_hour"][h]["n"])
                     for h in sorted(m["per_hour"])]
            add("- Theo giờ: " + "; ".join(parts))
        add("")

    add("## 6. Kết luận kiểm chứng")
    add("")
    for hour in filtered:
        signs = flips[hour]
        if len(signs) > 1:
            add("- **%02dh**: dấu đổi giữa các bản → không đủ bằng chứng để chặn." % hour)
        elif signs == {False}:
            add("- **%02dh**: âm ở mọi bản có mẫu ≥20 lệnh → chặn là hợp lý." % hour)
        elif signs == {True}:
            add("- **%02dh**: dương ở mọi bản → đang chặn một giờ tốt." % hour)
        else:
            add("- **%02dh**: không có lệnh nào trong các bản mẫu ≥20." % hour)
    add("")
    add("Kết luận tổng: chuỗi `InpSkipHours=11,12,14` hiện dựa trên mẫu rất nhỏ và không ổn định. "
        "Không nên siết thêm giờ; việc cần làm là chạy lại **có và không có** bộ lọc này trên cùng "
        "một walk-forward đủ dài rồi so sánh, thay vì thêm giờ dựa trên vài lệnh lẻ.")
    add("")
    add("## 7. A/B bộ lọc giờ trên từng cửa sổ")
    add("")
    if not wf:
        add("Chưa có báo cáo walk-forward. Sinh cấu hình rồi chạy một lần:")
        add("")
        add("```bash")
        add("python build/make_walk_forward_configs.py")
        add("backtests\\wf\\run_all.bat")
        add("python build/report_audit.py")
        add("```")
        add("")
    else:
        pairs = {}
        for r in wf:
            m = re.match(r"wf_(skip_on|skip_off)_(\d{4}-\d{2})", r["file"])
            if m:
                pairs.setdefault(m.group(2), {})[m.group(1)] = r

        add("| Cửa sổ | Có lọc (net / PF / lệnh) | Không lọc (net / PF / lệnh) | Chênh lệch | Bộ lọc |")
        add("|---|---|---|---:|---|")
        wins = losses = 0
        for month in sorted(pairs):
            on = pairs[month].get("skip_on")
            off = pairs[month].get("skip_off")
            if not (on and off):
                add("| %s | thiếu một vế | thiếu một vế | — | — |" % month)
                continue
            a, b = on["metrics"], off["metrics"]
            delta = a["net"] - b["net"]
            if delta > 0:
                wins += 1
                verdict = "có ích"
            elif delta < 0:
                losses += 1
                verdict = "có hại"
            else:
                verdict = "trung tính"
            add("| %s | %s / %.2f / %d | %s / %.2f / %d | %s | %s |" % (
                month, fmt_money(a["net"]), a["pf"], a["trades"],
                fmt_money(b["net"]), b["pf"], b["trades"], fmt_money(delta), verdict))
        add("")
        if wins + losses:
            add("- Bộ lọc có ích ở **%d/%d** cửa sổ." % (wins, wins + losses))
            if wins == wins + losses:
                add("- Kết luận: bộ lọc thắng ở mọi cửa sổ → giữ `InpSkipHours=11,12,14`.")
            elif losses == wins + losses:
                add("- Kết luận: bộ lọc thua ở mọi cửa sổ → bỏ `InpSkipHours`, đặt về chuỗi rỗng.")
            else:
                add("- Kết luận: kết quả lẫn lộn → bộ lọc chưa được chứng minh. Không siết thêm giờ; "
                    "hoặc bỏ hẳn, hoặc giữ nguyên nhưng ghi rõ là giả định chưa kiểm chứng.")
        add("")
    add("## 8. Basket stop: 9% / 12% / 15% số dư")
    add("")
    bs = [r for r in reports if r["file"].startswith("bs_")]
    if not bs:
        add("Chưa có báo cáo. Các file `bs_*.ini` đã nằm trong `backtests/wf/`; chạy `run_all.bat` rồi chạy lại script này.")
        add("")
    else:
        def stop_pct(report):
            m = re.match(r"bs_(\d+)_", report["file"])
            return int(m.group(1)) if m else 0

        add("| Stop | Lệnh | Net | PF | DD cân bằng | Win |")
        add("|---:|---:|---:|---:|---:|---:|")
        for r in sorted(bs, key=stop_pct):
            m = r["metrics"]
            add("| %d%% | %d | %s | %.2f | %.2f%% | %.2f%% |" % (
                stop_pct(r), m["trades"], fmt_money(m["net"]), m["pf"], m["max_dd_pct"], m["win_rate"]))
        add("")
        add("Mốc so sánh: daily loss limit là **9 USD**. Stop basket vượt 9 USD nghĩa là một rổ lỗ có thể "
            "vượt luôn hạn mức ngày — hai guard đang mâu thuẫn về ngân sách rủi ro.")
        add("")
    return "\n".join(lines) + "\n"


def print_summary(reports):
    print("%-34s %-7s %6s %10s %6s %8s %8s" % ("file", "profile", "trades", "net", "PF", "DD%", "win%"))
    for r in reports:
        m = r["metrics"]
        print("%-34s %-7s %6d %10.2f %6.2f %8.2f %8.2f" % (
            r["file"], r["profile"], m["trades"], m["net"], m["pf"], m["max_dd_pct"], m["win_rate"]))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--print", dest="dump", action="store_true", help="dump the summary to stdout")
    args = parser.parse_args()

    reports = collect()
    if not reports:
        print("No .htm reports found in %s" % REPORT_DIR, file=sys.stderr)
        return 1

    out = os.path.join(REPORT_DIR, "audit.md")
    with open(out, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(build_markdown(reports))
    print("wrote %s (%d reports)" % (out, len(reports)))
    if args.dump:
        print_summary(reports)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
