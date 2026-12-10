"""The Master Brain bridge must be read-only and fail safe.

It reads MT5 state into a snapshot file. These tests pin three things: it never
touches an order API, it reports Unavailable instead of guessing when MT5 is
down, and it marks data Stale when the tick or the last closed M1 bar is old.
"""
import datetime
import importlib.util
import json
import os
import tempfile
import unittest
from collections import namedtuple

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODULE = os.path.join(ROOT, "build", "master_brain_bridge.py")
UTC = datetime.timezone.utc
NOW = datetime.datetime(2026, 12, 10, 13, 0, 0, tzinfo=UTC)
OFFSET = 2

Account = namedtuple("Account", "login server currency balance equity margin_free trade_mode", defaults=(0,))
Terminal = namedtuple("Terminal", "trade_allowed")
Tick = namedtuple("Tick", "time bid ask")
SymInfo = namedtuple("SymInfo", "point")
Pos = namedtuple("Pos", "type volume profit")
READ_ONLY = {
    "initialize", "shutdown", "last_error", "account_info", "terminal_info",
    "symbol_info_tick", "symbol_info", "copy_rates_from_pos", "positions_get",
}


def load_module():
    spec = importlib.util.spec_from_file_location("master_brain_bridge", MODULE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def to_server_epoch(utc_dt):
    return int(utc_dt.timestamp()) + OFFSET * 3600


class FakeApi:
    TIMEFRAME_M1, TIMEFRAME_M5, TIMEFRAME_M15 = 1, 5, 15
    TIMEFRAME_H1, TIMEFRAME_H4, TIMEFRAME_D1 = 16385, 16388, 16408
    PERIODS = {1: 60, 5: 300, 15: 900, 16385: 3600, 16388: 14400, 16408: 86400}

    def __init__(self, ok=True, tick_lag=5, m1_age=30, login=5059836009):
        self.ok = ok
        self.tick_lag = tick_lag
        self.m1_age = m1_age
        self.login = login
        self.calls = []
        self.shut = False

    def _log(self, name):
        self.calls.append(name)

    def initialize(self):
        self._log("initialize")
        return self.ok

    def last_error(self):
        self._log("last_error")
        return (-10003, "IPC initialize failed")

    def shutdown(self):
        self._log("shutdown")
        self.shut = True

    def account_info(self):
        self._log("account_info")
        return Account(self.login, "Broker-Demo", "USD", 100.0, 100.0, 90.0)

    def terminal_info(self):
        self._log("terminal_info")
        return Terminal(True)

    def symbol_info(self, symbol):
        self._log("symbol_info")
        return SymInfo(0.01)

    def symbol_info_tick(self, symbol):
        self._log("symbol_info_tick")
        return Tick(to_server_epoch(NOW - datetime.timedelta(seconds=self.tick_lag)), 2400.10, 2400.25)

    def copy_rates_from_pos(self, symbol, timeframe, start, count):
        self._log("copy_rates_from_pos")
        period = self.PERIODS[timeframe]
        age = self.m1_age if timeframe == self.TIMEFRAME_M1 else 30
        close_utc = NOW - datetime.timedelta(seconds=age)
        open_epoch = to_server_epoch(close_utc - datetime.timedelta(seconds=period))
        return [{"time": open_epoch}]

    def positions_get(self, symbol=None):
        self._log("positions_get")
        return (Pos(0, 0.01, 1.25),)


class BridgeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mod = load_module()

    def test_no_package_reports_unavailable(self):
        snap = self.mod.collect(None, now=NOW)
        self.assertEqual(snap["mt5_connection"], "Unavailable")
        self.assertEqual(snap["market_data_status"], "Unavailable")
        self.assertIn("not installed", snap["errors"][0])

    def test_terminal_down_reports_unavailable_with_error_code(self):
        api = FakeApi(ok=False)
        snap = self.mod.collect(api, now=NOW)
        self.assertEqual(snap["mt5_connection"], "Unavailable")
        self.assertIn("IPC initialize failed", snap["errors"][0])
        self.assertNotIn("account", snap)

    def test_fresh_when_tick_and_m1_bar_within_limits(self):
        snap = self.mod.collect(FakeApi(tick_lag=5, m1_age=30), now=NOW)
        self.assertEqual(snap["market_data_status"], "Fresh & Synchronized")
        self.assertEqual(snap["stale_reasons"], [])
        self.assertEqual(snap["price"]["spread_points"], 15)

    def test_stale_when_tick_lag_over_30_seconds(self):
        snap = self.mod.collect(FakeApi(tick_lag=45, m1_age=30), now=NOW)
        self.assertEqual(snap["market_data_status"], "Stale")
        self.assertTrue(any("tick lag" in r for r in snap["stale_reasons"]))

    def test_stale_when_last_closed_m1_bar_over_90_seconds(self):
        snap = self.mod.collect(FakeApi(tick_lag=5, m1_age=120), now=NOW)
        self.assertEqual(snap["market_data_status"], "Stale")
        self.assertTrue(any("M1 bar" in r for r in snap["stale_reasons"]))

    def test_login_is_masked_and_only_read_calls_are_made(self):
        api = FakeApi()
        snap = self.mod.collect(api, now=NOW)
        self.assertEqual(snap["account"]["login_masked"], "****6009")
        self.assertNotIn("5059836009", json.dumps(snap))
        self.assertTrue(set(api.calls) <= READ_ONLY, set(api.calls) - READ_ONLY)
        self.assertTrue(api.shut, "shutdown must run after reading")

    def test_module_source_references_no_order_api(self):
        with open(MODULE, encoding="utf-8") as handle:
            source = handle.read()
        for forbidden in ("order_send", "order_check", "OrderSend", "order_calc"):
            self.assertNotIn(forbidden, source)

    def test_positions_and_monitoring_healthy_when_fresh(self):
        snap = self.mod.collect(FakeApi(tick_lag=5, m1_age=30), now=NOW)
        self.assertEqual(snap["reconciliation_status"], "MATCHED")
        self.assertEqual(snap["monitoring_status"], "HEALTHY")
        self.assertEqual(snap["positions"]["count"], 1)
        self.assertEqual(snap["positions"]["buy_lots"], 0.01)
        self.assertEqual(snap["positions"]["floating_pnl"], 1.25)

    def test_news_csv_normal_vs_blackout(self):
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = os.path.join(tmp, "news.csv")
            with open(csv_path, "w", encoding="ascii") as handle:
                handle.write("# test\n2026.12.10 15:10\n2026.12.11 15:00\n")
            # NOW is 13:00 UTC = 15:00 server (offset +2) -> within 30m of 15:10
            state_blk, _ = self.mod.evaluate_news_csv(csv_path, NOW, OFFSET)
            self.assertEqual(state_blk, "BLOCK_NEW_ENTRIES")
            pre = datetime.datetime(2026, 12, 10, 12, 25, 0, tzinfo=UTC)  # 14:25 server -> 45m before 15:10
            state_red, _ = self.mod.evaluate_news_csv(csv_path, pre, OFFSET)
            self.assertEqual(state_red, "REDUCE_RISK")
            later = datetime.datetime(2026, 12, 10, 14, 0, 0, tzinfo=UTC)  # 16:00 server
            state_ok, _ = self.mod.evaluate_news_csv(csv_path, later, OFFSET)
            self.assertEqual(state_ok, "NORMAL")

    def test_snapshot_written_as_utf8_json_without_bom(self):
        snap = self.mod.collect(None, now=NOW)
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "nested", "market_snapshot.json")
            self.mod.write_snapshot(snap, path)
            with open(path, "rb") as handle:
                raw = handle.read()
        self.assertFalse(raw.startswith(b"\xef\xbb\xbf"))
        self.assertNotIn(b"\x00", raw)
        self.assertEqual(json.loads(raw.decode("utf-8"))["mt5_connection"], "Unavailable")


    def test_mtf_summary_computes_bullish_alignment_and_atr(self):
        # 60 rising bars -> close > ema20 > ema50 => BULLISH
        rates = [
            {"time": 1000 + i * 60, "high": 2400.0 + i * 0.5 + 0.4, "low": 2400.0 + i * 0.5 - 0.4, "close": 2400.0 + i * 0.5}
            for i in range(60)
        ]
        info = self.mod._analyze_tf(rates, 0.01)
        self.assertEqual(info["bias"], "BULLISH")
        self.assertGreater(info["ema20"], info["ema50"])
        self.assertGreater(info["atr14_points"], 0)
        self.assertEqual(info["swing_high_20"], round(max(r["high"] for r in rates[-20:]), 2))

    def test_ea_heartbeat_alive_stale_and_missing(self):
        self.assertEqual(self.mod.evaluate_ea_heartbeat(None, NOW)["status"], "MISSING")
        with tempfile.TemporaryDirectory() as tmp:
            log_path = os.path.join(tmp, "DOW_LIVERMORE_XAU_status.log")
            with open(log_path, "w", encoding="utf-8") as handle:
                handle.write("2026.12.10 15:00 | eq=163.82 | cap=4.91 | flat\n")
            os.utime(log_path, (NOW.timestamp() - 60, NOW.timestamp() - 60))
            alive = self.mod.evaluate_ea_heartbeat(log_path, NOW)
            self.assertEqual(alive["status"], "ALIVE")
            self.assertEqual(alive["age_sec"], 60)
            self.assertIn("cap=4.91", alive["last_line"])

            os.utime(log_path, (NOW.timestamp() - 600, NOW.timestamp() - 600))
            stale = self.mod.evaluate_ea_heartbeat(log_path, NOW)
            self.assertEqual(stale["status"], "STALE")
            self.assertEqual(stale["age_sec"], 600)

            snap = self.mod.collect(FakeApi(), now=NOW, ea_log=log_path)
            self.assertEqual(snap["ea_heartbeat"]["status"], "STALE")

    def test_maintenance_readiness_passes_only_when_all_automated_gates_pass(self):
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = os.path.join(tmp, "news.csv")
            with open(csv_path, "w", encoding="ascii") as handle:
                handle.write("2026.12.11 15:00\n")
            ok_snap = self.mod.collect(FakeApi(tick_lag=5, m1_age=30), now=NOW, news_csv=csv_path)
            self.assertTrue(ok_snap["maintenance_exit_check"]["ready_for_user_disable"])
            self.assertEqual(ok_snap["maintenance_exit_check"]["blockers"], [])

            stale_snap = self.mod.collect(FakeApi(tick_lag=45, m1_age=30), now=NOW, news_csv=csv_path)
            self.assertFalse(stale_snap["maintenance_exit_check"]["ready_for_user_disable"])
            self.assertTrue(any("market_data_status" in b for b in stale_snap["maintenance_exit_check"]["blockers"]))

        down_snap = self.mod.collect(None, now=NOW)
        self.assertFalse(down_snap["maintenance_exit_check"]["ready_for_user_disable"])
        self.assertTrue(any("mt5_connection" in b for b in down_snap["maintenance_exit_check"]["blockers"]))

    def test_account_trade_mode_is_reported(self):
        snap = self.mod.collect(FakeApi(), now=NOW)
        self.assertEqual(snap["account"]["trade_mode"], "DEMO")
        self.assertEqual(self.mod.TRADE_MODE_NAMES[2], "REAL")

    def test_multi_ea_heartbeat_picks_freshest_active_ea(self):
        with tempfile.TemporaryDirectory() as tmp:
            files_dir = os.path.join(tmp, "MQL5", "Files")
            os.makedirs(files_dir)
            liv = os.path.join(files_dir, "DOW_LIVERMORE_XAU_status.log")
            gsv = os.path.join(files_dir, "GOLD_SCALPER_V2.log")
            with open(liv, "w", encoding="utf-8") as h:
                h.write("liv old\n")
            with open(gsv, "w", encoding="utf-8") as h:
                h.write("gsv fresh\n")
            os.utime(liv, (NOW.timestamp() - 900, NOW.timestamp() - 900))
            os.utime(gsv, (NOW.timestamp() - 20, NOW.timestamp() - 20))
            freshest, per_ea = self.mod.evaluate_all_ea_heartbeats(tmp, NOW)
            self.assertEqual(freshest["ea"], "GOLD_SCALPER_V2")
            self.assertEqual(freshest["status"], "ALIVE")
            self.assertEqual(per_ea["DOW_LIVERMORE_XAU"]["status"], "STALE")
            self.assertEqual(per_ea["GOLD_SCALPER_V2"]["status"], "ALIVE")

    def test_write_snapshot_retries_transient_permission_error(self):
        snap = self.mod.collect(None, now=NOW)
        orig_replace = os.replace
        calls = {"n": 0}

        def flaky_replace(src, dst):
            calls["n"] += 1
            if calls["n"] < 2:
                raise PermissionError("file busy")
            return orig_replace(src, dst)

        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "market_snapshot.json")
            self.mod.os.replace = flaky_replace
            try:
                self.mod.write_snapshot(snap, path, retries=3, retry_delay=0.0)
            finally:
                self.mod.os.replace = orig_replace
            self.assertEqual(calls["n"], 2)
            self.assertTrue(os.path.exists(path))

    def test_risk_budget_check_compares_m1_atr_against_effective_cap(self):
        ok = self.mod.evaluate_risk_budget(163.82, 350.0)
        self.assertEqual(ok["effective_cap_usd"], 4.91)
        self.assertEqual(ok["m1_atr_stop_usd"], 3.5)
        self.assertTrue(ok["m1_affordable"])

        too_wide = self.mod.evaluate_risk_budget(163.82, 650.0)
        self.assertFalse(too_wide["m1_affordable"])

        capped = self.mod.evaluate_risk_budget(500.0, 480.0, spread_points=15)
        self.assertEqual(capped["effective_cap_usd"], 5.0)
        self.assertTrue(capped["m1_affordable"])
        self.assertTrue(capped["spread_ok"])

        wide_spread = self.mod.evaluate_risk_budget(163.82, 300.0, spread_points=85)
        self.assertFalse(wide_spread["spread_ok"])

    def test_gold_monitor_1m_bat_is_portable_ascii_crlf(self):
        bat = os.path.join(ROOT, "GOLD_MONITOR_1M.bat")
        with open(bat, "rb") as handle:
            raw = handle.read()
        self.assertTrue(raw.startswith(b"@echo off\r\n"))
        self.assertNotIn(b"\n", raw.replace(b"\r\n", b""))
        text = raw.decode("ascii")
        self.assertIn('pushd "%~dp0"', text)
        self.assertIn("master_brain_bridge.py --loop-sec 60", text)

    def test_evaluate_session_classifies_overlap_rollover_and_weekend(self):
        self.assertEqual(self.mod.evaluate_session(datetime.datetime(2026, 12, 10, 14, 0, tzinfo=UTC), 2), "LONDON_NY_OVERLAP")
        self.assertEqual(self.mod.evaluate_session(datetime.datetime(2026, 12, 10, 21, 15, tzinfo=UTC), 2), "ROLLOVER_BREAK")
        self.assertEqual(self.mod.evaluate_session(datetime.datetime(2026, 12, 10, 22, 10, tzinfo=UTC), 2), "ROLLOVER_BREAK")
        self.assertEqual(self.mod.evaluate_session(datetime.datetime(2026, 12, 12, 10, 0, tzinfo=UTC), 2), "WEEKEND")
        self.assertEqual(self.mod.evaluate_session(datetime.datetime(2026, 12, 10, 3, 0, tzinfo=UTC), 2), "ASIA")

    def test_format_status_line_includes_session_and_budget(self):
        snap = self.mod.collect(FakeApi(), now=NOW)
        snap["risk_budget_check"] = {"effective_cap_usd": 4.91, "m1_atr_stop_usd": 3.0, "m1_affordable": True}
        line = self.mod.format_status_line(snap, "out.json")
        self.assertIn("mode=DEMO", line)
        self.assertIn("session=LONDON_NY_OVERLAP", line)
        self.assertIn("budget=OK", line)


if __name__ == "__main__":
    unittest.main()
