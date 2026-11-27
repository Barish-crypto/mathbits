import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "dashboard"))

from status import apply_closes, apply_runtime, parse_events, summarize, trade_money, trips_from_deals

JOURNAL = """
QQ	0	16:31:29.293	Trades	'5059553114': deal #1 sell 0.01 XAUUSD at 3679.76 done (based on order #9)
QQ	0	16:32:00.161	Trades	'5059553114': deal #2 buy 0.01 XAUUSD at 3679.29 done (based on order #8)
"""

SAMPLE = """
XX\t0\t16:31:28.766\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 10:50:24] [INFO] === GOLD SCALPER V2 started ===
XX\t0\t16:31:28.793\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 10:50:24] [INFO] EA initialized. Stop when closed profit reaches 2.00 USD.
XX\t0\t16:31:29.031\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 11:31:29] [INFO] Strict setup not ready. Fallback entry.
XX\t0\t16:31:29.031\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 11:31:29] [INFO] FALLBACK SELL | entry=3679.76 sl=3680.23 tp=3678.83 vol=0.0100 plannedLoss=0.4700 budget=0.5000
XX\t0\t16:31:29.293\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 11:31:29] [TRADE] OPEN SELL vol=0.0100 sl=3680.23 tp=3678.83 deal=1
XX\t0\t16:31:58.592\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 11:31:59] [INFO] SL modified ticket=1 newSL=3679.29
XX\t0\t16:32:00.236\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 11:32:00] [INFO] Position 1 closed
XX\t0\t16:32:00.236\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 11:32:00] [SKIP] Multi-timeframe trend conflict or neutral
"""


def test_closed_fallback_trade_is_waiting_on_trend():
    state = summarize(parse_events(SAMPLE))
    assert state["status"] == "waiting"
    assert state["blocker"]["gate"] == "higher"
    assert state["position"] is None
    assert state["last_order"]["side"] == "SELL"
    assert state["last_order"]["state"] == "closed"
    assert state["last_order"]["entry"] == 3679.76
    assert state["last_order"]["sl"] == 3679.29
    assert state["risk"]["target"] == 2.0


def test_closed_sell_books_the_fill_not_the_planned_loss():
    state = apply_closes(summarize(parse_events(SAMPLE)), JOURNAL)
    assert state["last_order"]["close_price"] == 3679.29
    assert state["last_order"]["result"] == 0.47
    assert state["risk"]["daily_pnl"] == 0.47
    assert "unbooked" not in state


def test_risk_log_after_close_is_left_alone():
    text = SAMPLE + "XX\t0\t16:33:00.000\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 11:33:00] [INFO] Risk state: dailyPnL=0.40 trades=1 consecLosses=0 halted=NO\n"
    state = apply_closes(summarize(parse_events(text)), JOURNAL)
    assert state["last_order"]["result"] == 0.47
    assert state["risk"]["daily_pnl"] == 0.40


def test_higher_frames_are_read_from_the_log():
    line = "XX\t0\t16:32:00.300\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 11:32:00] [INFO] Higher frames: D1=UP H1=DOWN M45=UP M30=FLAT\n"
    state = summarize(parse_events(SAMPLE + line))
    assert state["frames"] == {"d1": "UP", "h1": "DOWN", "m45": "UP", "m30": "FLAT"}


def test_halt_after_four_losses_is_named_in_vietnamese():
    text = SAMPLE + "XX\t0\t16:33:00.000\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 11:33:00] [INFO] Risk state: dailyPnL=-9.20 trades=6 consecLosses=4 halted=YES\n"
    text += "XX\t0\t16:33:00.100\tGOLD_SCALPER_V2 (XAUUSD,M1)\t[2026.11.27 11:33:00] [SKIP] Max consecutive losses reached\n"
    state = summarize(parse_events(text))
    assert state["status_label"] == "Nghỉ đến hết ngày"
    assert state["blocker"]["text"] == "Đủ số lệnh lỗ liên tiếp, nghỉ đến hết ngày"
    assert state["blocker"]["gate"] == "risk"


