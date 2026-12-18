"""Superintendents: a district kept from the last copy (its page didn't name one today) keeps its photo; the
thumbnail clean-up doesn't delete it. Offline."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_boards  # noqa: E402
import common  # noqa: E402

PREV = {"ccs": {"name": "Dr. John Kopicki", "photo": "thumbs/supt-aaa-face.jpg"}, "rss": {"name": "Dr. Kelly W. Withers", "photo": "thumbs/supt-bbb-face.jpg"}}
FILES = ["supt-aaa.jpg", "supt-aaa-face.jpg", "supt-bbb.jpg", "supt-bbb-face.jpg", "supt-old-face.jpg"]


def rss_only(th):  # what superintendents() returns when CCS's page doesn't name one
    th.used.update({"supt-bbb.jpg", "supt-bbb-face.jpg"})
    return {"rss": PREV["rss"]}


def broken(th):
    raise RuntimeError("HTTP Error 503")


class SuperintendentPhotoTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.saved = build_boards.OUT, common.OUT, common.ROOT, build_boards.ccs, build_boards.rss, build_boards.superintendents
        build_boards.OUT = common.OUT = root  # write_json and Thumbs use common.OUT
        common.ROOT = root
        build_boards.ccs = build_boards.rss = broken  # the boards keep their last copies
        (root / "thumbs").mkdir()
        for f in FILES:
            (root / "thumbs" / f).write_bytes(b"jpg")
        (root / "superintendents.json").write_text(json.dumps(PREV))

    def tearDown(self):
        build_boards.OUT, common.OUT, common.ROOT, build_boards.ccs, build_boards.rss, build_boards.superintendents = self.saved
        self.tmp.cleanup()

    def left(self):
        return sorted(p.name for p in (common.OUT / "thumbs").iterdir())

    def test_kept_district_keeps_its_photo(self):
        build_boards.superintendents = rss_only
        build_boards.main()
        got = json.loads((common.OUT / "superintendents.json").read_text())
        self.assertEqual(got["ccs"]["photo"], "thumbs/supt-aaa-face.jpg")
        self.assertIn("supt-aaa-face.jpg", self.left())
        self.assertIn("supt-bbb-face.jpg", self.left())
        self.assertNotIn("supt-old-face.jpg", self.left())

    def test_failed_read_prunes_nothing(self):
        build_boards.superintendents = broken
        build_boards.main()
        self.assertEqual(self.left(), sorted(FILES))


if __name__ == "__main__":
    unittest.main()
