"""Hall events are independent of the directory and other venue updates."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_ncmhof as hall
import common


SHOW = {"title": "Class &amp; Concert", "start_date": "2026-12-31 20:00:00",
        "venue": {"venue": "Hall &amp; Museum"}, "url": "https://example.org/concert"}


class HallCalendarTest(unittest.TestCase):
    def collect(self, response):
        with patch.object(hall, "get_json", return_value=response) as read:
            rows = hall.events()
        read.assert_called_once()
        return rows, parse_qs(urlsplit(read.call_args.args[0]).query)

    def test_an_evening_read_asks_for_today_in_kannapolis_including_at_year_end(self):
        for stamp, local in (("2027-01-01T02:00:00Z", "2026-12-31"),
                             ("2026-07-01T02:00:00Z", "2026-06-30"),
                             ("2027-01-01T05:00:00Z", "2027-01-01")):
            instant = dt.datetime.fromisoformat(stamp)

            class Clock(dt.datetime):
                @classmethod
                def now(cls, tz=None):
                    return instant.astimezone(tz) if tz else instant.replace(tzinfo=None)

            class RunnerDate(dt.date):
                @classmethod
                def today(cls):
                    return instant.date()

            with self.subTest(stamp=stamp), patch.object(common, "dt", SimpleNamespace(datetime=Clock)), \
                    patch.object(hall, "date", RunnerDate):
                _, args = self.collect({"events": [], "total": 0})
                self.assertEqual(args["start_date"], [local])
                self.assertEqual(args["per_page"], ["20"])

    def test_confirmed_empty_calendar_can_clear_previous_events(self):
        for count in (0, "0"):
            rows, _ = self.collect({"events": [], "total": count, "total_pages": 0})
            self.assertEqual(rows, [])

    def test_a_missing_or_truncated_event_page_is_not_a_finished_update(self):
        for page in ({}, {"events": {}}, {"events": []}, {"events": [], "total": 1},
                     {"events": [], "total": False}, {"events": [], "total": 0, "total_pages": 2},
                     {"events": [dict(SHOW, title=" ")]},
                     {"events": [], "total": 0, "next_rest_url": "https://example.org/page2"},
                     {"events": [SHOW], "total": 3}, {"events": [SHOW], "total": 0},
                     {"events": [{**SHOW, "start_date": "2026-02-30 15:30:00"}]}):
            with self.subTest(page=page), self.assertRaises(ValueError):
                self.collect(page)

    def test_a_complete_first_window_is_still_one_request(self):
        shows = [{**SHOW, "title": f"Performance {i}"} for i in range(20)]
        page = {"events": shows, "total": 32, "total_pages": 2, "next_rest_url": "https://example.org/page2"}
        rows, _ = self.collect(page)
        self.assertEqual([e["title"] for e in rows], [e["title"] for e in shows])

    def test_regular_rows_retain_their_published_clock_and_labels(self):
        expected = {"date": "2026-12-31", "time": "20:00", "title": "Class & Concert", "url": SHOW["url"],
                    "venue": "Hall & Museum", "cost": None}
        for summary in ({}, {"total": "1", "total_pages": 1}):
            rows, _ = self.collect({"events": [SHOW], **summary})
            self.assertEqual(rows, [expected])

    def test_calendar_failure_preserves_events_without_staling_news(self):
        with tempfile.TemporaryDirectory() as folder:
            base = Path(folder)
            out = base / "generated"
            out.mkdir()
            (base / "ncmhof.json").write_text(json.dumps({"home": {}, "announced": []}))
            path = out / "ncmhof.json"
            old = [{"title": "Saved show"}]
            path.write_text(json.dumps({"events": old}))
            person = {"slug": "inductee", "title": {"rendered": "Hall member"},
                      "content": {"rendered": ""}, "link": "https://example.org/inductee"}
            newest = [{"title": "Public announcement"}]
            with patch.multiple(hall, MANUAL=base, OUT=out, get_json=lambda _: {}, photos=lambda _: {},
                                years=lambda: {}, inductees=lambda: [person], songs=lambda *_: None, news=lambda: newest), \
                    patch.multiple(common, ROOT=base, OUT=out, PROBLEMS=[]):
                hall.main()
                warnings = list(common.PROBLEMS)
            current = json.loads(path.read_text())
            self.assertEqual(current["events"], old)
            self.assertEqual(current["news"], newest)
            self.assertTrue(any("events" in message for message in warnings))


if __name__ == "__main__":
    unittest.main()