def test_new_session_ignores_the_finished_demo_day():
    fresh = (
        "XX\t0\t17:55:00.000\tGOLD_SCALPER_V2 (XAUUSD,M1)\t"
        "[2026.11.27 12:55:00] [INFO] === GOLD SCALPER V2 started ===\n"
        "XX\t0\t17:55:00.100\tGOLD_SCALPER_V2 (XAUUSD,M1)\t"
        "[2026.11.27 12:55:00] [INFO] Risk state: dailyPnL=0.00 trades=0 consecLosses=0 halted=NO\n"
    )
    state = apply_closes(summarize(parse_events(SAMPLE + fresh)), JOURNAL)
    assert state["risk"]["daily_pnl"] == 0.0
    assert state["risk"]["halted"] is False
    assert state["day_trades"] == []
    assert state["last_order"] is None
    assert state["status_label"] == "Đang theo dõi"


def test_unready_setup_score_is_named_in_vietnamese():
    text = (
        "XX\t0\t18:40:00.000\tGOLD_SCALPER_V2 (XAUUSD,M1)\t"
        "[2026.11.27 13:40:00] [INFO] === GOLD SCALPER V2 started ===\n"
        "XX\t0\t18:40:00.100\tGOLD_SCALPER_V2 (XAUUSD,M1)\t"
        "[2026.11.27 13:40:00] [INFO] Setup score off until 80 closed trades. Have 0.\n"
    )
    state = summarize(parse_events(text))
    assert state["events"][-1]["text"] == "Máy học đang ghi lệnh đã đóng, chưa đủ 80 lệnh để chấm"


def test_day_and_hour_split_is_named_in_vietnamese():
    text = (
        "XX\t0\t18:20:00.000\tGOLD_SCALPER_V2 (XAUUSD,M1)\t"
        "[2026.11.27 13:20:00] [INFO] === GOLD SCALPER V2 started ===\n"
        "XX\t0\t18:20:00.100\tGOLD_SCALPER_V2 (XAUUSD,M1)\t"
        "[2026.11.27 13:20:00] [SKIP] Day and 60m do not agree\n"
    )
    state = summarize(parse_events(text))
    assert state["blocker"]["text"] == "Ngày và 60 phút chưa cùng hướng"
    assert state["blocker"]["gate"] == "higher"


def test_testing_session_shows_the_money_caps_are_off():
    text = (
        "XX\t0\t18:11:00.000\tGOLD_SCALPER_V2 (XAUUSD,M1)\t"
        "[2026.11.27 13:11:00] [INFO] === GOLD SCALPER V2 started ===\n"
        "XX\t0\t18:11:00.100\tGOLD_SCALPER_V2 (XAUUSD,M1)\t"
        "[2026.11.27 13:11:00] [INFO] EA initialized. Daily profit and loss caps are off for testing. Magic 2026112702.\n"
    )
    state = summarize(parse_events(text))
    assert state["risk"]["money_halt"] is False
    assert state["events"][-1]["text"] == "EA đã bật. Đang thử, chưa nghỉ khi lời hoặc lỗ chạm 10 USD"
    assert state["magic"] == 2026112702


def test_open_position_hides_the_blocker():
    text = SAMPLE.replace("Position 1 closed", "still working").replace(
        "[SKIP] Multi-timeframe trend conflict or neutral",
        "[INFO] heartbeat",
    )
    state = summarize(parse_events(text))
    assert state["status"] == "open"
    assert state["position"]["side"] == "SELL"
    assert state["blocker"] is None


