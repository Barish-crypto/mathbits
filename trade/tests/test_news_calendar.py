"""The news calendar must stay in broker time and stay machine-readable.

CNewsGuard parses every active line with StringToTime(), so a line that carries
an event name silently becomes an invalid timestamp and the guard stops
protecting anything. These tests pin the format and the timezone conversion.
"""
import datetime
import importlib.util
import os
import re
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODULE = os.path.join(ROOT, "build", "make_news_calendar.py")
CSV = os.path.join(ROOT, "news_blackout.csv")
EVENTS = os.path.join(ROOT, "news_events.json")

STAMP = re.compile(r"^\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}$")


def load_module():
    spec = importlib.util.spec_from_file_location("make_news_calendar", MODULE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class NewsCalendarTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mod = load_module()
        cls.data, cls.events = cls.mod.load_events(EVENTS)

    def test_gmt7_minus_five_lands_on_gmt2(self):
        data = {"events": [{"time": "2026.12.10 02:00", "name": "x", "impact": "medium"}]}
        active, _ = self.mod.build_rows(data, data["events"], -5, 30)
        self.assertEqual(len(active), 1)
        self.assertEqual(active[0].strftime("%Y.%m.%d %H:%M"), "2026.12.09 21:00")

    def test_high_impact_is_written_twice_and_medium_once(self):
        data = {"events": [
            {"time": "2026.12.10 02:00", "name": "hi", "impact": "high"},
            {"time": "2026.12.11 02:00", "name": "mid", "impact": "medium"},
        ]}
        active, notes = self.mod.build_rows(data, data["events"], -5, 30)
        self.assertEqual(len(active), 3)
        self.assertEqual(len(notes), 3)

    def test_spread_is_symmetric_around_the_event(self):
        data = {"events": [{"time": "2026.12.10 02:00", "name": "x", "impact": "high"}]}
        active, _ = self.mod.build_rows(data, data["events"], -5, 30)
        stamps = [a.strftime("%H:%M") for a in active]
        self.assertEqual(stamps, ["20:30", "21:30"])

    def test_render_emits_only_bare_timestamps_on_active_lines(self):
        data, events = self.data, self.events
        active, notes = self.mod.build_rows(data, events, -5, 30)
        text = self.mod.render(data, active, notes, -5, 30)
        active_lines = [l for l in text.splitlines() if l and not l.startswith("#")]
        self.assertTrue(active_lines)
        for line in active_lines:
            self.assertRegex(line, STAMP)

    def test_shipped_csv_is_parseable_and_sorted(self):
        with open(CSV, "r", encoding="ascii") as handle:
            lines = [l.strip() for l in handle if l.strip() and not l.startswith("#")]
        self.assertTrue(lines, "calendar must carry at least one active event")
        stamps = []
        for line in lines:
            self.assertRegex(line, STAMP)
            stamps.append(datetime.datetime.strptime(line, "%Y.%m.%d %H:%M"))
        self.assertEqual(stamps, sorted(stamps))
        self.assertEqual(len(stamps), len(set(stamps)))

    def test_shipped_csv_declares_the_offset_it_used(self):
        with open(CSV, "r", encoding="ascii") as handle:
            head = "".join(handle.readline() for _ in range(6))
        self.assertIn("BROKER SERVER TIME", head)
        self.assertIn("-5", head)

    def test_sync_to_mt5_copies_exact_bytes(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            dst = os.path.join(tmp, "MQL5", "Files", "news_blackout.csv")
            out = self.mod.sync_to_mt5(CSV, dst)
            self.assertEqual(out, dst)
            with open(CSV, "rb") as a, open(dst, "rb") as b:
                self.assertEqual(a.read(), b.read())

    def test_source_calendar_is_vietnam_time(self):
        self.assertEqual(self.data.get("timezone"), "GMT+7")
        for event in self.events:
            self.assertRegex(event["time"], STAMP)
            self.assertIn(event.get("impact"), ("high", "medium", "low"))


if __name__ == "__main__":
    unittest.main()
