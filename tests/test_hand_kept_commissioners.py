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
import common  # noqa: E402
from common import PROBLEM_RE  # noqa: E402


def run(schedule: list[dict]) -> list[str]:
    logged = []
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        (tmp / "commissioners.json").write_text(json.dumps({"channel": "https://www.youtube.com/@CabarrusCounty", "channel_id": "x", "schedule": schedule}))
        with mock.patch.multiple(build_commissioners, MANUAL=tmp, OUT=tmp, agendas=lambda: {}, videos=lambda _: {}, minutes=lambda _: {},
                                 write_json=lambda *a: None, log=logged.append,
                                 kannapolis_today=lambda: dt.date(2026, 12, 28)):
            build_commissioners.main()
    return logged


class CommissionersScheduleTest(unittest.TestCase):
    def test_schedule_run_out_is_a_problem(self):
        logged = run([{"date": "2026-12-21", "time": "18:00", "kind": "Regular Meeting", "room": "Commissioners' Meeting Room"}])
        self.assertTrue([m for m in logged if PROBLEM_RE.search(m)], logged)

    def test_schedule_with_a_meeting_ahead_is_quiet(self):
        logged = run([{"date": "2027-01-21", "time": "18:00", "kind": "Regular Meeting", "room": "Commissioners' Meeting Room"}])
        self.assertFalse([m for m in logged if PROBLEM_RE.search(m)], logged)


class CommissionersWindowTest(unittest.TestCase):
    def collect(self, now):
        class RunnerDate(dt.date):
            @classmethod
            def today(cls):
                return now.date()

        class RunnerDateTime(dt.datetime):
            @classmethod
            def now(cls, tz=None):
                return now.astimezone(tz) if tz else now.replace(tzinfo=None)

        clock = types.SimpleNamespace(date=RunnerDate, datetime=RunnerDateTime, timedelta=dt.timedelta)
        dates = ["2025-11-26", "2025-11-27", "2025-12-15", "2026-12-31"]
        info = {"channel": "https://example.org", "channel_id": "sample", "schedule": [{"date": d} for d in dates]}

        def read_minutes(years):
            return {d: f"minutes-{d}" for d in dates if int(d[:4]) in years}

        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "commissioners.json").write_text(json.dumps(info))
            with (mock.patch.object(common, "dt", clock), mock.patch.object(build_commissioners, "minutes", side_effect=read_minutes) as read,
                  mock.patch.multiple(build_commissioners, MANUAL=folder, OUT=folder, agendas=lambda: {}, videos=lambda _: {}, dt=clock),
                  mock.patch.object(build_commissioners, "write_json") as save):
                build_commissioners.main()
            return read.call_args.args[0], save.call_args.args[1]

    def test_january_keeps_minutes_from_every_retained_year(self):
        years, data = self.collect(dt.datetime(2027, 1, 1, 15, tzinfo=dt.timezone.utc))
        by_date = {m["date"]: m["minutes"] for m in data["meetings"]}
        self.assertEqual(by_date["2025-12-15"], "minutes-2025-12-15")
        self.assertEqual(by_date["2025-11-27"], "minutes-2025-11-27")
        self.assertNotIn("2025-11-26", by_date)
        self.assertEqual(years, {2025, 2026, 2027})

    def test_year_rolls_on_the_local_date(self):
        years, data = self.collect(dt.datetime(2027, 1, 1, 0, 30, tzinfo=dt.timezone.utc))
        self.assertEqual(data["generated"], "2026-12-31")
        self.assertEqual(years, {2025, 2026})

    def test_out_of_window_year_is_no_longer_requested(self):
        years, data = self.collect(dt.datetime(2027, 2, 5, 15, tzinfo=dt.timezone.utc))
        self.assertEqual(years, {2026, 2027})
        self.assertEqual([m["date"] for m in data["meetings"]], ["2026-12-31"])


if __name__ == "__main__":
    unittest.main()
