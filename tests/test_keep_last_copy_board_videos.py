"""Board recordings: when YouTube's playlist can't be read, the CCS board keeps the last list of recordings, and the
thumbnail clean-up keeps their pictures instead of deleting them. Offline."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_boards  # noqa: E402
import common  # noqa: E402

VIDEOS = [{"title": f"Board meeting {i}", "url": f"https://www.youtube.com/watch?v={i}", "thumb": f"thumbs/ccsboard-v{i}.jpg"} for i in range(8)]
FILES = ["ccsboard-member.jpg", "ccsboard-old.jpg"] + [f"ccsboard-v{i}.jpg" for i in range(6)]


def ccs_feed_down(prev, th, hand):  # ccs() when the board page reads but the YouTube playlist doesn't
    th.used.add("ccsboard-member.jpg")
    return {"id": "ccsboard", "members": [{"name": "A Member", "photo": "thumbs/ccsboard-member.jpg"}], "meetings": [], "minutes": [], "videos": prev.get("videos", [])}


def broken(*_a):
    raise RuntimeError("HTTP Error 503")


class BoardVideoThumbsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.saved = build_boards.OUT, common.OUT, common.ROOT, build_boards.ccs, build_boards.rss, build_boards.superintendents
        build_boards.OUT = common.OUT = root  # write_json and Thumbs use common.OUT
        common.ROOT = root
        build_boards.ccs, build_boards.rss, build_boards.superintendents = ccs_feed_down, broken, broken
        (root / "thumbs").mkdir()
        for f in FILES:
            (root / "thumbs" / f).write_bytes(b"jpg")
        (root / "ccsboard.json").write_text(json.dumps({"videos": VIDEOS}))

    def tearDown(self):
        build_boards.OUT, common.OUT, common.ROOT, build_boards.ccs, build_boards.rss, build_boards.superintendents = self.saved
        self.tmp.cleanup()

    def test_kept_recordings_keep_their_pictures(self):
        build_boards.main()
        got = json.loads((common.OUT / "ccsboard.json").read_text())
        left = {p.name for p in (common.OUT / "thumbs").iterdir()}
        for v in got["videos"][:6]:
            self.assertIn(v["thumb"].split("/", 1)[1], left)
        self.assertIn("ccsboard-member.jpg", left)
        self.assertNotIn("ccsboard-old.jpg", left)  # the clean-up still removes what nothing uses


if __name__ == "__main__":
    unittest.main()
