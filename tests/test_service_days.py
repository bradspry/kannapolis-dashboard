"""Announcements and services: synthetic calendar rows, no live pages or images."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_obits as notices  # noqa: E402
import common  # noqa: E402


def publish(instant, entries):
    class RunnerDate(dt.date):
        @classmethod
        def today(cls):
            return instant.date()  # runner is on UTC

    class Clock(dt.datetime):
        @classmethod
        def now(cls, tz=None):
            return instant.astimezone(tz) if tz else instant.replace(tzinfo=None)

    clocks = SimpleNamespace(date=RunnerDate, datetime=Clock, timedelta=dt.timedelta)
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        manual = root / "manual.json"
        manual.write_text(json.dumps({"obits": entries}))
        with (patch.multiple(notices, OUT=root, ROOTS=manual, HOMES=[], dt=clocks),
              patch.multiple(common, ROOT=root, OUT=root, dt=clocks),
              patch.object(notices, "fetch") as fetch, patch.object(notices, "Thumbs") as thumbs):
            notices.main()
            fetch.assert_not_called()
            thumbs.return_value.get.assert_not_called()
        return json.loads((root / "obits.json").read_text())


def listing(key, day, **extra):
    return {"name": "Example", "home_name": "Example", "url": "https://example.org/" + key,
            "died": day, **extra}


class ServiceDayTests(unittest.TestCase):
    def test_evening_run_retains_todays_service_and_observes_local_cutoff(self):
        instant = dt.datetime.fromisoformat("2026-12-15T01:30:00+00:00")
        records = [
            listing("limit", "2026-10-30", services=[]),
            listing("past", "2026-10-29", services=[]),
            listing("service", "2026-10-15", services=[{"kind": "Memorial", "date": "2026-12-14"}]),
        ]
        result = publish(instant, records)
        self.assertEqual(result["generated"], "2026-12-14")
        self.assertEqual([r["url"] for r in result["obits"]], [records[0]["url"], records[2]["url"]])
        self.assertEqual({r["first_seen"] for r in result["obits"]}, {"2026-12-14"})
        midnight = instant.replace(hour=5, minute=0)
        self.assertEqual(publish(midnight, records)["obits"], [])

    def test_optional_services_do_not_break_retention_of_other_rows(self):
        records = [listing("old", "2026-01-01"), listing("active", "2026-12-12")]
        result = publish(dt.datetime.fromisoformat("2026-12-14T12:00:00+00:00"), records)
        self.assertEqual([r["url"] for r in result["obits"]], [records[1]["url"]])

    def test_single_word_venue_is_not_a_weekday_or_time(self):
        lines = ["Visitation", "January", "1", "Monroe"]
        self.assertEqual(notices.services(lines, "2026-12-31"), [
            {"kind": "Visitation", "date": "2027-01-01", "place": "Monroe"}])

    def test_adjacent_blocks_do_not_lend_dates_times_or_places(self):
        later = ["Memorial", "December 14, 2026", "1 PM", "Hall"]
        second = {"kind": "Memorial", "date": "2026-12-14", "time": "1 PM", "place": "Hall"}
        self.assertEqual(notices.services(["Visitation", *later]), [second])
        self.assertEqual(notices.services(["Visitation", "December 13, 2026", *later]),
                         [{"kind": "Visitation", "date": "2026-12-13"}, second])

    def test_split_date_does_not_consume_time_when_weekday_absent(self):
        for weekday in ([], ["Friday"]):
            lines = ["Visitation", "January", "1", *weekday, "5 PM", "Hall"]
            self.assertEqual(notices.services(lines, "2026-12-31"), [
                {"kind": "Visitation", "date": "2027-01-01", "time": "5 PM", "place": "Hall"}])

    def test_split_february_is_validated_in_its_actual_year(self):
        lines = ["Memorial", "February", "29", "Thursday", "5 PM"]
        self.assertEqual(notices.services(lines, "2023-12-29"), [
            {"kind": "Memorial", "date": "2024-02-29", "time": "5 PM"}])
        self.assertEqual(notices.services(lines, "2024-12-29"), [])
