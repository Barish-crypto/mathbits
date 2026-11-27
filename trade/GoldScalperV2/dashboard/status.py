"""Read the MetaTrader expert log and summarize GOLD SCALPER V2."""
import os
import re
import subprocess
from datetime import datetime
from pathlib import Path

EVENT_RE = re.compile(
    r"(?P<local>\d\d:\d\d:\d\d\.\d+)\s+GOLD_SCALPER_V2 \((?P<symbol>[^,]+),(?P<tf>[^)]+)\)\s+"
    r"\[(?P<broker>[^\]]+)\] \[(?P<level>[A-Z]+)\] (?P<msg>.*)$"
)
TRADE_RE = re.compile(
    r"(BUY|SELL) \| entry=(?P<entry>[\d.]+) sl=(?P<sl>[\d.]+) tp=(?P<tp>[\d.]+) "
    r"vol=(?P<vol>[\d.]+) plannedLoss=(?P<loss>[\d.]+) budget=(?P<budget>[\d.]+)"
)
OPEN_RE = re.compile(
    r"OPEN (?P<side>BUY|SELL) vol=(?P<vol>[\d.]+) sl=(?P<sl>[\d.]+) tp=(?P<tp>[\d.]+) deal=(?P<deal>\d+)"
)
RISK_RE = re.compile(
    r"dailyPnL=(?P<pnl>-?[\d.]+) trades=(?P<trades>\d+) consecLosses=(?P<consec>\d+) halted=(?P<halted>YES|NO)"
)
BROKER_RE = re.compile(r"tickSize=(?P<tick>[\d.]+) tickValue=(?P<tick_value>[\d.]+)")
DEAL_RE = re.compile(
    r"deal #(?P<deal>\d+) (?P<side>buy|sell) (?P<vol>[\d.]+) (?P<symbol>\S+) at (?P<price>[\d.]+)"
)
DEFAULT_SPECS = {"tick": 0.01, "tick_value": 1.0}
TARGET_RE = re.compile(r"closed profit reaches (?P<target>[\d.]+) USD", re.I)

GATES = [
    ("risk", "Rủi ro trong ngày"),
    ("session", "Giờ và tin"),
    ("market", "Spread và biến động"),
    ("trend", "Xu hướng H1 + M5"),
    ("sweep", "Quét thanh khoản M5"),
    ("entry", "BOS, retest, nến xác nhận"),
    ("order", "Gửi lệnh"),
]


def read_text(path: Path) -> str:
    raw = path.read_bytes()
    if raw.startswith(b"\xff\xfe") or raw.startswith(b"\xfe\xff"):
        return raw.decode("utf-16")
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return raw.decode("utf-16")


def parse_events(text: str):
    events = []
    for line in text.splitlines():
        match = EVENT_RE.search(line.strip())
        if not match:
            continue
        item = match.groupdict()
        events.append(item)
    if not events:
        return []
    start = 0
    for i, event in enumerate(events):
        if "GOLD SCALPER V2 started" in event["msg"]:
            start = i
    return events[start:]


def _gate_for(message: str):
    text = message.lower()
    if "daily loss" in text or "max trades" in text or "consecutive" in text:
        return "risk"
    if "weekend" in text or "session" in text or "news" in text:
        return "session"
    if "spread" in text or "tick volume" in text or "atr " in text:
        return "market"
    if "trend" in text:
        return "trend"
    if "sweep" in text or "liquidity sweep" in text:
        return "sweep"
    if "bos" in text or "retest" in text or "confirmation" in text or "setup expired" in text:
        return "entry"
    return None


