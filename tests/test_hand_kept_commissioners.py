"""Cabarrus Commissioners: when the hand-kept schedule runs out, the warning reaches the Harvester problems issue. Offline."""
import datetime as dt
import json
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_commissioners  # noqa: E402
from common import PROBLEM_RE  # noqa: E402


class FakeDate(dt.date):
    @classmethod
    def today(cls):
        return cls(2026, 12, 28)


def run(schedule: list[dict]) -> list[str]:
    logged = []
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        (tmp / "commissioners.json").write_text(json.dumps({"channel": "https://www.youtube.com/@CabarrusCounty", "channel_id": "x", "schedule": schedule}))
        with mock.patch.multiple(build_commissioners, MANUAL=tmp, OUT=tmp, agendas=lambda: {}, videos=lambda _: {}, minutes=lambda _: {},
                                 write_json=lambda *a: None, log=logged.append,
                                 dt=types.SimpleNamespace(date=FakeDate, timedelta=dt.timedelta, datetime=dt.datetime)):
            build_commissioners.main()
    return logged


class CommissionersScheduleTest(unittest.TestCase):
    def test_schedule_run_out_is_a_problem(self):
        logged = run([{"date": "2026-12-21", "time": "18:00", "kind": "Regular Meeting", "room": "Commissioners' Meeting Room"}])
        self.assertTrue([m for m in logged if PROBLEM_RE.search(m)], logged)

    def test_schedule_with_a_meeting_ahead_is_quiet(self):
        logged = run([{"date": "2027-01-21", "time": "18:00", "kind": "Regular Meeting", "room": "Commissioners' Meeting Room"}])
        self.assertFalse([m for m in logged if PROBLEM_RE.search(m)], logged)


if __name__ == "__main__":
    unittest.main()
