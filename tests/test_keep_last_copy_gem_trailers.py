"""The Gem's trailers: only oEmbed's "not found" answers drop a trailer, not a rate limit or a timeout. Offline."""
import io
import sys
import unittest
import urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_gem  # noqa: E402

URL = "https://www.youtube.com/watch?v=abcdefghijk"


def raising(e):
    def urlopen(req, timeout=None):
        raise e
    return urlopen


class GemTrailerTest(unittest.TestCase):
    def setUp(self):
        self.saved = build_gem.urllib.request.urlopen

    def tearDown(self):
        build_gem.urllib.request.urlopen = self.saved

    def http(self, code):
        return urllib.error.HTTPError(URL, code, "x", {}, io.BytesIO(b""))

    def test_removed_video_is_dropped(self):
        for code in (400, 401, 403, 404):
            build_gem.urllib.request.urlopen = raising(self.http(code))
            self.assertFalse(build_gem._live(URL), code)

    def test_rate_limit_server_error_and_timeout_keep_it(self):
        for e in (self.http(429), self.http(503), TimeoutError("timed out"), urllib.error.URLError("unreachable")):
            build_gem.urllib.request.urlopen = raising(e)
            self.assertTrue(build_gem._live(URL), e)


if __name__ == "__main__":
    unittest.main()
