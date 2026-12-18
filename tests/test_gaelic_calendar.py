"""Calendar data only: never access a venue or fetch a public feed."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_gaelicalley as venue  # noqa: E402


def calendar(*rows):
    return "\r\n".join(["BEGIN:VCALENDAR", "VERSION:2.0", *rows, "END:VCALENDAR", ""])


def show(body):
    return "\r\n".join(["BEGIN:VEVENT", "UID:show@example.org", "DTSTAMP:20261212T140000Z", body, "END:VEVENT"])


class CalendarImport(unittest.TestCase):
    def test_names_are_case_insensitive_without_lowercasing_titles(self):
        feed = calendar(show("Summary:Winter Music\r\nDtStart:20261221T210000Z"))
        [row] = venue.events(feed, "2026-12-16")
        self.assertEqual((row["name"], row["start"]), ("Winter Music", "2026-12-21T16:00"))

    def test_alarm_heading_is_not_the_event_title(self):
        body = ("SUMMARY:Choir Con\r\n cert\r\nDTSTART:20261222T180000\r\n"
                "BEGIN:VALARM\r\nACTION:EMAIL\r\nSUMMARY:Reminder\r\n"
                "DESCRIPTION:Doors open soon\r\nATTENDEE:mailto:member@example.org\r\n"
                "TRIGGER:-PT30M\r\nEND:VALARM")
        [row] = venue.events(calendar(show(body)), "2026-12-16")
        self.assertEqual(row["name"], "Choir Concert")

    def test_local_and_utc_events_agree_with_named_zones(self):
        for month, utc in (("06", "0030"), ("12", "0130")):
            for clock in (f';TZID="America/Chicago":2026{month}20T193000',
                          f';TZID=America/New_York:2026{month}20T203000',
                          f':2026{month}21T{utc}00Z', f':2026{month}20T203000'):
                with self.subTest(clock=clock):
                    [row] = venue.events(calendar(show("SUMMARY:Music\r\nDTSTART" + clock)), "2026-01-01")
                    self.assertEqual(row["start"], f"2026-{month}-20T20:30")

    def refresh(self, feed):
        class Clock(dt.datetime):
            @classmethod
            def now(cls, tz):
                return dt.datetime(2026, 12, 18, 14, tzinfo=tz)

        saved = {"events": [{"name": "Earlier", "start": "2026-12-17", "end": None},
                            {"name": "Saved", "start": "2026-12-21", "end": None}]}
        dates = SimpleNamespace(datetime=Clock, date=dt.date, timedelta=dt.timedelta, timezone=dt.timezone)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            out = root / "output"
            out.mkdir()
            (root / "gaelicalley.json").write_text("{}")
            (out / "gaelicalley.json").write_text(json.dumps(saved))
            save = Mock()
            with patch.multiple(venue, MANUAL=root, OUT=out, time=Mock(), dt=dates, log=Mock(),
                                get=lambda path: feed if "ical" in path else venue.HOURS,
                                cocktails=lambda _: [{"name": "Fresh"}], write_json=save):
                venue.main()
            save.assert_called_once()
            filename, data = save.call_args.args
            self.assertEqual(filename, "gaelicalley.json")
            self.assertEqual(data["cocktails"], [{"name": "Fresh"}])
            return [e["name"] for e in data["events"]]

    def test_truncated_calendar_keeps_unexpired_saved_events(self):
        valid = show("SUMMARY:Draft\r\nDTSTART:20261226T180000")
        for feed in ("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n", calendar(valid).split("END:VCALENDAR")[0],
                     calendar(valid.split("END:VEVENT")[0]), calendar(show("SUMMARY:Bad day\r\nDTSTART;VALUE=DATE:20261240"))):
            with self.subTest(feed=feed):
                self.assertEqual(self.refresh(feed), ["Saved"])

    def test_empty_and_cancelled_calendars_still_clear(self):
        for feed in ("", calendar(), calendar(show("SUMMARY:Withdrawn\r\nDTSTART:20261221T160000\r\nstatus:CANCELLED"))):
            with self.subTest(feed=feed):
                self.assertEqual(self.refresh(feed), [])
