"""Validate the same day ranges the local school calendars actually publish."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_schools as schools  # noqa: E402


def row(kind, date, **extra):
    return {"kind": kind, "date": date, "title": "Example", **extra}


def publish(events, first="2026-08-03", last="2026-08-14", terms=None):
    info = {"year": "2026-2027", "events": events, "first_day": first, "last_day": last, "terms": terms}
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp)
        (path / "rss.json").write_text(json.dumps(info))
        with (patch.multiple(schools, MANUAL=path, log=lambda _: None),
              patch.object(schools, "write_json") as save):
            try:
                schools.build("rss")
            except ValueError:
                save.assert_not_called()
                raise
            save.assert_called_once()
            return save.call_args.args[1]


class DistrictChecks(unittest.TestCase):
    def test_exams_and_other_non_closures_cannot_run_backwards(self):
        for kind in ("exam", "early", "elearning", "holiday"):
            with self.subTest(kind=kind), self.assertRaises(ValueError):
                publish([row(kind, "2026-08-10", end="2026-08-07")])

    def test_unchecked_terms_do_not_permit_an_inverted_year(self):
        with self.assertRaises(ValueError):
            publish([], first="2026-08-14", last="2026-08-03")

    def test_year_boundaries_are_real_student_days(self):
        for first in ("2026-08-01", "2026-08-02"):
            with self.subTest(first=first), self.assertRaises(ValueError):
                publish([], first=first)
        with self.assertRaises(ValueError):
            publish([row("workday", "2026-08-03")])

    def test_separate_first_and_last_markers_agree_with_calendar_dates(self):
        for kind, date in (("first", "2026-08-04"), ("last", "2026-08-13")):
            with self.subTest(kind=kind), self.assertRaises(ValueError):
                publish([row(kind, date)])

    def test_compact_dates_not_understood_by_dash_separated_calendar_are_not_published(self):
        with self.assertRaises(ValueError):
            publish([row("exam", "20260805")])

    def test_weekend_between_weekday_break_endpoints_is_not_a_student_day(self):
        data = publish([row("break", "2026-08-07", end="2026-08-10")], terms=[{"days": 8}])
        self.assertEqual(data["student_days"], 8)

    def test_pre_term_holiday_and_permitted_weekend_graduation_are_valid(self):
        data = publish([row("holiday", "2026-07-03"), row("first", "2026-08-03"),
                        row("last", "2026-08-14"), row("graduation", "2026-08-15", weekend_ok=True)])
        self.assertEqual(len(data["events"]), 4)
        self.assertNotIn("student_days", data)

    def test_wrong_term_split_cannot_hide_behind_the_correct_annual_total(self):
        events = [row("quarter", "2026-08-07")]
        with self.assertRaises(ValueError):
            publish(events, terms=[{"days": 4}, {"days": 6}])
        self.assertEqual(publish(events, terms=[{"days": 5}, {"days": 5}])["student_days"], 10)

    def test_semesters_can_span_two_quarters_each(self):
        events = [row("quarter", d) for d in ("2026-08-05", "2026-08-10", "2026-08-12")]
        terms = [{"name": "Semester 1", "days": 6}, {"name": "Semester 2", "days": 4}]
        self.assertEqual(publish(events, terms=terms)["student_days"], 10)
        with self.assertRaises(ValueError):
            publish(events, terms=[{**terms[0], "days": 5}, {**terms[1], "days": 5}])