def test_runtime_open_position_replaces_the_log():
    state = summarize(parse_events(SAMPLE))
    runtime = {
        "connected": True,
        "balance": 99.16,
        "equity": 100.76,
        "bid": 3665.11,
        "ask": 3665.26,
        "magic_matched": True,
        "closed": [],
        "position": {
            "side": "SELL",
            "volume": 0.01,
            "entry": 3666.86,
            "sl": 3668.47,
            "tp": 3663.97,
            "price": 3665.26,
            "floating": 1.6,
            "state": "open",
        },
    }
    apply_runtime(state, runtime)
    assert state["status"] == "open"
    assert state["position"]["entry"] == 3666.86
    assert state["position"]["floating"] == 1.6
    assert state["balance"] == 99.16
    assert state["equity"] == 100.76
    assert state["bid"] == 3665.11
    assert state["blocker"] is None
    assert state["runtime_connected"] is True


def test_runtime_flat_account_clears_a_stale_open_log():
    text = SAMPLE.replace("Position 1 closed", "still working").replace(
        "[SKIP] Multi-timeframe trend conflict or neutral",
        "[INFO] heartbeat",
    )
    state = summarize(parse_events(text))
    closed = [
        {"side": "SELL", "entry": 3667.36, "close_price": 3666.61, "volume": 0.01, "result": 0.75, "state": "closed"},
        {"side": "SELL", "entry": 3666.10, "close_price": 3667.60, "volume": 0.01, "result": -1.50, "state": "closed"},
    ]
    apply_runtime(
        state,
        {
            "connected": True,
            "balance": 99.16,
            "equity": 99.16,
            "bid": 3666.0,
            "ask": 3666.15,
            "magic_matched": True,
            "closed": closed,
            "position": None,
        },
    )
    assert state["position"] is None
    assert state["status"] == "watching"
    assert state["risk"]["daily_pnl"] == -0.75
    assert state["risk"]["trades"] == 2
    assert state["risk"]["consec"] == 1
    assert state["last_order"]["close_price"] == 3667.60
    assert state["day_trades"] == closed


def test_runtime_pairs_an_entry_with_its_exit():
    closed = trips_from_deals(
        [
            {"position_id": 7, "entry": "in", "side": "SELL", "price": 3666.86, "volume": 0.01, "profit": 0, "swap": 0, "commission": 0},
            {"position_id": 7, "entry": "out", "side": "BUY", "price": 3665.26, "volume": 0.01, "profit": 1.6, "swap": 0, "commission": 0},
        ]
    )
    assert len(closed) == 1
    assert closed[0]["result"] == 1.6
    assert closed[0]["close_price"] == 3665.26
    assert closed[0]["side"] == "SELL"


def test_trailed_sell_stop_locks_a_profit():
    result = trade_money("SELL", 3666.86, 3666.06, 0.01, {"tick": 0.01, "tick_value": 1.0})
    assert result == 0.8


def test_runtime_offline_leaves_the_log_numbers():
    state = apply_closes(summarize(parse_events(SAMPLE)), JOURNAL)
    apply_runtime(state, {"connected": False})
    assert state["runtime_connected"] is False
    assert state["balance"] is None
    assert state["last_order"]["result"] == 0.47
    assert state["status"] == "waiting"


if __name__ == "__main__":
    test_closed_fallback_trade_is_waiting_on_trend()
    test_closed_sell_books_the_fill_not_the_planned_loss()
    test_risk_log_after_close_is_left_alone()
    test_higher_frames_are_read_from_the_log()
    test_halt_after_four_losses_is_named_in_vietnamese()
    test_new_session_ignores_the_finished_demo_day()
    test_unready_setup_score_is_named_in_vietnamese()
    test_day_and_hour_split_is_named_in_vietnamese()
    test_testing_session_shows_the_money_caps_are_off()
    test_open_position_hides_the_blocker()
    test_runtime_open_position_replaces_the_log()
    test_runtime_flat_account_clears_a_stale_open_log()
    test_runtime_pairs_an_entry_with_its_exit()
    test_trailed_sell_stop_locks_a_profit()
    test_runtime_offline_leaves_the_log_numbers()
    print("ok")