def _label(message: str) -> str:
    labels = {
        "Multi-timeframe trend conflict or neutral": "H1 và M5 không cùng hướng",
        "No M5 liquidity sweep detected": "Chưa có nến M5 quét thanh khoản",
        "Sweep direction conflicts with trend": "Hướng quét ngược xu hướng",
        "M1 BOS not confirmed": "Đang chờ phá cấu trúc M1",
        "M1 retest not confirmed": "Đang chờ giá quay lại vùng quét",
        "M1 confirmation candle rejected": "Nến xác nhận chưa đạt",
        "Setup expired before confirmation": "Hết 16 phút trước khi đủ nến xác nhận",
        "Strict setup not ready. Fallback entry.": "Không có setup chuẩn, chuyển sang lệnh dự phòng",
        "No sweep in trend direction. Fallback entry.": "Không có quét đúng hướng, chuyển sang lệnh dự phòng",
    }
    if message in labels:
        return labels[message]
    if message.startswith("Position ") and message.endswith(" closed"):
        return "Lệnh đã đóng"
    if message.startswith("SL modified"):
        return "Đã dời cắt lỗ"
    if message.startswith("OPEN "):
        return "Lệnh đã khớp"
    if message.startswith("FALLBACK ") or message.startswith("Signal:"):
        return "Đã tính khối lượng và cắt lỗ"
    if message.startswith("Risk state:"):
        return "Đã cập nhật số liệu trong ngày"
    if message.startswith("Broker:"):
        return "Đã đọc thông số hợp đồng vàng"
    if message.startswith("EA initialized"):
        return "EA đã bật, tắt khi lời đã chốt đạt mục tiêu"
    if message.startswith("New trading day"):
        return "Sang ngày mới, đếm lại rủi ro"
    return message


def trade_money(side, entry, price, volume, specs):
    move = (price - entry) if side == "BUY" else (entry - price)
    tick = specs["tick"]
    if tick <= 0:
        return None
    return round(move / tick * specs["tick_value"] * volume, 2)


def _close_price(deals, deal_id, side, volume):
    if not deal_id:
        return None
    start = next((i for i, deal in enumerate(deals) if deal["deal"] == str(deal_id)), None)
    if start is None:
        return None
    want = "buy" if side == "SELL" else "sell"
    for deal in deals[start + 1 :]:
        if deal["side"] == want and abs(float(deal["vol"]) - volume) < 1e-9:
            return float(deal["price"])
    return None


def apply_closes(summary, journal_text):
    """Fill the real close price. The expert log only stores the planned loss at entry."""
    deals = []
    for line in (journal_text or "").splitlines():
        match = DEAL_RE.search(line)
        if match:
            deals.append(match.groupdict())
    specs = summary.get("specs") or DEFAULT_SPECS
    added = 0.0
    for item in summary.get("unbooked") or []:
        close = _close_price(deals, item.get("deal"), item["side"], item["volume"])
        if close is None:
            continue
        added += trade_money(item["side"], item["entry"], close, item["volume"], specs)
    order = summary.get("last_order")
    if order:
        order["sl_result"] = trade_money(order["side"], order["entry"], order["sl"], order["volume"], specs)
        if order.get("state") == "closed":
            close = _close_price(deals, order.get("deal"), order["side"], order["volume"])
            if close is not None:
                order["close_price"] = close
                order["result"] = trade_money(order["side"], order["entry"], close, order["volume"], specs)
    position = summary.get("position")
    if position and order:
        position["state"] = "open"
        position["sl_result"] = order["sl_result"]
    if summary.get("unbooked"):
        summary["risk"]["daily_pnl"] = round(summary["risk"]["daily_pnl"] + added, 2)
    summary.pop("unbooked", None)
    summary.pop("specs", None)
    return summary


