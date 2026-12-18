"""Provisions on Main events posted with a year ("1/1/27 CLOSED"): each is its own event on the year posted. Offline."""
import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
from build_provisions import parse_events  # noqa: E402

PAGE = ("EVENTS 12/19 Fleece Navidad Ugly Sweater Contest 12/24 CLOSED 12/25 CLOSED 1/1/27 CLOSED OPEN MIC EVERY WEDNESDAY "
        "TRIVIA CONTINUES IN 2027 We hope you'll visit")


class ProvisionsYearsTest(unittest.TestCase):
    def test_two_digit_year_starts_its_own_event(self):
        got = [(e["date"], e["title"]) for e in parse_events(PAGE, dt.date(2026, 12, 16))]
        self.assertEqual(got, [("2026-12-19", "Fleece Navidad Ugly Sweater Contest"), ("2026-12-24", "CLOSED"), ("2026-12-25", "CLOSED"),
                               ("2027-01-01", "CLOSED OPEN MIC EVERY WEDNESDAY TRIVIA CONTINUES IN 2027")])

    def test_posted_year_is_kept_as_is(self):
        got = [e["date"] for e in parse_events("EVENTS 3/14/2026 Pi Night 1/2/27 Trivia", dt.date(2027, 1, 5))]
        self.assertEqual(got, ["2026-03-14", "2027-01-02"])


if __name__ == "__main__":
    unittest.main()
