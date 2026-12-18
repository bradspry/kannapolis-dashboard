"""Area news pictures: a WordPress lookup that couldn't ask is asked again next run, not remembered as "no picture".
Fake sites only, no network."""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_alerts as alerts
import common


def site(responses):
    """fetch() for a fake web: the first matching prefix answers (bytes, a list/dict to send as JSON, or an exception)."""
    calls = []

    def fetch(url, retries=3):
        calls.append(url)
        for prefix, answer in responses.items():
            if url.startswith(prefix):
                if isinstance(answer, Exception):
                    raise answer
                return answer if isinstance(answer, bytes) else json.dumps(answer).encode()
        raise AssertionError(f"unexpected request {url}")
    return fetch, calls


class FakeThumbs:
    def __init__(self, *a, **k):
        pass

    def get(self, url):
        return url

    def prune(self):
        pass


class PictureLookupTest(unittest.TestCase):
    URL = "https://www.salisburypost.com/2026/12/15/kannapolis-appoints-beard-as-fire-chief/"

    def setUp(self):
        for target in (patch.object(alerts, "Thumbs", FakeThumbs), patch.object(common, "PROBLEMS", [])):
            target.start()
            self.addCleanup(target.stop)

    def story(self):
        return {"title": "Kannapolis appoints Beard as fire chief", "links": [{"outlet": "Salisbury Post", "url": self.URL}]}

    def test_a_lookup_that_couldnt_ask_is_asked_again(self):
        s = self.story()
        fetch, _ = site({"https://www.salisburypost.com/": RuntimeError("timed out")})
        with patch.object(alerts, "fetch", fetch):
            alerts.add_pictures([s])
        self.assertNotIn("image_checked", s)
        self.assertTrue(any("couldn't look up the outlet's picture for 1 stories" in p for p in common.PROBLEMS))
        pic = [{"link": self.URL, "_embedded": {"wp:featuredmedia": [{"source_url": "https://www.salisburypost.com/beard.jpg"}]}}]
        fetch, _ = site({"https://www.salisburypost.com/": pic})
        with patch.object(alerts, "fetch", fetch):
            alerts.add_pictures([s])
        self.assertEqual((s["image"], s["image_from"]), ("https://www.salisburypost.com/beard.jpg", "Salisbury Post"))

    def test_a_story_without_a_picture_is_asked_once(self):
        s = self.story()
        fetch, _ = site({"https://www.salisburypost.com/": [{"link": self.URL}]})
        with patch.object(alerts, "fetch", fetch):
            alerts.add_pictures([s])
        self.assertTrue(s["image_checked"])
        self.assertEqual(common.PROBLEMS, [])


if __name__ == "__main__":
    unittest.main()
