"""NC Music Hall of Fame inductees: a count that's an exact multiple of 25 ends the list instead of failing. Offline."""
import io
import json
import re
import sys
import unittest
import urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_ncmhof  # noqa: E402


class NcmhofPagingTest(unittest.TestCase):
    def setUp(self):
        self.saved = build_ncmhof.get, build_ncmhof.time.sleep
        build_ncmhof.time.sleep = lambda s: None

    def tearDown(self):
        build_ncmhof.get, build_ncmhof.time.sleep = self.saved

    def serve(self, total):
        def get(url, tries=3):
            page = int(re.search(r"&page=(\d+)", url).group(1))
            if (page - 1) * 25 >= total and page > 1:  # what WordPress answers past the last page
                raise urllib.error.HTTPError(url, 400, "Bad Request", {}, io.BytesIO(b'{"code":"rest_post_invalid_page_number"}'))
            return json.dumps([{"slug": f"p{n}"} for n in range((page - 1) * 25, min(page * 25, total))])
        build_ncmhof.get = get

    def test_exact_multiple_of_25(self):
        self.serve(150)
        self.assertEqual(len(build_ncmhof.inductees()), 150)

    def test_partial_last_page(self):
        self.serve(126)
        self.assertEqual(len(build_ncmhof.inductees()), 126)

    def test_first_page_error_still_fails(self):
        def get(url, tries=3):
            raise urllib.error.HTTPError(url, 400, "Bad Request", {}, io.BytesIO(b""))
        build_ncmhof.get = get
        with self.assertRaises(urllib.error.HTTPError):
            build_ncmhof.inductees()


if __name__ == "__main__":
    unittest.main()
