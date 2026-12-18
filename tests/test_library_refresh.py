"""Offline county calendar pages. No requests to either the events service or the catalog."""
import datetime as dt
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_library as library  # noqa: E402


def event(i, title="Story time (KAN)", start="2026-12-30 10:00:00", end="2026-12-30 11:00:00"):
    return {"id": i, "status": "publish", "title": title, "url": f"https://example.org/program/{i}",
            "start_date": start, "end_date": end}


class CalendarRefresh(unittest.TestCase):
    def refresh(self, *pages):
        self.urls, self.write = [], Mock()

        def reply(url):
            self.urls.append(url)
            return pages[len(self.urls) - 1]

        class ServerDate(dt.date):
            @classmethod
            def today(cls):
                return dt.date(2026, 12, 27)  # already Sunday UTC, still Saturday evening in NC

        dates = SimpleNamespace(date=ServerDate, datetime=dt.datetime, timedelta=dt.timedelta)
        with patch.multiple(library, create=True, dt=dates, time=Mock(), log=Mock(), get=reply, write_json=self.write,
                            kannapolis_today=lambda: dt.date(2026, 12, 26)):
            library.main()
        self.write.assert_called_once()
        return self.write.call_args.args[1]["events"]

    def test_recheck_a_running_holiday_without_keeping_finished_programs(self):
        holiday = event(1, "ALL LIBRARIES CLOSED", "2026-12-24 08:00:00", "2026-12-28 17:00:00")
        ended = event(2, "Book club (AFT)", "2026-12-23 10:00:00", "2026-12-23 11:00:00")
        result = self.refresh({"events": [holiday, ended, event(3)]})
        params = parse_qs(urlsplit(self.urls[0]).query)
        self.assertLessEqual(params["start_date"][0], "2026-12-24")
        self.assertEqual(params["end_date"], ["2027-01-23"])
        self.assertEqual([e["title"] for e in result], ["ALL LIBRARIES CLOSED", "Story time"])
        self.assertTrue(result[0]["closure"])

    def test_missing_or_truncated_pages_do_not_replace_the_previous_calendar(self):
        first = {"events": [event(1)], "total": 2, "total_pages": 2, "next_rest_url": "second"}
        for pages in [
            [{k: v for k, v in first.items() if k != "next_rest_url"}],
            [first, {}], [first, {"events": []}], [first, {"events": [event(1)]}],
            [first, {"events": [event(2)], "next_rest_url": "second"}],
            [{"events": [event(1)], "total": 2, "total_pages": 1}],
        ]:
            with self.subTest(pages=len(pages)), self.assertRaisesRegex(RuntimeError, "library:"):
                self.refresh(*pages)
            self.write.assert_not_called()
            self.assertLessEqual(len(self.urls), len(pages))

    def test_a_repeated_page_or_changed_total_stops_before_another_request(self):
        first = {"events": [event(1)], "next_rest_url": "page2", "total": 3}
        for second in [{"events": [event(2)], "total": 3, "next_rest_url": "page2"},
                       {"events": [event(2)], "total": 2}]:
            with self.subTest(second=second), self.assertRaisesRegex(RuntimeError, "library:"):
                self.refresh(first, second)
            self.assertEqual(len(self.urls), 2)
            self.write.assert_not_called()

    def test_closed_notices_and_branch_codes_survive_standard_calendar_markup(self):
        notes = self.refresh({"events": [
            event(1, "<b>Library closes at 5pm (AFT)</b>"),
            {**event(2, "Library closing at 4pm"), "venue": {"id": "51"}},
            {**event(3, "A close reading"), "categories": [{"name": "Book Club"}]},
        ]})
        self.assertEqual([(e["branch"], e["closure"]) for e in notes],
                         [(None, False), ("AFT", True), ("KAN", True)])

    def test_separate_sessions_survive_even_for_the_same_url_and_hidden_rows_count_for_pagination(self):
        first = event(1)
        second = {**event(2), "url": first["url"], "start_date": "2026-12-30 10:30:00"}
        result = self.refresh({"events": [first, {**event(3), "hide_from_listings": True}],
                               "next_rest_url": "second", "total_pages": 2, "total": 3},
                              {"events": [second], "total": 3, "total_pages": 2})
        self.assertEqual([e["start"] for e in result], ["2026-12-30T10:00", "2026-12-30T10:30"])

    def test_plain_program_mentions_are_not_countywide_shut_downs(self):
        data = self.refresh({"events": [event(1, "A Close Look at Local History"),
                                        event(2, "Closing Ceremony (KAN)"),
                                        event(3, "All libraries closed")]})
        self.assertEqual({e["title"] for e in data if e["closure"]}, {"All libraries closed"})

    def test_invalid_event_times_do_not_replace_the_saved_calendar(self):
        for start in ("2026-12-36 09:00:00", "2026-12-30 12:00:00"):
            with self.subTest(start=start), self.assertRaisesRegex(RuntimeError, "library:"):
                self.refresh({"events": [event(1), event(2, start=start)]})
            self.write.assert_not_called()

    def test_title_and_minute_ties_have_the_same_order_on_every_refresh(self):
        a, b = event(1), event(2, "Story time (AFT)")
        self.assertEqual(self.refresh({"events": [a, b]}), self.refresh({"events": [b, a]}))

    def test_prefixed_closing_notices_stay_local_to_the_named_branch(self):
        rows = self.refresh({"events": [
            event(1, "KAN closes at 5 PM"), event(2, "AFT CLOSED"),
            event(3, "All libraries closed"), event(4, "KAN Story time"),
            event(5, "KAN closes at 7 PM (AFT)"),
            {**event(6, "AFT closes at 4 PM"), "venue": {"id": 51}},
        ]})
        self.assertEqual({e["title"]: (e["branch"], e["closure"]) for e in rows}, {
            "KAN closes at 5 PM": ("KAN", True), "AFT CLOSED": ("AFT", True),
            "All libraries closed": (None, True), "KAN Story time": (None, False),
            "KAN closes at 7 PM": ("AFT", True), "AFT closes at 4 PM": ("KAN", True),
        })

    def test_program_deadlines_are_not_branch_or_county_closures(self):
        titles = ["Registration Closed", "Spring art: Registration is closed (KAN)",
                  "Storytime registration closes at 3 PM", "Sign-ups will close at 4 PM (AFT)",
                  "Registration: now closed", "Registration has already closed (MID)",
                  "ALL LIBRARIES CLOSED", "KAN closes at 5 PM",
                  "Workshop registration closed; ALL LIBRARIES CLOSED"]
        for categories in [[], [{"name": "Special Events"}]]:
            with self.subTest(categories=categories):
                records = [{**event(i, title), "categories": categories} for i, title in enumerate(titles)]
                rows = self.refresh({"events": records})
                self.assertEqual(len(rows), len(titles))
                self.assertEqual({r["source_id"]: r["branch"] for r in rows if r["closure"]},
                                 {6: None, 7: "KAN", 8: None})
                self.assertEqual({r["branch"] for r in rows if not r["closure"]}, {None, "KAN", "AFT", "MID"})

    def test_closed_captioning_is_a_program_not_a_shutdown(self):
        rows = self.refresh({"events": [
            event(1, "Movie with Closed Captioning (KAN)"),
            {**event(2, "Closed Captioning Workshop (AFT)"), "categories": [{"name": "Special Events"}]},
            event(3, "KAN closes early at 5 PM"),
            event(4, "ALL LIBRARIES CLOSED FOR THE HOLIDAY"),
            event(5, "Closed-Captioned Movie (KAN)"), event(6, "Cinema with Closed Captions (AFT)"),
        ]})
        self.assertEqual({r["title"]: r["branch"] for r in rows if r["closure"]},
                         {"KAN closes early at 5 PM": "KAN", "ALL LIBRARIES CLOSED FOR THE HOLIDAY": None})
