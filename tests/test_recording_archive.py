"""Saved council recording links during an incomplete archive lookup. No external requests."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_meetings as city  # noqa: E402
import build_videos as recordings  # noqa: E402

TODAY = dt.date(2026, 12, 14)
ARCHIVE = dt.date(2026, 9, 7)
OLD = [{"section": "Previous item"}]
NEW = [{"section": "New item"}]


class RunnerDate(dt.date):
    @classmethod
    def today(cls):
        return TODAY + dt.timedelta(days=1)  # evening in NC; already tomorrow in UTC


def collect(when=ARCHIVE, previous=ARCHIVE, page=None, calendar=None):
    feed = f"""<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015">
        <entry><yt:videoId>example</yt:videoId><title>City Council - {when:%B %d, %Y}</title></entry></feed>""".encode()
    old = {"id": "example", "date": previous.isoformat(), "start": previous.isoformat() + "T14:30",
           "agenda": "agenda", "minutes": "minutes", "meeting_url": "meeting", "agenda_items": OLD}
    clock = SimpleNamespace(date=RunnerDate, datetime=dt.datetime, timedelta=dt.timedelta)
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "videos.json").write_text(json.dumps({"videos": [old]}))
        def get(path, params):
            return {"value": []} if params["$skip"] else page

        with (patch.multiple(city, get=get, kannapolis_today=lambda: TODAY, agenda_items=lambda _: NEW),
              patch.multiple(recordings, OUT=folder, get=lambda _: feed, dt=clock, council_meetings=lambda: calendar or {}),
              patch.object(recordings, "write_json") as save):
            recordings.main()
            return save.call_args.args[1]["videos"][0]


class RecordingArchiveTest(unittest.TestCase):
    def test_failed_lookup_preserves_synced_metadata_only_for_same_archived_recording(self):
        record = collect(page={})
        self.assertEqual(record["start"], "2026-09-07T14:30")
        self.assertEqual((record["agenda"], record["minutes"], record["meeting_url"]), ("agenda", "minutes", "meeting"))
        self.assertEqual(record["agenda_items"], OLD)

    def test_matching_new_archive_entry_wins_over_saved_metadata(self):
        event = {"id": 22, "eventName": "City Council", "startDateTime": "2026-09-07T16:00:00Z",
                 "publishedFiles": [{"fileId": 5, "type": "Agenda"}]}
        record = collect(page={"value": [event]})
        self.assertEqual(record["start"], "2026-09-07T16:00")
        self.assertEqual(record["agenda"], city.file_url(5))
        self.assertEqual(record["agenda_items"], NEW)

    def test_reused_recording_id_cannot_carry_another_meetings_agenda(self):
        record = collect(previous=ARCHIVE - dt.timedelta(days=1))
        self.assertIsNone(record["agenda"])
        self.assertFalse(record.get("agenda_items"))

    def test_authoritative_absence_does_not_restore_links(self):
        record = collect(page={"value": []})
        self.assertIsNone(record["agenda"])
        self.assertIsNone(record["meeting_url"])
        self.assertFalse(record.get("agenda_items"))

    def test_nearby_unmatched_calendar_entry_does_not_gain_archived_metadata(self):
        when = TODAY - dt.timedelta(days=1)
        record = collect(when, when)
        self.assertIsNone(record["agenda"])
        self.assertIsNone(record["minutes"])

    def test_refresh_tonights_agenda_even_after_utc_midnight(self):
        current = {TODAY.isoformat(): {"id": 19, "start": "2026-12-14T18:00", "agenda": {"url": "agenda"}}}
        record = collect(TODAY, TODAY, calendar=current)
        self.assertEqual(record["agenda_items"], NEW)
