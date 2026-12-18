"""A made-in-Kannapolis venue calendar, with only a mocked publisher and a temporary dataset."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_made as made
import common


def show(start, end, name="Concert"):
    return {"@type": "MusicEvent", "name": name, "startDate": start, "endDate": end}


class MakerCalendarTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = self.root / "generated"
        self.out.mkdir()
        self.path = self.out / "made.json"
        source = {"id": "venue", "name": "Local stage", "hours": [], "events_feed": "https://example.org/calendar"}
        (self.root / "made.json").write_text(json.dumps({"featured": "venue", "makers": [source]}))
        self.saved = {"id": "venue", "events": [{"name": "Earlier listing", "start": "2027-01-04T20:00"}],
                      "events_read": "2026-12-30"}

    def refresh(self, props, instant="2027-01-01T01:30:00+00:00", after_fetch=None):
        utc = dt.datetime.fromisoformat(instant)

        class Clock(dt.datetime):
            @classmethod
            def now(cls, tz=None):
                return utc.astimezone(tz) if tz else utc.replace(tzinfo=None)

        class RunnerDate(dt.date):
            @classmethod
            def today(cls):
                return utc.date()

        html = '<script id="__NEXT_DATA__">' + json.dumps({"props": {"pageProps": props}}) + '</script>'

        def read(_feed):
            nonlocal utc
            if after_fetch:
                utc = dt.datetime.fromisoformat(after_fetch)
            return html

        with patch.multiple(common, ROOT=self.root, OUT=self.out, dt=SimpleNamespace(datetime=Clock), PROBLEMS=[]), \
                patch.multiple(made, MANUAL=self.root, OUT=self.out, dt=SimpleNamespace(date=RunnerDate, datetime=Clock)), \
                patch.object(made, "get", side_effect=read):
            made.main()
        return json.loads(self.path.read_text())["makers"][0]

    def test_runner_midnight_is_not_midnight_at_the_stage(self):
        rows = [show("2026-12-31T20:00:00Z", "2026-12-31T22:00:00Z")]
        maker = self.refresh({"bookingsJsonLdString": json.dumps(rows)})
        self.assertEqual(maker["events_read"], "2026-12-31")
        self.assertEqual([e["start"] for e in maker["events"]], ["2026-12-31T20:00"])

    def test_a_show_crossing_the_year_is_kept_through_its_end_day(self):
        rows = [show("2026-12-31T20:00:00Z", "2027-01-01T01:00:00Z"),
                show("2026-12-31T19:00:00Z", "2026-12-31T22:00:00Z", "Earlier"),
                dict(show("2027-01-01T17:00:00Z", "2027-01-01T18:00:00Z"), eventStatus="EventCancelled")]
        maker = self.refresh({"bookingsJsonLdString": json.dumps(rows)}, "2027-01-01T05:15:00+00:00")
        self.assertEqual(maker["events_read"], "2027-01-01")
        self.assertEqual([(e["name"], e["end"]) for e in maker["events"]], [("Concert", "2027-01-01T01:00")])

    def test_missing_or_unreadable_bookings_do_not_relabel_the_previous_list(self):
        for props in ({}, {"bookingsJsonLdString": None}, {"bookingsJsonLdString": ""},
                      {"bookingsJsonLdString": "{}"}, {"bookingsJsonLdString": "not JSON"},
                      {"bookingsJsonLdString": "[{}]"}, {"bookingsJsonLdString": '[{"@type":"MusicEvent"}]'}):
            with self.subTest(props=props):
                self.path.write_text(json.dumps({"makers": [self.saved]}))
                maker = self.refresh(props)
                self.assertEqual(maker["events"], self.saved["events"])
                self.assertEqual(maker["events_read"], self.saved["events_read"])

    def test_incomplete_rows_do_not_block_valid_neighbors(self):
        rows = [{}, show("unknown", None), {"@type": "MusicEvent"},
                dict(show("2027-01-03T19:00:00Z", None), eventStatus=None)]
        maker = self.refresh({"bookingsJsonLdString": json.dumps(rows)})
        self.assertEqual([(e["name"], e["start"]) for e in maker["events"]], [("Concert", "2027-01-03T19:00")])

    def test_full_music_type_and_multiple_types_do_not_turn_shows_into_an_empty_calendar(self):
        for event_type in ("https://schema.org/MusicEvent", "http://schema.org/MusicEvent",
                           ["Event", "MusicEvent"], ["https://schema.org/MusicEvent", "Event"]):
            with self.subTest(event_type=event_type):
                row = show("2027-01-03T19:30:00Z", None)
                row["@type"] = event_type
                maker = self.refresh({"bookingsJsonLdString": json.dumps([row])})
                self.assertEqual([e["start"] for e in maker["events"]], ["2027-01-03T19:30"])
                self.assertEqual(maker["events_read"], "2026-12-31")

    def test_unreadable_type_does_not_clear_saved_music_but_known_non_music_can(self):
        for event_type in (17, {"name": "MusicEvent"}, [None], ["  "], "  "):
            with self.subTest(event_type=event_type):
                self.path.write_text(json.dumps({"makers": [self.saved]}))
                maker = self.refresh({"bookingsJsonLdString": json.dumps([{"@type": event_type}])})
                self.assertEqual(maker["events"], self.saved["events"])
                self.assertEqual(maker["events_read"], self.saved["events_read"])
        maker = self.refresh({"bookingsJsonLdString": json.dumps([{"@type": ["Event", "TheaterEvent"]}])})
        self.assertEqual(maker["events"], [])
        self.assertEqual(maker["events_read"], "2026-12-31")

    def test_a_read_crossing_local_midnight_uses_the_completion_day_for_stamp_and_cutoff(self):
        rows = [show("2026-12-31T19:00:00Z", "2026-12-31T21:00:00Z"),
                show("2026-12-31T21:00:00Z", "2027-01-01T01:00:00Z", "Overnight")]
        maker = self.refresh({"bookingsJsonLdString": json.dumps(rows)},
                             instant="2027-01-01T04:59:59+00:00", after_fetch="2027-01-01T05:00:01+00:00")
        self.assertEqual(maker["events_read"], "2027-01-01")
        self.assertEqual([e["name"] for e in maker["events"]], ["Overnight"])

    def test_partial_calendar_keeps_unrelated_saved_shows_and_respects_current_slots(self):
        old = dict(self.saved, events=self.saved["events"] + [
            {"name": "Retired", "start": "2027-01-02T19:00"},
            {"name": "New act", "start": "2027-01-03T19:00", "end": "2027-01-03T21:00"},
            {"name": "Already ended", "start": "2026-12-29T21:00"}])
        self.path.write_text(json.dumps({"makers": [old]}))
        row = show("2027-01-03T19:00:00Z", None, "New act")
        canceled = dict(show("2027-01-02T19:00:00Z", None, "Retired"), eventStatus="EventCancelled")
        for rows in ([{}, row, canceled], [canceled, row, {}]):
            maker = self.refresh({"bookingsJsonLdString": json.dumps(rows)})
            self.assertEqual([e["name"] for e in maker["events"]], ["New act", "Earlier listing"])
            self.assertIsNone(maker["events"][0]["end"])
            self.assertEqual(maker["events_read"], self.saved["events_read"])
        complete = self.refresh({"bookingsJsonLdString": json.dumps([row])})
        self.assertEqual([e["name"] for e in complete["events"]], ["New act"])
        self.assertEqual(complete["events_read"], "2026-12-31")

    def test_canceled_set_stays_removed_even_when_the_other_item_is_unreadable(self):
        self.path.write_text(json.dumps({"makers": [self.saved]}))
        canceled = dict(show("2027-01-04T20:00:00Z", None, "Earlier listing"),
                        eventStatus="https://schema.org/EventCancelled")
        maker = self.refresh({"bookingsJsonLdString": json.dumps([{}, canceled])})
        self.assertEqual(maker["events"], [])
        self.assertEqual(maker["events_read"], self.saved["events_read"])

    def test_two_bookings_can_share_a_stage_time_and_only_one_can_be_canceled(self):
        # e.g. a game screening and music for the same evening
        start = "2027-01-03T19:00"
        saved = [{"name": name, "start": start} for name in ("Music", "Game screening")]
        self.path.write_text(json.dumps({"makers": [dict(self.saved, events=saved)]}))
        rows = [dict(show(start, None, "Music"), eventStatus="EventCancelled"), {}]
        maker = self.refresh({"bookingsJsonLdString": json.dumps(rows)})
        self.assertEqual([e["name"] for e in maker["events"]], ["Game screening"])

    def test_explicit_reschedule_replaces_its_prior_occurrence_but_not_next_week(self):
        previous = self.saved["events"] + [{"name": "Earlier listing", "start": "2027-01-11T20:00"}]
        self.path.write_text(json.dumps({"makers": [dict(self.saved, events=previous)]}))
        moved = dict(show("2027-01-05T18:00:00Z", None, "Earlier listing"),
                     eventStatus="EventRescheduled", previousStartDate="2027-01-04T20:00:00Z")
        maker = self.refresh({"bookingsJsonLdString": json.dumps([moved, {}])})
        self.assertEqual([e["start"] for e in maker["events"]], ["2027-01-05T18:00", "2027-01-11T20:00"])

    def test_fresh_bookings_have_priority_when_there_is_no_room_for_uncertain_ones(self):
        self.path.write_text(json.dumps({"makers": [self.saved]}))
        rows = [{}, show("2027-01-07T19:00:00Z", None)]
        with patch.object(made, "KEEP", 1):
            maker = self.refresh({"bookingsJsonLdString": json.dumps(rows)})
        self.assertEqual([e["start"] for e in maker["events"]], ["2027-01-07T19:00"])

    def test_explicit_empty_calendar_clears_previous_list(self):
        self.path.write_text(json.dumps({"makers": [self.saved]}))
        maker = self.refresh({"bookingsJsonLdString": "[]"})
        self.assertEqual(maker["events"], [])
        self.assertEqual(maker["events_read"], "2026-12-31")


if __name__ == "__main__":
    unittest.main()
