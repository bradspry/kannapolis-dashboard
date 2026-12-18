"""Exercise the schedule refresh with invented calendar entries and floor notices only."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_sessions as sessions  # noqa: E402


def day(label, chamber="House", title="Session Convenes"):
    return (f'<div class="row cal-event-day"><div class="cal-event-day-full">{label}</div>'
            f'<div class="cal-event row">3:00 PM <span class="fw-bold">{chamber}:</span> '
            f'<a href="/event">{title}</a><a href="/watch" title="Stream meeting">Live</a></div></div>')


def item(num, title, *, removed="", doc=""):
    return (f'<floor-item remove-date="{removed}">'
            + (f"<legis-num>{num}</legis-num>" if num is not None else "")
            + (f"<floor-text>{title}</floor-text>" if title is not None else "")
            + (f'<document doc-url="{doc}"/>' if doc else "")
            + "</floor-item>")


def senate(label="Friday, Dec 18, 2026"):
    return (f'<section id="proceedings_schedule"><h3>{label}</h3>'
            '<span class="floor-schedule">Convene at 12:00 p.m.</span></section>')


NC = day("Friday, December 18, 2026")
PREVIOUS = ('<section id="proceedings_schedule_2"><h3>Thursday, Dec 17, 2026</h3>'
            '<span class="floor-schedule">Convened at 10:00 a.m.</span></section>')
PATH = "Download.aspx?file=/billsthisweek/20261214/20261214.xml"


def collect(rows="", nc=NC, upcoming=senate()):
    pages = {
        sessions.NCLEG + "/LegislativeCalendar": nc, sessions.SENATE: upcoming + PREVIOUS,
        sessions.HOUSE: f'<a href="{PATH}">XML</a>',
        sessions.HOUSE + PATH: f'<schedule week-date="2026-12-14">{rows}</schedule>',
    }
    messages = []
    with (patch.multiple(sessions, get=pages.__getitem__, log=messages.append),
          patch.object(sessions.time, "sleep"), patch.object(sessions, "write_json") as save):
        sessions.main()
    save.assert_called_once()
    assert save.call_args.args[0] == "sessions.json"
    return save.call_args.args[1], messages


class SessionRefresh(unittest.TestCase):
    def test_unreadable_floor_item_does_not_hide_the_week(self):
        good = [item(f"X {i}", f"Example {i}") for i in range(52)]
        rows = good[:18] + [item("X 53", None), item(None, "Unclassified")] + good[18:]
        data, messages = collect("".join(rows))
        self.assertEqual([b["num"] for b in data["us_house"]["bills"]], [f"X {i}" for i in range(52)])
        self.assertTrue(any("unreadable" in msg for msg in messages))

    def test_blank_title_is_not_a_bill_link(self):
        data, _ = collect(item("X 1", "  ") + item("X 2", "Another item"))
        self.assertEqual(data["us_house"]["bills"], [{"num": "X 2", "title": "Another item", "url": None}])

    def test_distinct_documents_on_the_same_measure_are_not_coalesced(self):
        rows = (item("X 1", "Parks &amp; trails, as amended", doc="http://example.org/First draft.pdf")
                + item("X 2", "Removed", removed="2026-12-14")
                + item("X 1", "Second reading", doc="https://example.org/second.pdf"))
        data, _ = collect(rows)
        self.assertEqual(data["us_house"]["week"], "2026-12-14")
        self.assertEqual(data["us_house"]["bills"], [
            {"num": "X 1", "title": "Parks & trails", "url": "https://example.org/First%20draft.pdf"},
            {"num": "X 1", "title": "Second reading", "url": "https://example.org/second.pdf"},
        ])

    def test_unreadable_week_is_distinct_from_withdrawn_only(self):
        bad, _ = collect(item("X 1", None))
        self.assertIsNone(bad["us_house"])
        self.assertEqual(bad["us_senate"]["date"], "2026-12-18")
        self.assertEqual(bad["nc"][0]["date"], "2026-12-18")
        empty, _ = collect(item("X 1", None, removed="2026-12-15"))
        self.assertEqual(empty["us_house"]["bills"], [])

    def test_bad_day_leaves_both_usable_chambers(self):
        data, messages = collect(nc=NC + day("Tuesday, February 30, 2027") + day("Monday, March 1, 2027", "Senate"))
        self.assertEqual([(s["chamber"], s["date"]) for s in data["nc"]],
                         [("House", "2026-12-18"), ("Senate", "2027-03-01")])
        self.assertTrue(any("unreadable" in msg for msg in messages))

    def test_explicit_cancellations_never_replace_next_session(self):
        for title in ("Session Convenes - Canceled", "CANCELLED: Session Convenes", "Session Convenes (cancelled)"):
            with self.subTest(title=title):
                data, _ = collect(nc=day("Thursday, December 17, 2026", title=title) + NC)
                self.assertEqual([s["date"] for s in data["nc"]], ["2026-12-18"])

    def test_other_event_cancellation_is_not_a_session_cancellation(self):
        data, _ = collect(nc=day("Friday, December 18, 2026", title="Session Convenes - committee canceled"))
        self.assertEqual(data["nc"][0]["stream"], sessions.NCLEG + "/watch")
        self.assertEqual(data["nc"][0]["time"], "15:00")

    def test_senate_accepts_short_and_long_month_names(self):
        for label in ("Friday, Dec 18, 2026", "Friday, December 18, 2026"):
            with self.subTest(label=label):
                data, _ = collect(upcoming=senate(label))
                self.assertEqual(data["us_senate"]["date"], "2026-12-18")
                self.assertEqual(data["us_senate"]["time"], "12:00")
                self.assertEqual(data["us_senate"]["previous"], "Convened at 10:00 a.m.")

    def test_previous_senate_session_is_not_a_substitute_for_next(self):
        data, _ = collect(upcoming='<section id="proceedings_schedule"><p>Schedule pending</p></section>')
        self.assertIsNone(data["us_senate"])
