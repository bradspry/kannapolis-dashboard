"""Waste collection: when the hand-kept holiday dates are about to run out, the warning reaches the Harvester problems issue. Offline."""
import datetime as dt
import json
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_waste  # noqa: E402
from common import PROBLEM_RE  # noqa: E402


def run(today: dt.date, last: str) -> list[str]:
    class FakeDate(dt.date):
        @classmethod
        def today(cls):
            return cls(today.year, today.month, today.day)

    info = {"delay_holidays": [{"date": "2026-11-26", "name": "Thanksgiving"}, {"date": last, "name": "Christmas"}],
            "yard_holidays": [{"date": "2026-01-01", "name": "New Year's Day"}, {"date": last, "name": "Christmas"}],
            "leaf_season": {"start": "2026-11-02", "end": "2027-01-15"}, "missed": {"email": "a@b.gov", "phone": "704"}}
    logged = []
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "waste.json").write_text(json.dumps(info))
        with mock.patch.multiple(build_waste, MANUAL=Path(tmp), write_json=lambda *a: None, dt=types.SimpleNamespace(date=FakeDate, timedelta=dt.timedelta)), \
                mock.patch.object(build_waste, "log", logged.append, create=True):
            build_waste.main()
    return logged


class WasteHolidaysTest(unittest.TestCase):
    def test_dates_running_out_is_a_problem(self):
        logged = run(dt.date(2026, 12, 16), "2026-12-25")
        self.assertTrue([m for m in logged if PROBLEM_RE.search(m)], logged)
        self.assertTrue(run(dt.date(2027, 1, 2), "2026-12-25"))  # and past the last date

    def test_a_year_ahead_is_quiet(self):
        self.assertEqual(run(dt.date(2026, 12, 16), "2027-12-24"), [])


if __name__ == "__main__":
    unittest.main()
