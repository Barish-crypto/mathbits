"""Unit tests for build/system_check.py."""
import importlib.util
import json
import os
import tempfile
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODULE = os.path.join(ROOT, "build", "system_check.py")


def load_module():
    spec = importlib.util.spec_from_file_location("system_check", MODULE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class SystemCheckTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mod = load_module()

    def test_file_parity_detects_synced_out_of_sync_and_missing(self):
        with tempfile.TemporaryDirectory() as tmp:
            a = os.path.join(tmp, "a.bin")
            b = os.path.join(tmp, "b.bin")
            with open(a, "wb") as h:
                h.write(b"same")
            self.assertEqual(self.mod.check_file_parity(a, b), "MT5_MISSING")
            with open(b, "wb") as h:
                h.write(b"same")
            self.assertEqual(self.mod.check_file_parity(a, b), "SYNCED")
            with open(b, "wb") as h:
                h.write(b"diff")
            self.assertEqual(self.mod.check_file_parity(a, b), "OUT_OF_SYNC")

    def test_collect_report_fails_safe_on_missing_state(self):
        with tempfile.TemporaryDirectory() as tmp:
            rep = self.mod.collect_report(
                root=tmp,
                mt5_dir=tmp,
                state_path=os.path.join(tmp, "missing_state.json"),
                snap_path=os.path.join(tmp, "missing_snap.json"),
            )
        self.assertTrue(rep["maintenance_mode"])
        self.assertEqual(rep["mt5_connection"], "Unavailable")
        self.assertFalse(rep["maintenance_exit_ready"])

    def test_collect_report_reads_valid_state_and_snapshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            st = os.path.join(tmp, "state.json")
            sn = os.path.join(tmp, "snap.json")
            with open(st, "w", encoding="utf-8") as h:
                json.dump({"maintenance_mode": False}, h)
            with open(sn, "w", encoding="utf-8") as h:
                json.dump({
                    "mt5_connection": "Connected",
                    "account": {"trade_mode": "DEMO"},
                    "session": "LONDON_NY_OVERLAP",
                    "market_data_status": "Fresh & Synchronized",
                    "news_control_state": "NORMAL",
                    "ea_heartbeat": {"status": "ALIVE", "ea": "GOLD_SCALPER_V2"},
                    "maintenance_exit_check": {"ready_for_user_disable": True},
                }, h)
            rep = self.mod.collect_report(root=tmp, mt5_dir=tmp, state_path=st, snap_path=sn)
        self.assertFalse(rep["maintenance_mode"])
        self.assertEqual(rep["trade_mode"], "DEMO")
        self.assertEqual(rep["session"], "LONDON_NY_OVERLAP")
        self.assertTrue(rep["maintenance_exit_ready"])
        self.assertEqual(rep["ea_heartbeat"], "ALIVE")

    def test_is_healthy_for_deploy_requires_connected_fresh_and_all_synced(self):
        good = {
            "mt5_connection": "Connected",
            "market_data_status": "Fresh & Synchronized",
            "snapshot_age_sec": 15,
            "parity": {"a": "SYNCED", "b": "SYNCED"},
        }
        self.assertTrue(self.mod.is_healthy_for_deploy(good))
        bad_parity = dict(good, parity={"a": "SYNCED", "b": "OUT_OF_SYNC"})
        self.assertFalse(self.mod.is_healthy_for_deploy(bad_parity))
        bad_data = dict(good, market_data_status="Stale")
        self.assertFalse(self.mod.is_healthy_for_deploy(bad_data))
        old_snap = dict(good, snapshot_age_sec=600)
        self.assertFalse(self.mod.is_healthy_for_deploy(old_snap))

    def test_main_json_outputs_parseable_payload(self):
        import io
        from contextlib import redirect_stdout
        with tempfile.TemporaryDirectory() as tmp:
            buf = io.StringIO()
            with redirect_stdout(buf):
                rc = self.mod.main(["--mt5-dir", tmp, "--state", os.path.join(tmp, "s"), "--snap", os.path.join(tmp, "n"), "--json"])
            self.assertEqual(rc, 0)
            payload = json.loads(buf.getvalue())
            self.assertTrue(payload["maintenance_mode"])
            self.assertIn("parity", payload)


if __name__ == "__main__":
    unittest.main()
