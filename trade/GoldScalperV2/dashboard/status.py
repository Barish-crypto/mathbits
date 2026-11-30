"""Read the MetaTrader expert log and summarize GOLD SCALPER V2."""
import os
import re
import subprocess
import threading
from datetime import datetime, timedelta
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
MAGIC_RE = re.compile(r"Magic (\d+)")
_RUNTIME_LOCK = threading.Lock()

GATES = [
    ("risk", "Rủi ro trong ngày"),
    ("session", "Giờ và tin"),
    ("market", "Giá và biến động"),
    ("higher", "Ngày, 60, 45 và 30 phút"),
    ("cooldown", "Nghỉ sau lệnh lỗ"),
    ("m5", "Khung 5 phút"),
    ("sweep", "Nhịp quét trên 5 phút"),
    ("entry", "Nến 1 phút"),
    ("order", "Gửi lệnh"),
]
FRAME_RE = re.compile(
    r"Higher frames: D1=(?P<d1>UP|DOWN|FLAT) H1=(?P<h1>UP|DOWN|FLAT) "
    r"M45=(?P<m45>UP|DOWN|FLAT) M30=(?P<m30>UP|DOWN|FLAT)"
)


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
        if (
            "GOLD SCALPER V2 started" in event["msg"]
            or "GOLD SCALPER V3 started" in event["msg"]
            or "GOLD SCALPER V6 started" in event["msg"]
        ):
            start = i
    return events[start:]


def _gate_for(message: str):
    text = message.lower()
    if "daily loss" in text or "max trades" in text or "consecutive" in text or "per-trade loss" in text:
        return "risk"
    if "fallback paused" in text:
        return "cooldown"
    if "weekend" in text or "session" in text or "news" in text:
        return "session"
    if "spread" in text or "tick volume" in text or "atr " in text:
        return "market"
    if "do not agree" in text or "trend conflict" in text or "higher frame" in text or "frame pair" in text:
        return "higher"
    if "m5 has not joined" in text or "pullback" in text:
        return "m5"
    if "sweep" in text or "liquidity sweep" in text:
        return "sweep"
    if "setup score" in text:
        return "order"
    if "bos" in text or "retest" in text or "confirmation" in text or "setup expired" in text:
        return "entry"
    if "trend" in text:
        return "higher"
    return None


