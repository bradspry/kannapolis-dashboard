"""Pantry announcements in saved-page format; no live requests."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_ccm as ccm
import common

TODAY = dt.date(2026, 12, 16)


def closings(*lines, today=TODAY):
    return ccm.closings(["UPCOMING CLOSINGS", *lines, "PRE-ORDER FOOD"], today)


def mobile(*lines):
    return ccm.mobile(["Mobile Food Pantry", *lines, "Samaritan's Table"], TODAY)


class PantryDates(unittest.TestCase):
    def test_cross_month_closure_stays_active_through_the_posted_end(self):
        for span in ("December 30 – January 2", "December 30, 2026 – January 2",
                     "December 30 – January 2, 2027", "December 30, 2026 – January 2, 2027"):
            text = f"Wednesday - Saturday, {span} – Annual shutdown – Front desk only"
            expected = [{"start": "2026-12-30", "end": "2027-01-02",
                         "reason": "Annual shutdown", "note": "Front desk only"}]
            with self.subTest(span=span):
                self.assertEqual(closings(text), expected)
                self.assertEqual(closings(text, today=dt.date(2027, 1, 2)), expected)
                self.assertEqual(closings(text, today=dt.date(2027, 1, 3)), [])

    def test_a_lead_in_on_the_same_line_does_not_delete_a_closure(self):
        [row] = closings("The pantry will be closed on the following days: December 24 – Holiday")
        self.assertEqual((row["start"], row["reason"]), ("2026-12-24", "Holiday"))

    def test_valid_neighbors_survive_invalid_or_reversed_ranges(self):
        for bad in ("February 30", "February 29, 2027", "December 23-21", "December 30 – January 32"):
            with self.subTest(bad=bad):
                got = closings("Tuesday, " + bad + " – Error", "Thursday, December 24 – Holiday")
                self.assertEqual([(c["start"], c["end"]) for c in got], [("2026-12-24", "2026-12-24")])
        with self.assertRaises(ValueError):
            closings("February 30 – Error")

    def test_leap_day_is_validated_against_the_inferred_year(self):
        [row] = closings("February 29 – Inventory", today=dt.date(2027, 12, 1))
        self.assertEqual(row["start"], "2028-02-29")

    def test_a_registration_date_cannot_reactivate_an_expired_pantry_notice(self):
        for boundary in ["You must be present", "At registration"]:
            with self.subTest(boundary=boundary):
                notice = "****Our next Mobile Pantry is Saturday, December 12, 2026 at the hall****"
                self.assertIsNone(mobile(notice, boundary + " bring proof valid through January 2, 2027."))
                got = mobile(notice.replace("12,", "19,"), boundary + " bring proof valid through January 2, 2027.")
                self.assertEqual(got["date"], "2026-12-19")
                self.assertNotIn("January", got["text"])

    def test_a_time_after_a_dash_is_not_the_last_day_of_a_span(self):
        for opening in ("10 am", "10:30 a.m.", "10:00-11:00"):
            with self.subTest(opening=opening):
                row = mobile("****Saturday, December 19 – " + opening + " at the hall****")
                self.assertEqual(row["date"], "2026-12-19")

    def test_plain_mobile_announcement_and_explicit_years(self):
        got = mobile("December 19th at the hall", "At registration bring ID valid through January 2, 2027")
        self.assertEqual(got["date"], "2026-12-19")
        self.assertEqual(mobile("December 30 – January 2, 2027")["date"], "2027-01-02")
        self.assertEqual(mobile("January 2, 2028 at the hall")["date"], "2028-01-02")

    def test_a_shoebox_deadline_keeps_the_explicit_year(self):
        result = ccm.christmas([], [], ["Deadline December 4th, 2027 – 2 pm"])
        self.assertEqual(result["shoebox_deadline"], "2027-12-04")

    def test_the_closure_today_is_not_dropped_during_an_evening_refresh(self):
        instant = dt.datetime(2026, 12, 17, 0, 20, tzinfo=dt.timezone.utc)

        class RunnerDate(dt.date):
            @classmethod
            def today(cls):
                return instant.date()

        class Clock(dt.datetime):
            @classmethod
            def now(cls, tz=None):
                return instant.astimezone(tz) if tz else instant.replace(tzinfo=None)

        pages = {
            "home": "<p>UPCOMING CLOSINGS</p><p>December 16 – Inventory</p><p>PRE-ORDER FOOD</p>",
            "food": "<p>Mobile Food Pantry</p><p>****December 16 at the hall****</p><p>Samaritan's Table</p>",
            "christmas": "", "shoebox": "",
        }
        output = {}
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "ccm.json").write_text(json.dumps({"satellites": [], "samaritans_table": {"sites": []}}))
            with patch.object(ccm, "dt", SimpleNamespace(date=RunnerDate, timedelta=dt.timedelta)), \
                    patch.object(common, "dt", SimpleNamespace(datetime=Clock)), \
                    patch.object(ccm.time, "sleep"), patch.object(ccm, "get", side_effect=list(pages.values())), \
                    patch.multiple(ccm, MANUAL=root, OUT=root, log=lambda *_: None, write_json=output.__setitem__):
                ccm.main()
        data = output["ccm.json"]
        self.assertEqual([c["start"] for c in data["closings"]], ["2026-12-16"])
        self.assertEqual(data["mobile_notice"]["date"], "2026-12-16")


if __name__ == "__main__":
    unittest.main()
