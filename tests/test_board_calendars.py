"""Offline school-board schedule refresh. No real members, calendars, files or media."""
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_boards as boards  # noqa: E402


def row(kind="Work Session", start="16:00", date="2027-01-11"):
    return {"date": date, "kind": kind, "time": start, "cancelled": start is None or None, "place": "Hall"}


def snapshot(*meetings):
    return {"id": "example", "generated": "2026-12-01", "members": [{"name": "A Member"}],
            "meetings": list(meetings), "minutes": [], "videos": []}


class Folder(dict):
    def __truediv__(self, name):
        return Mock(exists=lambda: name in self, read_text=lambda: json.dumps(self[name]))


def refresh(calendar, previous=None, cabarrus=None):
    manual = Folder({"boards.json": {
        "kcsboard": {"checked": "2026-12-01"}, "kcs_superintendent": {"name": "Sample Director"},
        "ccsboard": {"meetings": cabarrus or []}, "rssboard": {"place": "Hall", "comment_time": "Public comment"},
    }})
    written, notes = {}, []
    members = ", ".join("Member " + suffix for suffix in ["One", "Two", "Three", "Four", "Five", "Six", "Seven"])

    def get(url, **kwargs):
        if url == f"{boards.RSS}/board-of-education-home":
            return f"RSS Board of Education {members} The Rowan-Salisbury Board of Education is made up"
        if url == f"{boards.RSS}/communications-to-the-board2":
            return "Rules: <p>Please be courteous when speaking.</p>"
        if url == f"{boards.RSS_DATES}/export?format=txt":
            return calendar
        if url == "https://vimeo.com/rssboe/videos/rss":
            return "<rss><channel/></rss>"
        raise OSError("Unavailable sample source")

    with patch.multiple(boards, get=get, MANUAL=manual, OUT=Folder(previous or {}), log=notes.append,
                        Thumbs=Mock(), superintendents=lambda th: {}, write_json=written.__setitem__):
        boards.main()
    return written, notes


class BoardCalendars(unittest.TestCase):
    def test_two_different_meetings_on_one_day_survive_in_time_order(self):
        rows = "January 11, 2027  6:00 PM  Business Meeting\nJanuary 11, 2027  4:00 PM  Work Session Meeting"
        out, _ = refresh(rows)
        self.assertEqual(out["rssboard.json"]["meetings"], [row(), row("Business Meeting", "18:00")])

    def test_cancelled_work_session_does_not_erase_business_meeting(self):
        rows = "January 11, 2027  6:00 PM  Business Meeting\nJanuary 11, 2027  CANCELED  Work Session Meeting"
        out, _ = refresh(rows)
        active = [m for m in out["rssboard.json"]["meetings"] if not m.get("cancelled")]
        self.assertEqual(active, [row("Business Meeting", "18:00")])

    def test_explicit_cancellation_in_kind_column_is_not_active(self):
        for kind in ("Business Meeting (CANCELED)", "CANCELLED - Business Meeting"):
            with self.subTest(kind=kind):
                out, _ = refresh(f"January 11, 2027  6:00 PM  {kind}")
                meeting, = out["rssboard.json"]["meetings"]
                self.assertTrue(meeting["cancelled"])
                self.assertIsNone(meeting["time"])

    def test_tabbed_correction_overrides_saved_date_without_losing_history(self):
        prev = snapshot(row(date="2026-10-12"), row("Business Meeting", "18:00"))
        rows = "January 11, 2027\tCANCELED\tBusiness Meeting\nFebruary 1, 2027  4:00 PM  Work Session Meeting"
        out, _ = refresh(rows, {"rssboard.json": prev})
        self.assertEqual(out["rssboard.json"]["meetings"],
                         [row(date="2026-10-12"), row("Business Meeting", None), row(date="2027-02-01")])

    def test_bad_date_does_not_suppress_a_valid_change(self):
        rows = "February 30, 2027  5:00 PM  Work Session Meeting\nMarch 1, 2027  4:00 PM  Work Session Meeting"
        out, notes = refresh(rows)
        self.assertEqual(out["rssboard.json"]["meetings"], [row(date="2027-03-01")])
        self.assertTrue(any("unreadable" in msg.lower() and "rss" in msg.lower() for msg in notes))

    def test_duplicate_rows_and_same_kind_retiming(self):
        current = [row("Business Meeting", "18:30"), row("Business Meeting", "18:30")]
        self.assertEqual(boards.keep_meetings(snapshot(row("Business Meeting", "18:00")), current), current[:1])

    def test_independent_cabarrus_correction_keeps_saved_roster_and_age(self):
        prev = snapshot(row())
        out, _ = refresh("", {"ccsboard.json": prev}, [row(start=None)])
        self.assertEqual(out["ccsboard.json"], {**prev, "meetings": [row(start=None)]})

    def test_bad_manual_correction_does_not_replace_board_or_block_other_district(self):
        saved = {"ccsboard.json": snapshot(row())}
        for broken in ({"date": "2027-02-30"}, {"time": 17}, {"kind": None}):
            with self.subTest(broken=broken):
                out, _ = refresh("March 1, 2027  4:00 PM  Work Session", saved, [{**row(), **broken}])
                self.assertNotIn("ccsboard.json", out)
                self.assertEqual(out["rssboard.json"]["meetings"], [row(date="2027-03-01")])

    def test_fallback_is_not_a_new_snapshot_or_a_repeated_write(self):
        saved = {"ccsboard.json": snapshot(row())}
        self.assertNotIn("ccsboard.json", refresh("", saved, [row()])[0])
        self.assertNotIn("ccsboard.json", refresh("", cabarrus=[row()])[0])

    def test_regular_label_survives_non_status_words(self):
        out, _ = refresh("January 11, 2027  4:00 PM  Work Session on Cancellations")
        self.assertEqual(out["rssboard.json"]["meetings"], [row("Work Session on Cancellations")])

    def test_no_valid_replacement_leaves_the_saved_schedules_alone(self):
        prev = snapshot(row())
        out, _ = refresh("No rows", {"ccsboard.json": prev, "rssboard.json": prev})
        self.assertNotIn("ccsboard.json", out)
        self.assertNotIn("rssboard.json", out)
