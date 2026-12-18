"""share_cards.keep_published brings back only pictures named as this site names them, inside dist/share/. Offline:
the live site is a stub."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import share_cards  # noqa: E402

TODAY = dt.date(2026, 12, 16)
BASE = "https://example.test/"


class Reply:
    def __init__(self, body: bytes):
        self.body = body

    def read(self):
        return self.body


def site(listed):
    def urlopen(req, timeout=None):
        url = req.full_url
        if url == f"{BASE}share/published.json":
            return Reply(json.dumps(listed).encode())
        return Reply(b"picture from " + url.encode())
    return urlopen


class KeepPublishedTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.dist = self.root / "dist"
        (self.dist / "share").mkdir(parents=True)
        (self.root / "etl").mkdir()
        (self.root / "etl" / "x.py").write_text("original\n")

    def run_keep(self, listed):
        with patch("urllib.request.urlopen", site(listed)), patch.object(share_cards, "log"):
            share_cards.keep_published(self.dist, BASE, TODAY)

    def test_dot_dot_entries_are_not_written(self):
        good = ["share/gas-2026-12-15-2.60.png", "share/w/weather-2026-12-15.jpg", "share/t/news-2026-12-15.jpg"]
        self.run_keep(good + ["share/w/2026-12-16/../../../../etl/x.py", "share/t/2026-12-16/../../../index.html"])
        self.assertEqual((self.root / "etl" / "x.py").read_text(), "original\n")
        self.assertFalse((self.dist / "index.html").exists())
        self.assertEqual(sorted(str(f.relative_to(self.dist)) for f in self.dist.rglob("*") if f.is_file()), sorted(good + ["share/published.json"]))
        for p in good:
            self.assertEqual((self.dist / p).read_bytes(), f"picture from {BASE}{p}".encode())
        self.assertEqual(json.loads((self.dist / "share" / "published.json").read_text()), sorted(good))

    def test_entries_that_are_not_text_are_skipped(self):
        self.run_keep([5, None, {"a": 1}, "share/w/weather-2026-12-15.jpg"])
        self.assertTrue((self.dist / "share/w/weather-2026-12-15.jpg").is_file())


if __name__ == "__main__":
    unittest.main()
