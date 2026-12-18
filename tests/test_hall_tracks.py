"""The Hall chooses the track, not cached metadata or response order. No media requests."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_ncmhof as hall
import common


def track(number):
    return {"trackId": number, "trackName": f"Song {number}", "artistName": "Local act",
            "previewUrl": f"https://example.org/preview/{number}"}


class HallTrackTest(unittest.TestCase):
    def test_lookup_failure_can_keep_an_unchanged_pin_but_not_a_replaced_one(self):
        people = [{"name": "Same"}, {"name": "Changed"}, {"name": "Removed"}]
        old = [{**p, "song": hall.song_of(track(i))} for i, p in enumerate(people, start=1)]
        with patch.object(hall, "itunes", side_effect=OSError("offline")), patch.object(hall, "log"):
            hall.songs(people, {"Same": 1, "Changed": 4}, old)
        self.assertEqual([p["song"] for p in people], [old[0]["song"], None, None])

    def test_no_selected_tracks_needs_no_lookup_and_preserves_no_preview(self):
        people = [{"name": "Removed"}]
        prior = [{"name": "Removed", "song": hall.song_of(track(1))}]
        with patch.object(hall, "itunes") as lookup:
            hall.songs(people, {"_note": "No selections"}, prior)
        lookup.assert_not_called()
        self.assertIsNone(people[0]["song"])

    def test_a_successful_lookup_without_a_preview_does_not_revive_an_old_one(self):
        people = [{"name": "Local act"}]
        prior = [{"name": "Local act", "song": hall.song_of(track(1))}]
        with patch.object(hall, "itunes", return_value=[{**track(1), "previewUrl": None}]), patch.object(hall, "log"):
            hall.songs(people, {"Local act": 1}, prior)
        self.assertIsNone(people[0]["song"])

    def refresh(self, pin, response, *, missing_roster=False):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            out = root / "generated"
            out.mkdir()
            manual = {"home": {}, "announced": [], "apple": {"Local act": 5},
                      "spotlight": {"name": "Local act", "song_track": pin}}
            (root / "ncmhof.json").write_text(json.dumps(manual))
            path = out / "ncmhof.json"
            saved = {"name": "Local act", "song": hall.song_of(track(1))}
            path.write_text(json.dumps({"inductees": [saved], "spotlight": saved}))
            person = {"slug": "local", "link": "https://example.org/local",
                      "title": {"rendered": "Local act"}, "content": {"rendered": ""}}

            def roster():
                if missing_roster:
                    raise OSError("offline")
                return [person]

            def lookup(params):
                if isinstance(response, Exception):
                    raise response
                return response

            with patch.multiple(hall, MANUAL=root, OUT=out, years=lambda: {}, inductees=roster, photos=lambda _: {},
                                events=lambda: [], news=lambda: [], itunes=lookup), \
                    patch.multiple(common, ROOT=root, OUT=out, PROBLEMS=[]):
                hall.main()
            return json.loads(path.read_text())

    def test_a_changed_spotlight_cannot_inherit_an_old_track_during_an_outage(self):
        self.assertIsNone(self.refresh(2, OSError("offline"))["spotlight"]["song"])
        self.assertEqual(self.refresh(1, OSError("offline"))["spotlight"]["song"], hall.song_of(track(1)))

    def test_spotlight_selects_the_requested_track_or_nothing(self):
        for rows in ([track(3), track(2)], [track(2), track(3)]):
            self.assertEqual(self.refresh(2, rows)["spotlight"]["song"], hall.song_of(track(2)))
        self.assertIsNone(self.refresh(2, [track(3)])["spotlight"]["song"])

    def test_manual_pins_still_apply_when_the_directory_itself_is_unavailable(self):
        result = self.refresh(1, [track(1)], missing_roster=True)
        self.assertEqual(result["inductees"][0]["name"], "Local act")
        self.assertIsNone(result["inductees"][0]["song"])
        self.assertEqual(result["spotlight"]["song"], hall.song_of(track(1)))


if __name__ == "__main__":
    unittest.main()
