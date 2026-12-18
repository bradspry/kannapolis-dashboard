"""Offline examples of the existing newsroom matching and picture rules."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_alerts as alerts
import build_frontpage as frontpage

try:
    import numpy as np
    from PIL import Image
except ImportError:
    np = None


class StoryMatchingTest(unittest.TestCase):
    def test_new_page_or_syndication(self):
        title = "Kannapolis arts center opens winter season"
        story = {"title": title, "date": "2026-11-07",
                 "links": [{"title": title, "outlet": "WBTV", "url": "https://www.wbtv.com/news/arts/"}]}
        def matches(url, date="2026-11-08"):
            return alerts.same_story(story, {"title": title, "date": date, "url": url})

        self.assertTrue(matches("https://wbtv.com/local/arts/?source=rss"))
        self.assertFalse(matches("https://www.wbtv.com/news/arts-update/"))
        self.assertTrue(matches("https://www.wcnc.com/reports/arts/", "2026-11-10"))
        self.assertFalse(matches("https://www.wcnc.com/reports/arts/", "2026-11-11"))
        story["updated"] = "2026-11-10"
        self.assertTrue(matches("https://www.wcnc.com/reports/arts/", "2026-11-11"))

    @unittest.skipIf(np is None, "photo comparison needs NumPy and Pillow")
    def test_framed_and_unrelated_photos(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(frontpage, "OUT", Path(tmp)):
            rng = np.random.default_rng(123)
            image = rng.integers(0, 255, size=(32, 24), dtype=np.uint8)
            board = np.zeros((64, 112), dtype=np.uint8)
            board[16:48, 78:102] = image
            for name, data in (("a", image), ("b", board), ("c", 255 - image), ("d", 0 * image)):
                Image.fromarray(data).save(Path(tmp) / (name + ".png"))
            self.assertTrue(frontpage.inset("a.png", "b.png"))
            self.assertFalse(frontpage.inset("c.png", "b.png"))
            self.assertFalse(frontpage.inset("d.png", "b.png"))
            self.assertFalse(frontpage.inset("b.png", "a.png"))


if __name__ == "__main__":
    unittest.main()
