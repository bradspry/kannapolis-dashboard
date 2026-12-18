"""School calendars: when a district's hand-kept calendar is near its end, the warning reaches the Harvester problems issue. Offline."""
import datetime as dt
import json
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_schools  # noqa: E402
from common import PROBLEM_RE  # noqa: E402


def run(today: dt.date, terms: bool) -> list[str]:
    class FakeDate(dt.date):
        @classmethod
        def today(cls):
            return cls(today.year, today.month, today.day)

    info = {"year": "2026-2027", "first_day": "2026-08-12", "last_day": "2027-05-26", "events": []}
    if terms:  # weekdays Aug 12, 2026 to May 26, 2027, nothing off
        info["terms"] = [{"days": sum(1 for n in range(288) if (dt.date(2026, 8, 12) + dt.timedelta(n)).weekday() < 5)}]
    logged = []
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "kcs.json").write_text(json.dumps(info))
        with mock.patch.multiple(build_schools, MANUAL=Path(tmp), write_json=lambda *a: None, log=logged.append,
                                 dt=types.SimpleNamespace(date=FakeDate, timedelta=dt.timedelta)):
            build_schools.build("kcs")
    return [m for m in logged if PROBLEM_RE.search(m)]


class SchoolCalendarTest(unittest.TestCase):
    def test_calendar_near_its_end_is_a_problem(self):
        for terms in (True, False):
            self.assertTrue(run(dt.date(2027, 4, 5), terms))
            self.assertTrue(run(dt.date(2027, 8, 1), terms))

    def test_calendar_mid_year_is_quiet(self):
        for terms in (True, False):
            self.assertEqual(run(dt.date(2026, 12, 16), terms), [])


if __name__ == "__main__":
    unittest.main()
