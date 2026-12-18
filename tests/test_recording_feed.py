"""Council playlist data quality. All source inputs are local fixtures."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_videos as videos  # noqa: E402


def entry(key, day, views):
    return f"""<entry><title>Council meeting {day}</title>
        <yt:videoId>{key}</yt:videoId><media:group><media:community>
        <media:statistics views="{views}"/></media:community></media:group></entry>"""


VALID = entry("current", "December 14 , 2026", "83")


def read(*entries):
    feed = (f'<feed xmlns="{videos.NS["a"]}" xmlns:yt="{videos.NS["yt"]}" '
            f'xmlns:media="{videos.NS["media"]}">{"".join(entries)}</feed>')
    with tempfile.TemporaryDirectory() as folder, patch.object(videos, "OUT", Path(folder)), \
            patch.object(videos, "get", return_value=feed.encode()), \
            patch.object(videos, "older_council_meetings", return_value={}), \
            patch.object(videos, "write_json") as save:
        videos.main()
        save.assert_called_once()
        filename, result = save.call_args.args
        assert filename == "videos.json"
        return [(v["id"], v["date"], v["views"]) for v in result["videos"]]


class RecordingFeedTests(unittest.TestCase):
    def test_impossible_date_does_not_block_real_meetings(self):
        typo = entry("typo", "February 29, 2026", "8")
        leap = entry("leap", "February 29, 2024", "150")
        self.assertEqual(read(typo, leap, VALID), [
            ("current", "2026-12-14", 83), ("leap", "2024-02-29", 150)])

    def test_bad_optional_counter_keeps_recording_and_its_neighbor(self):
        for views in ("unavailable", "-4", ""):
            with self.subTest(views=views):
                record = entry("previous", "December 7, 2026", views)
                self.assertEqual(read(VALID, record), [
                    ("current", "2026-12-14", 83), ("previous", "2026-12-07", 0)])

    def test_no_usable_date_still_rejects_the_refresh(self):
        with self.assertRaisesRegex(RuntimeError, "no dated videos"):
            read(entry("typo", "April 31, 2026", "3"))
