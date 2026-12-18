"""Calendar dates, including evening refreshes on a UTC runner. No requests."""
import datetime as dt
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_editions as editions
import common


def card(heading):
    return f'<p><span style="font-size: 18pt">{heading}</span></p>'


def dates(*headings, today=dt.date(2026, 12, 16)):
    events, _ = editions.parse_events("".join(map(card, headings)), today)
    return [(e["date"], e["end"], e["title"]) for e in events]


class BookstoreDates(unittest.TestCase):
    def test_the_posted_year_takes_precedence_over_the_nearest_year(self):
        self.assertEqual(dates("January 2, 2026 | Archived", "January 2, 2028 | Reception"),
                         [("2028-01-02", None, "Reception")])

    def test_anchored_ranges_may_be_explicit_on_either_end(self):
        for span in ("December 31, 2027 – January 2", "December 31 – January 2, 2028",
                     "Friday, December 31, 2027 – Sunday, January 2, 2028"):
            with self.subTest(span=span):
                self.assertEqual(dates(span + " | Holiday closure"), [
                    ("2027-12-31", "2028-01-02", "Holiday closure")])

    def test_the_range_end_cannot_jump_to_another_year_at_the_inference_boundary(self):
        self.assertEqual(dates("August 17–25 | Book fair"), [("2027-08-17", "2027-08-25", "Book fair")])
        self.assertEqual(dates("December 30 – January 2 | Reading week", today=dt.date(2027, 1, 1)),
                         [("2026-12-30", "2027-01-02", "Reading week")])

    def test_february_29_is_validated_in_the_inferred_year(self):
        self.assertEqual(dates("February 29 | Leap day", today=dt.date(2027, 12, 1)),
                         [("2028-02-29", None, "Leap day")])

    def test_reversed_or_invalid_dates_do_not_erase_adjacent_events(self):
        for bad in ("December 29–24", "February 30", "February 29", "December 31 – January 32"):
            with self.subTest(bad=bad):
                self.assertEqual(dates(bad + " | Incorrect", "December 20 | Meetup", "Friday Evenings | Knitting"),
                                 [("2026-12-20", None, "Meetup"), (None, None, "Knitting")])

    def test_a_wholly_invalid_calendar_is_not_a_reliable_empty_list(self):
        with self.assertRaises(ValueError):
            dates("February 30 | Incorrect")
        self.assertEqual(dates("December 1 | Finished"), [])

    def test_missing_section_does_not_publish_a_fresh_empty_store_calendar(self):
        books = "".join(f'<div class="featured-item"><h4><a href="/book/{i}">Book {i}</a></h4></div>'
                        for i in range(4))
        previous = {"generated": "2026-12-15", "events": [{"date": "2026-12-24", "closed": True}]}
        output = {"editions.json": previous}
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "editions.json").write_text("{}")
            for page in ("", "<p>Check back soon</p>", card("December 24, 2026 | 12 pm"),
                         '<div id="custom-page"></div><footer><p>No upcoming events.</p></footer>',
                         '<div id="custom-page"><p>Dec. 24 | Christmas Eve Early Closure</p></div>'):
                with self.subTest(page=page), patch.object(editions, "get", side_effect=[books, page, ""]), \
                        patch.multiple(editions, MANUAL=folder, log=lambda *_: None,
                                       write_json=output.__setitem__, kannapolis_today=lambda: dt.date(2026, 12, 16)):
                    with self.assertRaisesRegex(ValueError, "calendar"):
                        editions.main()
                    self.assertIs(output["editions.json"], previous)

    def test_an_explicit_empty_calendar_or_only_finished_events_is_readable(self):
        today = dt.date(2026, 12, 16)
        for phrase in ("No upcoming events.", "There are no events scheduled at this time."):
            body = f'<div id="custom-page"><p><strong>{phrase}</strong></p></div>'
            self.assertEqual(editions.parse_events(body, today), ([], None))
        explicit = "<nav>Home</nav><div ID='custom-page'><h2>Events</h2><p>No events scheduled.</p></div>"
        self.assertEqual(editions.parse_events(explicit, today), ([], None))
        self.assertEqual(dates("December 15 | Completed"), [])
        self.assertEqual(dates("Friday Evenings | Knitting"), [(None, None, "Knitting")])

    def test_unrelated_empty_copy_cannot_clear_an_unreadable_or_real_listing(self):
        today = dt.date(2026, 12, 16)
        unrelated = ('<FOOTER><div id="custom-page">No upcoming events.</div></FOOTER>',
                     '<p>Books unavailable</p><section data-id="custom-page">No upcoming events.</section>',
                     '<p>No upcoming events.</p><div id="custom-page"><p>Calendar not posted.</p></div>',
                     '<div id="custom-page"><p>No upcoming events at the library.</p></div>',
                     '<div id="custom-page"><p>No upcoming events.</p>' + card("February 30 | Workshop") + '</div>')
        for page in unrelated:
            with self.subTest(page=page), self.assertRaises(ValueError):
                editions.parse_events(page, today)
        listing = '<div id="custom-page"><p>No upcoming events.</p>' + card("December 24 | Early Closure | 12 pm") + '</div>'
        events, _ = editions.parse_events(listing, today)
        self.assertEqual([(e["date"], e["closed"], e["time"]) for e in events], [("2026-12-24", True, "12 pm")])

    def test_utc_midnight_does_not_end_the_day_in_kannapolis(self):
        instant = dt.datetime(2026, 12, 17, 0, 20, tzinfo=dt.timezone.utc)

        class RunnerDate(dt.date):
            @classmethod
            def today(cls):
                return instant.date()

        class Clock(dt.datetime):
            @classmethod
            def now(cls, tz=None):
                return instant.astimezone(tz) if tz else instant.replace(tzinfo=None)

        books = "".join(f'<div class="featured-item"><h4><a href="/book/{i}">Book {i}</a></h4></div>'
                        for i in range(4))
        output = {}
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "editions.json").write_text("{}")
            with patch.object(common, "dt", SimpleNamespace(datetime=Clock)), \
                    patch.object(editions, "dt", SimpleNamespace(date=RunnerDate, timedelta=dt.timedelta)), \
                    patch.object(editions, "get", side_effect=[books, card("December 16 | Meetup | 8 pm"), ""]), \
                    patch.multiple(editions, MANUAL=folder, log=lambda *_: None, write_json=output.__setitem__):
                editions.main()
        self.assertEqual([e["date"] for e in output["editions.json"]["events"]], ["2026-12-16"])


if __name__ == "__main__":
    unittest.main()
