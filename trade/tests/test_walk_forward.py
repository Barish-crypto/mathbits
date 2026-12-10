"""The walk-forward harness must produce configs MetaTrader actually reads.

A UTF-8 .ini is ignored by the terminal, which then falls back to the
startup.ini in the project root and attaches the EA to a live chart instead of
running the tester. That failure is silent, so it is pinned here.
"""
import importlib.util
import os
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODULE = os.path.join(ROOT, "build", "make_walk_forward_configs.py")
WF_DIR = os.path.join(ROOT, "backtests", "wf")
BASE_INI = os.path.join(ROOT, "backtests", "GOLD_SCALPER_V2.XAUUSD.M1.safe.ini")


def load_module():
    spec = importlib.util.spec_from_file_location("make_walk_forward_configs", MODULE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class WalkForwardTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mod = load_module()

    def test_month_windows_tile_the_range(self):
        windows = self.mod.month_windows("2026.08.01", "2026.12.01", 4)
        self.assertEqual(len(windows), 4)
        self.assertEqual(windows[0][0], "2026.08.01")
        self.assertEqual(windows[-1][1], "2026.12.01")
        for index in range(len(windows) - 1):
            self.assertEqual(windows[index][1], windows[index + 1][0])

    def test_build_overrides_only_the_intended_inputs(self):
        sections = self.mod.parse_sections(self.mod.read_base(BASE_INI))
        text = self.mod.build(sections, "2026.09.01", "2026.10.01", "skip_off", "")
        self.assertIn("FromDate=2026.09.01", text)
        self.assertIn("ToDate=2026.10.01", text)
        self.assertIn("ShutdownTerminal=1", text)
        self.assertIn("InpSkipHours=\r\n", text.replace("\n", "\r\n"))
        # Risk and strategy inputs must survive untouched.
        for token in ("InpRiskPercent=3.0", "InpMaxLossPerTradeUSD=5.0",
                      "InpBOSLookback=7", "InpTrailStepR=0.05", "InpBasketEnabled=false",
                      "InpAllowRealAccount=false", "InpEndHour=24", "InpStartHour=0"):
            self.assertIn(token, text)

    def test_runner_bat_avoids_timeout_redirection_error(self):
        for name in ("run_all.bat", "run_missing.bat"):
            runner = os.path.join(WF_DIR, name)
            if not os.path.exists(runner):
                continue
            with open(runner, "r", encoding="ascii") as handle:
                text = handle.read()
            self.assertNotIn("timeout /t", text, name)
            self.assertIn("ping -n ", text, name)
            self.assertNotIn("C:/Program Files", text, name)

    def test_configs_are_utf16_with_bom(self):
        for name in ("wf_skip_on_2026-08.ini", "wf_skip_off_2026-08.ini"):
            path = os.path.join(WF_DIR, name)
            if not os.path.exists(path):
                self.skipTest("%s not generated" % name)
            with open(path, "rb") as handle:
                raw = handle.read()
            self.assertEqual(raw[:2], b"\xff\xfe", name)
            self.assertIn("InpSkipHours=11,12,14".encode("utf-16-le") if "on" in name
                          else "InpSkipHours=".encode("utf-16-le"), raw)

    def test_runner_guards_against_startup_ini(self):
        path = os.path.join(WF_DIR, "run_all.bat")
        if not os.path.exists(path):
            self.skipTest("runner not generated")
        with open(path, "rb") as handle:
            raw = handle.read()
        text = raw.decode("ascii")
        self.assertTrue(raw.startswith(b"@echo off\r\n"))
        self.assertNotIn(b"\n", raw.replace(b"\r\n", b""))
        self.assertIn('ren "%PROJ%\\startup.ini" startup.ini.off', text)
        self.assertIn('ren "%PROJ%\\startup.ini.off" startup.ini', text)
        self.assertIn("start /wait", text)
        self.assertIn("report_audit.py", text)


if __name__ == "__main__":
    unittest.main()
