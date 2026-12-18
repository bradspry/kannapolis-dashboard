"""The county schedule, agendas, recordings and minutes are independent sources."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_commissioners as county  # noqa: E402
from common import PROBLEM_RE  # noqa: E402

PAST = "2026-12-21"
FUTURE = "2027-01-04"
DAY = dt.date(2026, 12, 22)
SCHEDULE = [{"date": PAST, "time": "18:00", "kind": "Regular Meeting"},
            {"date": FUTURE, "time": "17:30", "kind": "Work Session", "room": "Room B"}]
SAVED = [{"date": PAST, "agenda": "first packet", "agenda_cover": "first cover", "minutes": "prior minutes",
          "video": {"id": "previous"}}, {"date": "2025-01-13", "agenda": "obsolete", "minutes": "obsolete"},
         {"date": "2027-01-18", "time": "18:00", "agenda": "withdrawn from the schedule"}]
PACKETS = {PAST: {"kind": "Regular Meeting", "full": "corrected packet", "cover": "updated cover"},
           FUTURE: {"kind": "Work Session", "full": "new packet"}}
CLIPS = {PAST: {"id": "current"}}
NOTES = {PAST: "approved minutes"}


def build(*, schedule=SCHEDULE, saved=SAVED, packets=PACKETS, clips=CLIPS, notes=NOTES):
    with tempfile.TemporaryDirectory() as tmp:
        manual, out = Path(tmp) / "input", Path(tmp) / "output"
        manual.mkdir()
        out.mkdir()
        (manual / "commissioners.json").write_text(json.dumps(
            {"channel": "https://example.org", "channel_id": "fixture", "schedule": schedule}))
        if saved is not None:
            (out / "commissioners.json").write_text(json.dumps({"meetings": saved}))
        logs = []

        def read(data):
            def inner(*_):
                if isinstance(data, Exception):
                    raise data
                return data
            return inner

        with (patch.multiple(county, MANUAL=manual, OUT=out, kannapolis_today=lambda: DAY,
                             agendas=read(packets), minutes=read(notes), videos=read(clips), log=logs.append),
              patch.object(county, "write_json") as save):
            try:
                county.main()
            except RuntimeError:
                save.assert_not_called()
                raise
            save.assert_called_once()
            name, data = save.call_args.args
            assert name == "commissioners.json"
            return {item["date"]: item for item in data["meetings"]}, [m for m in logs if PROBLEM_RE.search(m)]


class CountyRefreshTest(unittest.TestCase):
    def test_recording_outage_still_publishes_new_packet_schedule_and_minutes(self):
        rows, warnings = build(clips=TimeoutError())
        self.assertEqual(rows[PAST]["video"]["id"], "previous")
        self.assertEqual(rows[PAST]["minutes"], "approved minutes")
        self.assertEqual(rows[PAST]["agenda"], "corrected packet")
        self.assertEqual((rows[FUTURE]["time"], rows[FUTURE]["room"], rows[FUTURE]["agenda"]),
                         ("17:30", "Room B", "new packet"))
        self.assertTrue(any("video" in w for w in warnings))

    def test_archive_outage_does_not_keep_the_superseded_schedule(self):
        rows, warnings = build(packets=RuntimeError("archive unavailable"), notes=TimeoutError())
        self.assertEqual(set(rows), {PAST, FUTURE})
        self.assertEqual(rows[PAST]["agenda"], "first packet")
        self.assertEqual(rows[PAST]["agenda_cover"], "first cover")
        self.assertEqual(rows[PAST]["minutes"], "prior minutes")
        self.assertEqual(rows[PAST]["video"], CLIPS[PAST])
        self.assertEqual(rows[FUTURE]["time"], "17:30")
        self.assertTrue(any("agenda" in w for w in warnings))
        self.assertTrue(any("minutes" in w for w in warnings))

    def test_a_valid_empty_archive_is_not_a_transient_error(self):
        rows, warnings = build(packets={}, notes={}, clips={})
        self.assertIsNone(rows[PAST]["agenda"])
        self.assertIsNone(rows[PAST]["minutes"])
        # The channel is a rolling feed, not a complete archive.
        self.assertEqual(rows[PAST]["video"]["id"], "previous")
        self.assertEqual(warnings, [])

    def test_a_packet_is_not_the_next_years_schedule(self):
        rows, warnings = build(schedule=SCHEDULE[:1])
        self.assertEqual(rows[FUTURE]["agenda"], "new packet")
        self.assertIsNone(rows[FUTURE]["time"])
        self.assertTrue(any("schedule" in w and "needs updating" in w for w in warnings))

    def test_first_run_without_video_preserves_the_schedule(self):
        rows, warnings = build(saved=None, clips=RuntimeError("no feed"))
        self.assertEqual(rows[FUTURE]["time"], "17:30")
        self.assertIsNone(rows[PAST]["video"])
        self.assertTrue(warnings)

    def test_a_saved_future_packet_is_reused_only_for_the_same_scheduled_kind(self):
        for kind, expected in (("Work Session", "packet"), ("Regular Meeting", None)):
            with self.subTest(kind=kind):
                saved = [{"date": FUTURE, "kind": kind, "agenda": "packet", "time": "12:00"}]
                rows, _ = build(saved=saved, packets=TimeoutError())
                self.assertEqual(rows[FUTURE]["agenda"], expected)
                self.assertEqual(rows[FUTURE]["time"], "17:30")

    def test_complete_outage_does_not_relabel_the_whole_archive_as_fresh(self):
        with self.assertRaisesRegex(RuntimeError, "no readable external source"):
            build(packets=TimeoutError(), notes=TimeoutError(), clips=TimeoutError())

    def test_a_new_resolution_does_not_drop_minutes_without_packets_or_recordings(self):
        rows, _ = build(schedule=SCHEDULE[1:], packets={}, clips={}, saved=None)
        self.assertEqual(list(rows), [FUTURE, PAST])
        self.assertEqual(rows[PAST]["minutes"], "approved minutes")
        self.assertEqual(rows[PAST]["kind"], "Meeting")
        self.assertIsNone(rows[PAST]["time"])
        self.assertEqual(rows[FUTURE]["time"], "17:30")

    def test_only_reuse_archived_kind_for_the_same_minutes(self):
        saved = [{"date": PAST, "kind": "Summit", "minutes": "prior minutes", "time": "10:00"}]

        def collect(notes):
            return build(schedule=SCHEDULE[1:], packets={}, clips={}, saved=saved, notes=notes)[0]

        timed_out = collect(TimeoutError())
        self.assertEqual(timed_out[PAST]["minutes"], "prior minutes")
        self.assertEqual(timed_out[PAST]["kind"], "Summit")
        self.assertIsNone(timed_out[PAST]["time"])
        self.assertEqual(collect({PAST: "prior minutes"})[PAST]["kind"], "Summit")
        self.assertEqual(collect(NOTES)[PAST]["kind"], "Meeting")
        self.assertNotIn(PAST, collect({}))

    def test_archival_minutes_cannot_invent_upcoming_dates_or_extend_retention(self):
        first = DAY - dt.timedelta(days=county.KEEP_DAYS)
        notes = {first.isoformat(): "at cutoff", (first - dt.timedelta(days=1)).isoformat(): "too old",
                 "2026-02-30": "impossible", "2026-10-07": " ", "2026-07-01": None,
                 DAY.isoformat(): "today", "2026-12-26": "unknown", FUTURE: "not yet approved"}
        rows, _ = build(schedule=SCHEDULE[1:], packets={}, clips={}, saved=None, notes=notes)
        self.assertEqual(list(rows), [FUTURE, first.isoformat()])
        self.assertEqual(rows[first.isoformat()]["minutes"], "at cutoff")
        self.assertIsNone(rows[FUTURE]["minutes"])

    def test_today_can_still_link_minutes_on_a_known_meeting(self):
        today = DAY.isoformat()
        rows, _ = build(schedule=[{"date": today}], packets={}, clips={}, saved=None, notes={today: "today"})
        self.assertEqual(rows[today]["minutes"], "today")

    def test_empty_rss_links_do_not_turn_into_the_folder_url(self):
        def feed(folder):
            if folder == county.MINUTES_ROOT:
                return [("2026", "index?startid=42")]
            return [("BC 2026 10 07 Summit", ""), ("BC 2026 07 01 Summit", "july.pdf")]
        with patch.object(county, "rss_items", feed):
            self.assertEqual(county.minutes({2026}), {"2026-07-01": county.WL + "/july.pdf"})