def _label(message: str) -> str:
    labels = {
        "Multi-timeframe trend conflict or neutral": "H1 và M5 không cùng hướng",
        "Day, 60m, 45m and 30m do not agree": "Ngày, 60 phút, 45 phút và 30 phút chưa cùng hướng",
        "Day and 60m do not agree": "Ngày và 60 phút chưa cùng hướng",
        "No frame pair agrees": "Chưa có cặp khung nào cùng hướng",
        "M5 has not joined the higher timeframes": "Khung 5 phút chưa đi cùng các khung lớn",
        "Waiting for M5 to finish the pullback": "Đang chờ khung 5 phút kết thúc nhịp hồi",
        "No M5 liquidity sweep detected": "Chưa có nến M5 quét thanh khoản",
        "Sweep direction conflicts with trend": "Hướng quét ngược xu hướng",
        "M1 BOS not confirmed": "Đang chờ nến 1 phút phá mức cũ",
        "M1 retest not confirmed": "Đang chờ giá quay lại vùng vừa quét",
        "M1 confirmation candle rejected": "Nến xác nhận chưa đủ",
        "Setup expired before confirmation": "Hết giờ trước khi đủ nến xác nhận",
        "Strict setup not ready. Fallback entry.": "Không có setup chuẩn, chuyển sang lệnh dự phòng",
        "No sweep in trend direction. Fallback entry.": "Không có quét đúng hướng, chuyển sang lệnh dự phòng",
        "Fallback paused after a loss": "Nghỉ lệnh dự phòng sau một lệnh lỗ",
        "Max consecutive losses reached": "Đủ số lệnh lỗ liên tiếp, nghỉ đến hết ngày",
        "Max trades per day reached": "Đủ số lệnh trong ngày, nghỉ đến hết ngày",
        "ATR stop does not fit inside the per-trade loss cap": "Cắt lỗ rộng hơn mức cho phép của một lệnh",
        "Stop is farther than 10 percent of the entry price": "Cắt lỗ xa hơn 10% giá vào",
        "Setup score is too weak": "Điểm các lệnh đã đóng còn thấp, bỏ lệnh này",
        "Waiting for the demo server": "Đang chờ máy chủ demo kết nối lại",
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
    if message.startswith("Daily loss limit"):
        return "Lỗ trong ngày đã chạm mức nghỉ"
    if message.startswith("Weekly loss limit"):
        return "Lỗ trong tuần đã chạm 5% vốn, nghỉ"
    if message.startswith("Min volume loss"):
        return "Lot nhỏ nhất lỗ quá mức cho phép, bỏ lệnh"
    if message.startswith("Minimum lot is refused"):
        return "Lot nhỏ nhất mà lỗ quá trần rủi ro thì bỏ. Không kéo cắt lỗ để ép vào"
    if message.startswith("Higher frames:"):
        return "Đã đọc hướng ngày, 60 phút, 45 phút và 30 phút"
    if message.startswith("EA initialized") and "caps are off" in message:
        return "EA đã bật. Đang thử, chưa nghỉ khi lời hoặc lỗ chạm 10 USD"
    if message.startswith("EA initialized. Risk"):
        return "EA đã bật. Rủi ro 0,5% mỗi lệnh, trần 1%. Nghỉ khi lỗ 2% trong ngày hoặc 5% trong tuần"
    if message.startswith("EA initialized"):
        return "EA đã bật, nghỉ khi lời đã chốt trong ngày đạt mục tiêu"
    if message.startswith("New trading day"):
        return "Sang ngày mới, đếm lại rủi ro"
    if message.startswith("Daily trade count cap is off"):
        return "Đang thử, không giới hạn số lệnh trong ngày"
    if message.startswith("Consecutive loss rest is off"):
        return "Đang thử, lỗ liên tiếp cũng không nghỉ"
    if message.startswith("Stop stays within"):
        return "Cắt lỗ không quá 10% giá vào"
    if message.startswith("Stop on the minimum lot is cut"):
        return "Cắt lỗ một lệnh 0.01 tối đa 1,50 USD"
    if message.startswith("Stop cut from"):
        return "Đã kéo cắt lỗ lại cho khớp 1,50 USD"
    if message.startswith("One order only"):
        return "Chỉ một lệnh, không nhồi"
    if message.startswith("Take profit follows"):
        return "Chốt đi theo giá, luôn cách một đoạn bằng mức cắt lỗ"
    if message.startswith("A profit of twice the spread"):
        return "Lời hơn hai lần spread thì đóng, không chờ mức chốt xa"
    if message.startswith("A profit is locked"):
        return "Có lời thì khóa và để chạy tiếp. Cùng chiều phải chờ giá hồi"
    if message.startswith("Banked ticket="):
        return "Đã chốt vì lệnh đang có lời"
    if "has not pulled back" in message:
        return "Chưa vào lại vì giá chưa hồi sau lệnh vừa đóng"
    if message.startswith("Waiting for a one-minute pullback"):
        return "Đang chờ một nến 1 phút hồi lại rồi mới vào"
    if message.startswith("Pullback is too shallow"):
        return "Nhịp hồi còn nông, chưa vào"
    if message.startswith("Pullback is deeper than the stop"):
        return "Nhịp hồi đã sâu hơn cắt lỗ, bỏ lệnh"
    if message.startswith("Move stalled"):
        return "Hai nến không đi tiếp, đã kéo cắt lỗ để chốt"
    if message.startswith("V3. One order"):
        return "Bản 3. Một lệnh, vào khi nến 1 phút vừa hồi. Có lời thì khóa và để chạy"
    if message.startswith("V6. A pullback"):
        return "Bản 6. Hồi đủ nửa cắt lỗ mới vào. Hai nến đứng thì chốt. Học máy chỉ chặn khi đã chứng minh"
    if message.startswith("TP flexed"):
        return "Đã đẩy mức chốt theo giá"
    if message.startswith("Closed ticket="):
        return "Đóng lệnh vì giá đã qua mức cắt lỗ 1,50 USD"
    if message == "Entry side: BUY because 45m and 30m agree up":
        return "Mua vì 45 phút và 30 phút đang lên"
    if message == "Entry side: SELL because 45m and 30m agree down":
        return "Bán vì 45 phút và 30 phút đang xuống"
    if message == "Entry side: BUY because day and 60m agree up":
        return "Mua vì ngày và 60 phút đang lên"
    if message == "Entry side: SELL because day and 60m agree down":
        return "Bán vì ngày và 60 phút đang xuống"
    if message == "Entry side: BUY because the last trade was a sell":
        return "Mua, đổi chiều sau lệnh bán"
    if message == "Entry side: SELL because the last trade was a buy":
        return "Bán, đổi chiều sau lệnh mua"
    if message == "Entry sides: SELL because day and 60m agree down, BUY because 45m and 30m agree up":
        return "Bán theo ngày và 60 phút, đồng thời mua theo 45 phút và 30 phút"
    if message == "Entry sides: BUY because day and 60m agree up, SELL because 45m and 30m agree down":
        return "Mua theo ngày và 60 phút, đồng thời bán theo 45 phút và 30 phút"
    if message.startswith("Buy and sell can both stay open"):
        return "Hai cặp khung trái chiều thì mua và bán cùng lúc"
    if message.startswith("One side at a time"):
        return "Mỗi lúc một phía. Giữ phía của ngày. Nhịp hồi chỉ một lệnh nhỏ khi khung 5 phút đồng ý"
    if message == "Entry side: BUY because day, 60m and M5 agree":
        return "Mua vì ngày, 60 phút và 5 phút cùng lên"
    if message == "Entry side: SELL because day, 60m and M5 agree":
        return "Bán vì ngày, 60 phút và 5 phút cùng xuống"
    if message == "Entry side: BUY because the pullback finished and M5 turned up":
        return "Mua vì nhịp hồi đã xong và khung 5 phút quay lên"
    if message == "Entry side: SELL because the pullback finished and M5 turned down":
        return "Bán vì nhịp hồi đã xong và khung 5 phút quay xuống"
    if message == "Entry side: BUY scalp because 45m, 30m and M5 are up":
        return "Mua một lệnh nhỏ vì 45 phút, 30 phút và 5 phút đang lên"
    if message == "Entry side: SELL scalp because 45m, 30m and M5 are down":
        return "Bán một lệnh nhỏ vì 45 phút, 30 phút và 5 phút đang xuống"
    if message.startswith("DCA on"):
        return "Đã bật nhồi lệnh, tối đa 20 lần, chỉ nhồi phía ngày khi còn cách cắt lỗ"
    if message.startswith("DCA BUY"):
        return "Nhồi thêm một lệnh mua cùng khối lượng"
    if message.startswith("DCA SELL"):
        return "Nhồi thêm một lệnh bán cùng khối lượng"
    if message.startswith("Setup score off until 80"):
        return "Máy học đang ghi lệnh đã đóng, chưa đủ 80 lệnh để chấm"
    if message.startswith("Setup score off"):
        return "Máy học đang ghi lệnh đã đóng, cần 100 lệnh rồi mới được xét"
    if message.startswith("Setup score is recording"):
        return "Máy học đã có lệnh sau, nhưng chưa chứng minh lệnh bỏ là lệnh lỗ"
    if message.startswith("Setup score ready. Later"):
        return "Máy học được chặn lệnh vì các lệnh bỏ sau đó lỗ nhiều hơn lời"
    if message.startswith("Setup score ready"):
        return "Máy học đã đủ lệnh đã đóng và bắt đầu chấm mẫu yếu"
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


def round_trips(deals, specs):
    """Pair today's fills. One position at a time: a sell then a buy is one closed trade."""
    open_trade = None
    closed = []
    for deal in deals:
        side = "BUY" if deal["side"] == "buy" else "SELL"
        price = float(deal["price"])
        volume = float(deal["vol"])
        if open_trade and open_trade["side"] != side and abs(open_trade["volume"] - volume) < 1e-9:
            result = trade_money(open_trade["side"], open_trade["entry"], price, volume, specs)
            closed.append(
                {
                    "side": open_trade["side"],
                    "entry": open_trade["entry"],
                    "close_price": price,
                    "volume": volume,
                    "result": result,
                    "state": "closed",
                }
            )
            open_trade = None
            continue
        open_trade = {"side": side, "entry": price, "volume": volume, "deal": deal["deal"]}
    return closed, open_trade


def _clock(stamp: str) -> float:
    hour, minute, second = stamp.split(":")
    return int(hour) * 3600 + int(minute) * 60 + float(second)


def _deals_for_session(journal_text, session_local):
    """Keep fills from the current EA attach. An earlier magic is a finished demo day."""
    start = _clock(session_local) if session_local else None
    clock_re = re.compile(r"(\d\d:\d\d:\d\d\.\d+)")
    deals = []
    for line in (journal_text or "").splitlines():
        match = DEAL_RE.search(line)
        if not match:
            continue
        if start is not None:
            stamp = clock_re.search(line)
            if stamp and _clock(stamp.group(1)) < start:
                continue
        deals.append(match.groupdict())
    return deals


def apply_closes(summary, journal_text):
    """Fill the real close price. The expert log only stores the planned loss at entry."""
    deals = _deals_for_session(journal_text, summary.get("session_local"))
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
    closed, leftover = round_trips(deals, specs)
    summary["day_trades"] = closed
    if closed and not summary.get("risk_seen"):
        summary["risk"]["daily_pnl"] = round(sum(item["result"] for item in closed), 2)
    if not summary.get("last_order") and closed:
        summary["last_order"] = dict(closed[-1])
    if leftover and not summary.get("position") and not summary.get("last_order"):
        summary["position"] = {
            "side": leftover["side"],
            "entry": leftover["entry"],
            "volume": leftover["volume"],
            "sl": None,
            "tp": None,
            "state": "open",
            "deal": leftover["deal"],
        }
        summary["status"] = "open"
        summary["status_label"] = "Đang giữ lệnh"
        summary["blocker"] = None
    summary.pop("risk_seen", None)
    summary.pop("unbooked", None)
    summary.pop("specs", None)
    return summary


def summarize(events):
    symbol = events[-1]["symbol"] if events else "XAUUSD"
    timeframe = events[-1]["tf"] if events else "M1"
    position = None
    last_order = None
    risk = {"daily_pnl": 0.0, "trades": 0, "consec": 0, "halted": False, "target": 2.0, "money_halt": True}
    blocker = None
    stopped = False
    specs = None
    unbooked = []
    frames = None
    risk_seen = False
    magic = None

    for event in events:
        msg = event["msg"]
        found_magic = MAGIC_RE.search(msg)
        if found_magic:
            magic = int(found_magic.group(1))
        if "caps are off" in msg:
            risk["money_halt"] = False
        target = TARGET_RE.search(msg)
        if target:
            risk["target"] = float(target.group("target"))
            risk["money_halt"] = True
        frame_match = FRAME_RE.search(msg)
        if frame_match:
            frames = frame_match.groupdict()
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
            risk_seen = True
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
    elif risk["halted"] and blocker:
        status = "waiting"
        status_label = "Nghỉ đến hết ngày"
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
        "frames": frames,
        "last_local": events[-1]["local"] if events else "",
        "session_local": events[0]["local"] if events else "",
        "specs": specs,
        "unbooked": unbooked,
        "risk_seen": risk_seen,
        "magic": magic,
    }


