import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "dashboard"))

from status import apply_closes, parse_events, summarize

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
    assert state["blocker"]["gate"] == "trend"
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


def test_open_position_hides_the_blocker():
    text = SAMPLE.replace("Position 1 closed", "still working").replace(
        "[SKIP] Multi-timeframe trend conflict or neutral",
        "[INFO] heartbeat",
    )
    state = summarize(parse_events(text))
    assert state["status"] == "open"
    assert state["position"]["side"] == "SELL"
    assert state["blocker"] is None


if __name__ == "__main__":
    test_closed_fallback_trade_is_waiting_on_trend()
    test_closed_sell_books_the_fill_not_the_planned_loss()
    test_risk_log_after_close_is_left_alone()
    test_open_position_hides_the_blocker()
    print("ok")
