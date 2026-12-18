"""Daily gas history through partial backup retries; no vendor client, downloads or workflow."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_gas as gas
import common


class GasHistoryTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = self.root / "output"
        (self.root / "gas.json").write_text("{}")

    def refresh(self, regular, diesel, time="2026-12-16T16:00:00Z"):
        instant = dt.datetime.fromisoformat(time)
        prices = {"regular": regular, "diesel": diesel}
        cfg = {"ZIP_CODES": ["28083"], "LIMIT": 3, "MAX_PRICE_AGE_HOURS": 24,
               "FUEL_GRADES": {k: {"field": k, "label": k, "pinned_label": k} for k in prices}}

        class Clock(dt.datetime):
            @classmethod
            def now(cls, tz=None):
                return instant.astimezone(tz) if tz else instant.replace(tzinfo=None)

        class RunnerDate(dt.date):
            @classmethod
            def today(cls):
                return instant.date()  # UTC runner

        def lookup(config, fuel):
            price = prices[fuel]
            if price is None:
                raise OSError("no data")
            return [{"name": "Station", "address": "Main Street", "price": price, "updated": time}], []

        with patch.dict(sys.modules, {"py_gasbuddy": SimpleNamespace()}), \
                patch.multiple(common, ROOT=self.root, OUT=self.out, PROBLEMS=[],
                               dt=SimpleNamespace(datetime=Clock)), \
                patch.multiple(gas, OUT=self.out, MANUAL=self.root, repo_constants=lambda *_: cfg,
                               gasbuddy=lookup, asyncio=SimpleNamespace(run=lambda result: result),
                               pinned=lambda *_: [], aviation=lambda *_: [],
                               dt=SimpleNamespace(date=RunnerDate, datetime=Clock, timezone=dt.timezone,
                                                  timedelta=dt.timedelta)):
            gas.main()
        return json.loads((self.out / "gas.json").read_text())

    def test_partial_retries_keep_each_observation_but_not_a_stale_grade_as_fresh(self):
        self.refresh(3.0, 4.0, "2026-12-15T18:00:00Z")
        first = self.refresh(3.1, None)
        self.assertEqual(first["history"][-1], {"date": "2026-12-16", "regular": 3.1})
        retry = self.refresh(None, 4.2)
        self.assertEqual(retry["history"], [
            {"date": "2026-12-15", "regular": 3.0, "diesel": 4.0},
            {"date": "2026-12-16", "regular": 3.1, "diesel": 4.2},
        ])
        self.assertTrue(retry["grades"]["regular"]["stale"])
        self.assertFalse(retry["grades"]["diesel"]["stale"])

    def test_failed_second_read_does_not_delete_todays_history_or_make_a_new_day(self):
        first = self.refresh(3.0, 4.0)
        self.assertEqual(self.refresh(None, None)["history"], first["history"])
        tomorrow = self.refresh(None, None, "2026-12-17T17:00:00Z")
        self.assertEqual(tomorrow["history"], first["history"])
        for grade in tomorrow["grades"].values():
            self.assertTrue(grade["stale"])
            self.assertEqual(grade["checked"], "2026-12-16")

    def test_eastern_midnight_not_the_runner_starts_a_new_row(self):
        self.refresh(3.0, 4.0)
        late = self.refresh(3.1, 4.1, "2026-12-17T04:59:00Z")
        self.assertEqual(late["generated"], "2026-12-16")
        self.assertEqual(late["history"], [{"date": late["generated"], "regular": 3.1, "diesel": 4.1}])
        self.assertTrue(all(g["checked"] == late["generated"] for g in late["grades"].values()))
        new = self.refresh(3.2, None, "2026-12-17T05:00:00Z")
        self.assertEqual(new["history"], late["history"] + [{"date": "2026-12-17", "regular": 3.2}])

    def test_weekly_trend_still_has_the_prior_successful_sample_of_each_grade(self):
        self.refresh(3.0, 4.0)
        self.refresh(3.1, None)
        next_week = self.refresh(3.2, 4.3, "2026-12-23T16:00:00Z")
        self.assertEqual(next_week["grades"]["regular"]["trend"]["delta"], 0.1)
        self.assertEqual(next_week["grades"]["diesel"]["trend"]["delta"], 0.3)

    def test_complete_update_replaces_both_grades_and_expires_old_samples(self):
        self.refresh(3.0, 4.0)
        self.refresh(3.1, 4.1)
        expected = [{"date": "2026-12-16", "regular": 3.1, "diesel": 4.1}]
        self.assertEqual(self.refresh(3.1, 4.1)["history"], expected)
        late = self.refresh(3.2, 4.2, "2028-03-01T16:00:00Z")
        self.assertEqual(late["history"], [{"date": "2028-03-01", "regular": 3.2, "diesel": 4.2}])


if __name__ == "__main__":
    unittest.main()