def trips_from_deals(deals):
    """Pair entry and exit fills that share one position id."""
    opened = {}
    closed = []
    for deal in deals:
        key = deal["position_id"]
        if deal["entry"] == "in":
            opened[key] = deal
            continue
        if deal["entry"] != "out":
            continue
        src = opened.pop(key, None)
        if src is None:
            continue
        result = deal["profit"] + deal.get("swap", 0.0) + deal.get("commission", 0.0)
        closed.append(
            {
                "side": src["side"],
                "entry": src["price"],
                "close_price": deal["price"],
                "volume": src["volume"],
                "result": round(result, 2),
                "state": "closed",
            }
        )
    return closed


def apply_runtime(summary, runtime):
    """Live account numbers replace the log when MetaTrader answers."""
    summary["runtime_connected"] = bool(runtime and runtime.get("connected"))
    summary["balance"] = None
    summary["equity"] = None
    summary["bid"] = None
    summary["ask"] = None
    if not summary["runtime_connected"]:
        return summary

    summary["balance"] = runtime["balance"]
    summary["equity"] = runtime["equity"]
    summary["bid"] = runtime.get("bid")
    summary["ask"] = runtime.get("ask")
    position = runtime.get("position")
    closed = runtime.get("closed") or []
    if runtime.get("magic_matched"):
        summary["day_trades"] = closed
        summary["risk"]["daily_pnl"] = round(sum(item["result"] for item in closed), 2)
        summary["risk"]["trades"] = len(closed)
        consec = 0
        for item in reversed(closed):
            if item["result"] < 0:
                consec += 1
            else:
                break
        summary["risk"]["consec"] = consec
        if not position and closed:
            summary["last_order"] = dict(closed[-1])
    if position:
        summary["position"] = position
        summary["status"] = "open"
        summary["status_label"] = "Đang giữ lệnh"
        summary["blocker"] = None
    elif summary.get("status") == "open":
        summary["position"] = None
        if summary.get("risk", {}).get("halted") and summary.get("blocker"):
            summary["status"] = "waiting"
            summary["status_label"] = "Nghỉ đến hết ngày"
        elif summary.get("blocker"):
            summary["status"] = "waiting"
            summary["status_label"] = "Đang đứng ngoài"
        else:
            summary["status"] = "watching"
            summary["status_label"] = "Đang theo dõi"
    return summary


