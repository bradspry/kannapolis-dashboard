"""An incomplete home page is not a verified empty pantry calendar."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_ccm as ccm

DAY = dt.date(2026, 12, 16)
SAVED = {"generated": "2026-12-15", "closings": [
    {"start": "2026-12-24", "end": "2026-12-24", "reason": "Holiday", "note": None}],
    "needs": {"items": ["Soup"], "note": None}}


def refresh(*lines, previous=SAVED):
    pages = {
        "/": "".join(f"<p>{line}</p>" for line in lines),
        "/need-assistance/food/": "<p>Mobile Food Pantry</p><p>Samaritan's Table</p>",
        "/donate/opportunities-to-serve-christmas/": "",
        "/donate/opportunities-to-serve-christmas/senior-shoeboxes/": "",
    }
    messages, writes = [], []
    with tempfile.TemporaryDirectory() as tmp:
        manual, output = Path(tmp) / "manual", Path(tmp) / "out"
        manual.mkdir()
        output.mkdir()
        (manual / "ccm.json").write_text(json.dumps({"satellites": [], "samaritans_table": {"sites": []}}))
        saved = output / "ccm.json"
        if previous is not None:
            saved.write_text(json.dumps(previous))

        def write(name, data):
            writes.append(name)
            (output / name).write_text(json.dumps(data))

        with patch.multiple(ccm, MANUAL=manual, OUT=output, write_json=write, log=messages.append,
                            get=pages.__getitem__, kannapolis_today=lambda: DAY), patch.object(ccm.time, "sleep"):
            ccm.main()
        return json.loads(saved.read_text()), writes, messages


class CalendarRecovery(unittest.TestCase):
    def test_an_incomplete_calendar_keeps_the_old_snapshot_and_stamp(self):
        for home in [[], ["Site maintenance"], ["Pantry Needs", "Rice", "Celebrate Hope"],
                     ["Upcoming Closings", "Loading...", "PRE-ORDER FOOD"],
                     ["Upcoming Closings", "No upcoming closings for staff", "PRE-ORDER FOOD"],
                     ["Upcoming Closings", "December 34 – Invalid", "PRE-ORDER FOOD"]]:
            with self.subTest(home=home):
                data, writes, messages = refresh(*home)
                self.assertEqual(data, SAVED)
                self.assertEqual(writes, [])
                self.assertTrue(any("couldn't read" in msg for msg in messages))

    def test_an_unreadable_first_refresh_does_not_publish_an_all_clear(self):
        with self.assertRaises(ValueError):
            refresh("Maintenance", previous=None)

    def test_a_real_empty_or_expired_list_replaces_the_previous_snapshot(self):
        for notice in ["No upcoming closings.", "None at this time.", "December 12 – Inventory"]:
            with self.subTest(notice=notice):
                data, writes, _ = refresh("UPCOMING CLOSINGS", notice, "PRE-ORDER FOOD", "Pantry Needs", "Rice")
                self.assertEqual((data["generated"], data["closings"], writes), ("2026-12-16", [], ["ccm.json"]))
                self.assertEqual(data["needs"]["items"], ["Rice"])

    def test_incidental_mentions_and_outside_dates_are_not_closures(self):
        home = ["Read about our upcoming closings on December 29.", "Upcoming Closings",
                "December 23 – Inventory", "Pantry Needs", "December 30 – Delivery deadline"]
        data, _, _ = refresh(*home)
        self.assertEqual([(r["start"], r["reason"]) for r in data["closings"]],
                         [("2026-12-23", "Inventory")])

    def test_a_missing_end_marker_cannot_turn_a_footer_date_into_a_closure(self):
        data, writes, _ = refresh("Upcoming Closings", "Loading...", "Join us on December 29")
        self.assertEqual((data, writes), (SAVED, []))

    def test_the_intro_for_a_second_line_does_not_swallow_the_first_row(self):
        data, _, _ = refresh("Upcoming Closings", "December 23 – Inventory",
                             "Our pantry will be closed on the following days: December 24 – Holiday",
                             "PRE-ORDER FOOD")
        self.assertEqual([r["start"] for r in data["closings"]], ["2026-12-23", "2026-12-24"])

    def test_a_date_on_the_heading_line_is_not_an_empty_calendar(self):
        for home in [("Upcoming Closings: December 23 – Inventory", "PRE-ORDER FOOD"),
                     ("Upcoming Closings", "December 23 – Inventory PRE-ORDER FOOD", "December 29 – Deadline"),
                     ("Upcoming Closings: December 23 – Inventory PRE-ORDER FOOD",)]:
            with self.subTest(home=home):
                data, _, _ = refresh(*home)
                self.assertEqual([(r["start"], r["reason"]) for r in data["closings"]],
                                 [("2026-12-23", "Inventory")])


if __name__ == "__main__":
    unittest.main()