def summarize(events):
    symbol = events[-1]["symbol"] if events else "XAUUSD"
    timeframe = events[-1]["tf"] if events else "M1"
    position = None
    last_order = None
    risk = {"daily_pnl": 0.0, "trades": 0, "consec": 0, "halted": False, "target": 2.0}
    blocker = None
    stopped = False
    specs = None
    unbooked = []

    for event in events:
        msg = event["msg"]
        target = TARGET_RE.search(msg)
        if target:
            risk["target"] = float(target.group("target"))
        broker = BROKER_RE.search(msg)
        if broker:
            specs = {"tick": float(broker.group("tick")), "tick_value": float(broker.group("tick_value"))}
        risk_match = RISK_RE.search(msg)
        if risk_match:
            risk["daily_pnl"] = float(risk_match.group("pnl"))
            risk["trades"] = int(risk_match.group("trades"))
            risk["consec"] = int(risk_match.group("consec"))
            risk["halted"] = risk_match.group("halted") == "YES"
            unbooked = []
        trade = TRADE_RE.search(msg)
        if trade:
            last_order = {
                "side": "SELL" if "SELL" in msg else "BUY",
                "entry": float(trade.group("entry")),
                "sl": float(trade.group("sl")),
                "tp": float(trade.group("tp")),
                "volume": float(trade.group("vol")),
                "planned_loss": float(trade.group("loss")),
                "time": event["broker"],
                "state": "pending",
            }
        opened = OPEN_RE.search(msg)
        if opened and last_order:
            last_order["state"] = "open"
            last_order["deal"] = opened.group("deal")
            position = {
                "side": opened.group("side"),
                "volume": float(opened.group("vol")),
                "sl": float(opened.group("sl")),
                "tp": float(opened.group("tp")),
                "entry": last_order["entry"],
                "time": event["broker"],
                "deal": opened.group("deal"),
            }
        if "SL modified" in msg and position:
            sl = re.search(r"newSL=([\d.]+)", msg)
            if sl:
                position["sl"] = float(sl.group(1))
                if last_order:
                    last_order["sl"] = position["sl"]
        if msg.startswith("Position ") and "closed" in msg:
            if last_order and last_order.get("state") != "closed":
                unbooked.append(
                    {
                        "deal": last_order.get("deal"),
                        "side": last_order["side"],
                        "entry": last_order["entry"],
                        "volume": last_order["volume"],
                        "closed_at": event["broker"],
                    }
                )
            if position:
                position = None
            if last_order:
                last_order["state"] = "closed"
                last_order["closed_at"] = event["broker"]
        if "EA stopped" in msg or "Profit target reached" in msg:
            stopped = True
        if event["level"] == "SKIP":
            blocker = {"gate": _gate_for(msg) or "order", "text": _label(msg)}

    if position:
        status = "open"
        status_label = "Đang giữ lệnh"
        blocker = None
    elif stopped:
        status = "stopped"
        status_label = "EA đã tắt"
    elif blocker:
        status = "waiting"
        status_label = "Đang đứng ngoài"
    else:
        status = "watching"
        status_label = "Đang theo dõi"
        blocker = None

    recent = [
        {"time": event["broker"], "level": event["level"], "text": _label(event["msg"])}
        for event in events[-12:]
    ]
    return {
        "symbol": symbol,
        "timeframe": timeframe,
        "status": status,
        "status_label": status_label,
        "blocker": blocker,
        "position": position,
        "last_order": last_order,
        "risk": risk,
        "events": recent,
        "last_local": events[-1]["local"] if events else "",
        "specs": specs,
        "unbooked": unbooked,
    }


def terminal_running() -> bool:
    try:
        out = subprocess.check_output(
            ["tasklist", "/FI", "IMAGENAME eq terminal64.exe"],
            text=True,
            errors="replace",
        )
    except (OSError, subprocess.CalledProcessError):
        return False
    return "terminal64.exe" in out.lower()


def journal_for(expert_log: Path) -> Path | None:
    journal = expert_log.parents[2] / "logs" / expert_log.name
    return journal if journal.is_file() else None


def find_today_log() -> Path | None:
    root = Path(os.environ.get("APPDATA", "")) / "MetaQuotes" / "Terminal"
    name = datetime.now().strftime("%Y%m%d") + ".log"
    found = [path for path in root.glob("*/MQL5/logs/" + name) if path.is_file()]
    if not found:
        return None
    return max(found, key=lambda path: path.stat().st_mtime)


def build_status() -> dict:
    path = find_today_log()
    events = parse_events(read_text(path)) if path else []
    summary = summarize(events)
    journal = journal_for(path) if path else None
    apply_closes(summary, read_text(journal) if journal else "")
    summary["terminal_running"] = terminal_running()
    summary["log_file"] = str(path) if path else ""
    summary["updated_at"] = datetime.now().strftime("%H:%M:%S")
    if summary["terminal_running"] and summary["status"] == "watching" and not events:
        summary["status_label"] = "Chưa thấy log EA hôm nay"
    if not summary["terminal_running"] and summary["status"] != "open":
        summary["status"] = "offline"
        summary["status_label"] = "MetaTrader không chạy"
    return summary