def _runtime_rows(raw_deals, offset, today):
    rows = []
    for deal in raw_deals:
        symbol = getattr(deal, "symbol", "")
        magic = getattr(deal, "magic", 0)
        if symbol != "XAUUSD" or not magic:
            continue
        when = datetime.fromtimestamp(deal.time) + offset
        if when.date() != today:
            continue
        if deal.type == 0:
            side = "BUY"
        elif deal.type == 1:
            side = "SELL"
        else:
            continue
        entry = {0: "in", 1: "out", 3: "out"}.get(deal.entry)
        if entry is None:
            continue
        rows.append(
            {
                "magic": magic,
                "position_id": deal.position_id,
                "entry": entry,
                "side": side,
                "price": float(deal.price),
                "volume": float(deal.volume),
                "profit": float(deal.profit),
                "swap": float(deal.swap),
                "commission": float(deal.commission),
                "time": when,
            }
        )
    rows.sort(key=lambda item: item["time"])
    return rows


def read_runtime(magic):
    """Read the open position, quote, and today's fills from the running terminal."""
    try:
        import MetaTrader5 as mt5
    except ImportError:
        return {"connected": False}
    try:
        with _RUNTIME_LOCK:
            if not mt5.initialize():
                return {"connected": False}
            info = mt5.account_info()
            if info is None:
                return {"connected": False}
            tick = mt5.symbol_info_tick("XAUUSD")
            spec = mt5.symbol_info("XAUUSD")
            positions = mt5.positions_get(symbol="XAUUSD") or ()
            now = datetime.now()
            raw = mt5.history_deals_get(now - timedelta(days=2), now + timedelta(days=1)) or ()
    except Exception:
        return {"connected": False}

    offset = timedelta(0)
    if tick is not None:
        offset = now - datetime.fromtimestamp(tick.time)
    rows = _runtime_rows(raw, offset, now.date())
    if magic is None:
        magics = [row["magic"] for row in rows]
        magic = max(magics) if magics else None
    matched = [row for row in rows if magic is not None and row["magic"] == magic]
    chosen = None
    for pos in positions:
        if magic is None or pos.magic == magic:
            chosen = pos
            break
    position = None
    if chosen is not None:
        position = {
            "side": "BUY" if chosen.type == 0 else "SELL",
            "volume": float(chosen.volume),
            "entry": float(chosen.price_open),
            "sl": float(chosen.sl) if chosen.sl else None,
            "tp": float(chosen.tp) if chosen.tp else None,
            "price": float(chosen.price_current),
            "floating": round(float(chosen.profit) + float(chosen.swap), 2),
            "state": "open",
            "deal": str(chosen.ticket),
        }
        if spec is not None and position["sl"] is not None:
            position["sl_result"] = trade_money(
                position["side"],
                position["entry"],
                position["sl"],
                position["volume"],
                {"tick": float(spec.trade_tick_size), "tick_value": float(spec.trade_tick_value)},
            )
    return {
        "connected": True,
        "balance": round(float(info.balance), 2),
        "equity": round(float(info.equity), 2),
        "bid": None if tick is None else float(tick.bid),
        "ask": None if tick is None else float(tick.ask),
        "magic_matched": magic is not None,
        "closed": trips_from_deals(matched),
        "position": position,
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
    apply_runtime(summary, read_runtime(summary.get("magic")))
    summary["terminal_running"] = terminal_running()
    summary["log_file"] = str(path) if path else ""
    summary["updated_at"] = datetime.now().strftime("%H:%M:%S")
    if summary["terminal_running"] and summary["status"] == "watching" and not events:
        summary["status_label"] = "Chưa thấy log EA hôm nay"
    if not summary["terminal_running"] and summary["status"] != "open":
        summary["status"] = "offline"
        summary["status_label"] = "MetaTrader không chạy"
    return summary
