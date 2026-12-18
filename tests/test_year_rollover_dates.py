"""Dates posted without a year, read across the new year: the nearest year both ways, so last December's entries
still on a page in January are past, and January's read in December are ahead. Offline."""
import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_ccm as ccm  # noqa: E402
import build_editions as editions  # noqa: E402
import build_frontpage as frontpage  # noqa: E402
import build_provisions as provisions  # noqa: E402

DEC = dt.date(2026, 12, 16)
JAN = dt.date(2027, 1, 4)
CLOSINGS = ["UPCOMING CLOSINGS", "Wednesday - Friday, December 23-25 – Christmas", "Monday - Thursday, December 28-31 – Annual Pantry Shutdown",
            "Friday, January 1 – New Year", "Monday, January 18 – Martin Luther King Jr. Day", "PRE-ORDER FOOD"]


class CcmTest(unittest.TestCase):
    def test_when_both_ways(self):
        self.assertEqual(ccm.when("December", 23, None, JAN), dt.date(2026, 12, 23))
        self.assertEqual(ccm.when("January", 1, None, DEC), dt.date(2027, 1, 1))
        self.assertEqual(ccm.when("December", 23, None, DEC), dt.date(2026, 12, 23))
        self.assertEqual(ccm.when("December", 23, "2027", JAN), dt.date(2027, 12, 23))

    def test_closings_in_january_drop_last_december(self):
        self.assertEqual([c["start"] for c in ccm.closings(CLOSINGS, JAN)], ["2027-01-18"])

    def test_closings_in_december_unchanged(self):
        self.assertEqual([(c["start"], c["end"]) for c in ccm.closings(CLOSINGS, DEC)],
                         [("2026-12-23", "2026-12-25"), ("2026-12-28", "2026-12-31"), ("2027-01-01", "2027-01-01"), ("2027-01-18", "2027-01-18")])

    def test_mobile_pantry_from_last_december_is_past(self):
        ls = ["Mobile Food Pantry", "****Our next Mobile Pantry is Saturday, December 19 at First Baptist****", "Samaritan's Table"]
        self.assertIsNone(ccm.mobile(ls, JAN))
        self.assertEqual(ccm.mobile(ls, DEC)["date"], "2026-12-19")


class EditionsTest(unittest.TestCase):
    def test_event_date_both_ways(self):
        self.assertEqual(editions.event_date("December", "24", JAN), dt.date(2026, 12, 24))
        self.assertEqual(editions.event_date("January", "9", DEC), dt.date(2027, 1, 9))
        self.assertEqual(editions.event_date("December", "31", DEC), dt.date(2026, 12, 31))
        self.assertEqual(editions.event_date("July", "4", JAN), dt.date(2027, 7, 4))


class ProvisionsTest(unittest.TestCase):
    PAGE = "EVENTS 12/11 Andy Vaught Live Music 12/19 Fleece Navidad Ugly Sweater Contest 1/8 Trivia 7:00 pm We hope you'll visit"

    def test_january_run_reads_december_as_past(self):
        got = [(e["date"], e["title"]) for e in provisions.parse_events(self.PAGE, dt.date(2027, 1, 5))]
        self.assertEqual(got, [("2026-12-11", "Andy Vaught Live Music"), ("2026-12-19", "Fleece Navidad Ugly Sweater Contest"), ("2027-01-08", "Trivia")])

    def test_december_run_reads_january_as_ahead(self):
        got = [e["date"] for e in provisions.parse_events(self.PAGE, DEC)]
        self.assertEqual(got, ["2026-12-11", "2026-12-19", "2027-01-08"])


class FrontpageTest(unittest.TestCase):
    def test_december_date_in_a_january_story_is_past(self):
        self.assertEqual(frontpage.event_date("Tree recycling runs Dec. 26 through Jan. 15", "2027-01-04"), "2027-01-15")
        self.assertIsNone(frontpage.event_date("The parade on Dec. 5 drew a crowd", "2027-01-04"))

    def test_january_date_in_a_december_story_is_ahead(self):
        self.assertEqual(frontpage.event_date("Offices close Jan. 1 for the holiday", "2026-12-16"), "2027-01-01")


if __name__ == "__main__":
    unittest.main()
