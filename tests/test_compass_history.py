"""Replay saved Compass posts against partial RSS responses, without network calls."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_compass as compass
import common

TODAY = dt.date(2026, 12, 16)


class Clock(dt.datetime):
    @classmethod
    def now(cls, tz=None):
        instant = cls(2026, 12, 16, 23, tzinfo=dt.timezone.utc)
        return instant.astimezone(tz) if tz else instant.replace(tzinfo=None)


def item(title, hour, *, path="concert", day=16):
    date = dt.datetime(2026, 12, day, hour, tzinfo=dt.timezone.utc)
    return (f"<item><title>{title}</title><link>https://example.org/{path}</link>"
            f"<pubDate>{date:%a, %d %b %Y %H:%M:%S} GMT</pubDate></item>")


class CompassHistory(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = self.root / "generated"
        self.out.mkdir()
        self.file = self.out / "compass.json"
        timer = SimpleNamespace(datetime=Clock, timedelta=dt.timedelta, timezone=dt.timezone)
        # kannapolis_today() comes from #7; until that is merged, write_json uses the runner's date.
        today = {"kannapolis_today": lambda: TODAY} if hasattr(common, "kannapolis_today") else {}
        for guard in (patch.multiple(common, ROOT=self.root, OUT=self.out, **today),
                      patch.multiple(compass, MANUAL=self.root, OUT=self.out, dt=timer)):
            guard.start()
            self.addCleanup(guard.stop)

    def refresh(self, *items, hide=()):
        metadata = {"feed": "https://example.org/feed", "hide": [{"url": u} for u in hide]}
        (self.root / "compass.json").write_text(json.dumps(metadata))
        feed = ("<rss><channel>" + "".join(items) + "</channel></rss>").encode()
        with patch.object(compass, "fetch", return_value=feed):
            compass.main()
        return [p["title"] for p in json.loads(self.file.read_text())["posts"]]

    def test_unreadable_saved_post_does_not_stop_valid_and_fresh_siblings(self):
        self.refresh(item("Stored", 16))
        stored = json.loads(self.file.read_text())["posts"][0]
        for damaged in (None, {}, dict(stored, date="2026-12-44"), dict(stored, date=None),
                        dict(stored, title=None), dict(stored, url=None)):
            with self.subTest(damaged=damaged):
                self.file.write_text(json.dumps({"posts": [damaged, stored]}))
                with patch.object(compass, "log") as log:
                    self.assertEqual(self.refresh(item("Current", 19, path="other")), ["Current", "Stored"])
                    self.assertTrue(any(common.PROBLEM_RE.search(c.args[0]) for c in log.call_args_list))

    def test_invalid_existing_archive_is_not_replaced_with_an_empty_result(self):
        for invalid in ({"posts": [None]}, {"posts": [{}]}, {}):
            with self.subTest(invalid=invalid):
                self.file.write_text(json.dumps(invalid))
                before = self.file.read_bytes()
                with patch.object(compass, "Thumbs") as thumbs:
                    with self.assertRaises((RuntimeError, ValueError)):
                        self.refresh()
                    thumbs.assert_not_called()
                self.assertEqual(self.file.read_bytes(), before)

    def test_missing_optional_locality_and_summary_can_be_recovered(self):
        self.refresh(item("Kannapolis news", 16))
        saved = json.loads(self.file.read_text())
        del saved["posts"][0]["kannapolis"]
        saved["posts"][0]["subtitle"] = None
        self.file.write_text(json.dumps(saved))
        self.assertEqual(self.refresh(), ["Kannapolis news"])
        restored = json.loads(self.file.read_text())["posts"][0]
        self.assertTrue(restored["kannapolis"])
        self.assertEqual(restored["subtitle"], "")

    def test_a_revision_timestamp_on_a_different_day_cannot_block_a_correction(self):
        self.refresh(item("First", 16))
        saved = json.loads(self.file.read_text())
        saved["posts"][0]["source_time"] += 86400
        self.file.write_text(json.dumps(saved))
        self.assertEqual(self.refresh(item("Revised", 19)), ["Revised"])

    def test_an_earlier_response_cannot_undo_a_later_announcement(self):
        self.refresh(item("New date", 19))
        original = self.file.read_bytes()
        for old in (item("Old date", 16), item("Last day", 22, day=15)):
            with self.subTest(old=old):
                self.assertEqual(self.refresh(old), ["New date"])
                self.assertEqual(self.file.read_bytes(), original)
        self.assertEqual(self.refresh(item("Revised again", 21)), ["Revised again"])

    def test_partial_same_day_feeds_do_not_reorder_the_saved_posts(self):
        for hour in (16, 19):
            with self.subTest(hour=hour):
                oldest = item("Morning", hour, path="a")
                newest = item("Evening", 19, path="b")
                self.assertEqual(self.refresh(newest, oldest), ["Evening", "Morning"])
                full = self.file.read_bytes()
                self.assertEqual(self.refresh(oldest), ["Evening", "Morning"])
                self.assertEqual(self.file.read_bytes(), full)
                self.file.write_text('{"posts": []}')

    def test_a_legacy_day_is_evidence_against_an_older_day_not_a_same_day_edit(self):
        self.refresh(item("Stored", 19))
        old = json.loads(self.file.read_text())
        old["posts"][0].pop("source_time", None)
        self.file.write_text(json.dumps(old))
        self.assertEqual(self.refresh(item("Stale", 21, day=15)), ["Stored"])
        self.assertEqual(self.refresh(item("Adjusted", 16)), ["Adjusted"])

    def test_same_timestamp_corrections_and_manual_removal_are_respected(self):
        separate = item("Other", 14, path="other")
        self.refresh(item("Old spelling", 16), separate)
        self.assertEqual(self.refresh(item("New spelling", 16)), ["New spelling", "Other"])
        self.assertEqual(self.refresh(separate, hide=["https://example.org/concert"]), ["Other"])


if __name__ == "__main__":
    unittest.main()
