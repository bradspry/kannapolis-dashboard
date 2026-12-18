"""Rowan calendar runs use the same North Carolina day for coverage and freshness."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_rowan as county  # noqa: E402
import common  # noqa: E402


def collect(instant):
    class RunnerDate(dt.date):
        @classmethod
        def today(cls):
            return instant.date()

    class RunnerTime(dt.datetime):
        @classmethod
        def now(cls, tz=None):
            return instant.astimezone(tz) if tz else instant.replace(tzinfo=None)

    clock = SimpleNamespace(date=RunnerDate, datetime=RunnerTime, timedelta=dt.timedelta)
    filters = []

    def page(path, params):
        assert path == "Events"
        filters.append(params["$filter"])
        item = {"id": 1, "eventName": county.CATEGORY, "startDateTime": "2026-12-31T19:30:00Z"}
        return {"value": [] if params["$skip"] else [item]}

    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "rowan.json").write_text(json.dumps({"portal": "https://example.org"}))
        with (patch.object(common, "dt", clock),
              patch.multiple(county, dt=clock, MANUAL=folder, OUT=folder, get=page, commissioners=lambda: []),
              patch.object(county, "write_json") as save):
            county.main()
        assert len(filters) == 2 and filters[0] == filters[1]
        return filters[0], save.call_args.args[1]


class CountyCalendarTests(unittest.TestCase):
    def test_evening_runner_midnight_is_not_midnight_in_north_carolina(self):
        for timestamp, expected in [("2027-01-01T04:59:59+00:00", "2026-12-31"),
                                    ("2027-01-01T05:00:00+00:00", "2027-01-01"),
                                    ("2026-07-01T03:59:59+00:00", "2026-06-30"),
                                    ("2026-07-01T04:00:00+00:00", "2026-07-01")]:
            with self.subTest(instant=timestamp):
                day = dt.date.fromisoformat(expected)
                query, data = collect(dt.datetime.fromisoformat(timestamp))
                self.assertEqual(data["generated"], expected)
                self.assertIn(f"ge {day - dt.timedelta(days=400)}T00:00:00Z", query)
                self.assertIn(f"le {day + dt.timedelta(days=180)}T23:59:59Z", query)
                self.assertEqual(data["meetings"][0]["time"], "19:30")
