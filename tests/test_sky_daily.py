"""A half-hourly forecast refresh does not imply a new local calendar day."""
from collections import Counter
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_sky as sky  # noqa: E402


class SkyDaily(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.out = Path(root.name)
        self.file = self.out / "sky.json"
        self.calls, self.down, self.stale = Counter(), set(), set()
        self.rows = [{"name": "New", "peak": "2026-12-21", "radiant": [30, 40]}]
        self.saved = {"date": "2026-12-16", "showers": [{**self.rows[0], "name": "Earlier"}]}
        self.now = dt.datetime(2026, 12, 17, 9, 17, tzinfo=sky.ET)
        self.clouds = Mock(return_value={"percent": 15, "label": "Clear"})
        self.aurora = Mock(return_value=None)

    def get(self, url, *_):
        if url == sky.AMS:
            key = "calendar"
        elif url.startswith(sky.USNO + "/rstt/oneday?"):
            key = "sun"
        elif url.startswith(sky.USNO + "/moon/phases/date?"):
            key = "phases"
        else:
            raise AssertionError("unexpected source")
        self.calls[key] += 1
        if key in self.down:
            raise OSError("not available")
        if key == "calendar":
            return "mock calendar"
        day = self.now.date() - dt.timedelta(days=int(key in self.stale))
        stamp = {"day": day.day, "month": day.month, "year": day.year}
        if key == "sun":
            times = [("Set", "17:12"), ("End Civil Twilight", "17:40"), ("Begin Civil Twilight", "06:55")]
            return json.dumps({"properties": {"data": {**stamp,
                "sundata": [{"phen": p, "time": t} for p, t in times], "curphase": "Waxing Gibbous",
                "moondata": [{"phen": "Rise", "time": "12:27"}], "fracillum": "55%"}}})
        phases = []
        for i in range(4):
            day = self.now.date() + dt.timedelta(days=7 * i + 1)
            phases.append(dict(year=day.year, month=day.month, day=day.day, phase="Test", time="16:00"))
        return json.dumps({**stamp, "phasedata": phases})

    def refresh(self):
        now = self.now

        class Clock(dt.datetime):
            @classmethod
            def now(cls, tz):
                return now.astimezone(tz)

        dates = SimpleNamespace(datetime=Clock, date=dt.date, time=dt.time, timedelta=dt.timedelta, timezone=dt.timezone)
        self.file.write_text(json.dumps({**self.saved, "orbit_read": now.isoformat(), "passes": []}))
        written = {}
        with patch.multiple(sky, OUT=self.out, get=self.get, dt=dates, write_json=written.__setitem__,
                            log=Mock(), planets=lambda _: [], showers=lambda *_: self.rows,
                            clouds_tonight=self.clouds, aurora=self.aurora):
            sky.main()
        self.saved = written["sky.json"]
        return self.saved

    def test_only_complete_daily_inputs_are_reused_and_live_forecasts_still_refresh(self):
        first = self.refresh()
        self.now += dt.timedelta(minutes=30)
        second = self.refresh()
        self.assertEqual(second["phases"], first["phases"])
        self.assertIsNone(second["moon"]["set"])  # some nights have no moonset
        self.assertEqual(self.calls, dict(sun=1, phases=1, calendar=1))
        self.assertEqual((self.clouds.call_count, self.aurora.call_count), (2, 2))
        self.saved["phases"] = []
        self.assertEqual(len(self.refresh()["phases"]), 4)
        self.assertEqual(self.calls["phases"], 2)

    def test_a_different_report_day_cannot_be_cached_as_today(self):
        for kind in ("sun", "phases"):
            with self.subTest(kind=kind):
                self.now += dt.timedelta(days=1)
                self.stale = {kind}
                self.assertNotEqual(self.refresh().get("date"), self.now.date().isoformat())
                self.stale.clear()
                self.assertEqual(self.refresh()["date"], self.now.date().isoformat())

    def test_successful_almanac_cannot_hide_a_calendar_failure(self):
        self.down = {"calendar"}
        self.assertEqual(self.refresh()["showers"][0]["name"], "Earlier")
        self.down.clear()
        self.assertEqual(self.refresh()["showers"][0]["name"], "New")
        self.assertEqual(self.calls, dict(sun=1, phases=1, calendar=2))

    def test_empty_parse_does_not_erase_the_previous_calendar(self):
        self.rows = []
        self.assertEqual(self.refresh()["showers"][0]["name"], "Earlier")

    def test_successful_calendar_survives_an_independent_almanac_outage(self):
        self.down = {"sun"}
        self.refresh()
        self.down.clear()
        self.assertEqual(self.refresh()["date"], "2026-12-17")
        self.assertEqual(self.calls, dict(sun=2, phases=1, calendar=1))

    def test_new_day_and_a_changed_utc_offset_require_fresh_times(self):
        self.now = dt.datetime(2027, 3, 13, 23, 47, tzinfo=sky.ET)
        self.refresh()
        self.now = dt.datetime(2027, 3, 14, 0, 17, tzinfo=sky.ET)
        self.assertEqual(self.refresh()["tz"], "-05:00")
        self.now = dt.datetime(2027, 3, 14, 4, 17, tzinfo=sky.ET)
        self.assertEqual(self.refresh()["tz"], "-04:00")
        self.assertEqual(self.calls, dict(sun=3, phases=3, calendar=2))
