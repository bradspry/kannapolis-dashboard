"""A Podbean outage keeps each K-Town Connection episode's last-known audio instead of dropping every Listen button.
Offline: the YouTube and podcast feeds answer from memory."""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import common  # noqa: E402
import build_ktown  # noqa: E402

VIDEOS = [{"id": "vid86", "title": "Guest Night | EP 86", "published": "2026-12-10T12:00:00+00:00", "views": 10, "url": "u", "thumb": "t",
           "summary": None, "short": False}]
AUDIO = {"url": "https://example.invalid/ep86.mp3", "page": "https://example.invalid/ep86", "seconds": 3600}


def down(feed):
    raise RuntimeError("https://feed.podbean.com/ failed: HTTP Error 503")


class KtownKeepAudioTest(unittest.TestCase):
    def test_podcast_outage_keeps_the_last_audio(self):
        tmp = Path(tempfile.mkdtemp())
        out = tmp / "data" / "generated"
        out.mkdir(parents=True)
        (out / "ktown.json").write_text(json.dumps({"episodes": [{"ep": 86, "video": {"id": "vid86"}, "audio": AUDIO}]}))
        with mock.patch.object(common, "ROOT", tmp), mock.patch.object(common, "OUT", out), mock.patch.object(build_ktown, "OUT", out), \
                mock.patch.object(build_ktown, "videos", lambda channel: VIDEOS), mock.patch.object(build_ktown, "podcast", down), \
                contextlib.redirect_stderr(io.StringIO()):
            build_ktown.main()
        ep = json.loads((out / "ktown.json").read_text())["episodes"][0]
        self.assertEqual(ep["audio"], AUDIO)


if __name__ == "__main__":
    unittest.main()
