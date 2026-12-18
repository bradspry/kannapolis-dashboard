"""NC Music Hall of Fame inductees: a count that's an exact multiple of 25 ends the list instead of failing. Offline."""
import io
import json
import re
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_ncmhof  # noqa: E402
import common  # noqa: E402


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

    def test_empty_or_missing_portfolio_is_not_a_verified_roster(self):
        for page in ([], {}, [None], [{"slug": ""}], [{"slug": "a"}, {"slug": "a"}]):
            with self.subTest(page=page), patch.object(build_ncmhof, "get_json", return_value=page):
                with self.assertRaises(ValueError):
                    build_ncmhof.inductees()

    def test_overlapping_pages_do_not_publish_duplicate_inductees(self):
        page = [{"slug": f"p{n}"} for n in range(25)]
        with patch.object(build_ncmhof, "get_json", side_effect=[page, page, []]) as read:
            with self.assertRaisesRegex(ValueError, "repeated"):
                build_ncmhof.inductees()
        self.assertEqual(read.call_count, 2)

    def test_a_non_pagination_error_is_not_the_end_of_the_portfolio(self):
        page = [{"slug": f"p{n}"} for n in range(25)]
        for body in (b'{"code":"rest_invalid_param"}', b"Bad request", b""):
            error = urllib.error.HTTPError("https://example.org/portfolio", 400, "Bad Request", {}, io.BytesIO(body))
            with self.subTest(body=body), patch.object(build_ncmhof, "get_json", side_effect=[page, error]):
                with self.assertRaises(urllib.error.HTTPError):
                    build_ncmhof.inductees()

    def test_a_sequence_of_distinct_full_pages_is_bounded(self):
        def full(n):
            return [{"slug": f"p{n}-{i}"} for i in range(25)]

        with patch.object(build_ncmhof, "MAX_PORTFOLIO_PAGES", 2), \
                patch.object(build_ncmhof, "get_json", side_effect=[full(1), full(2), []]) as read:
            with self.assertRaisesRegex(ValueError, "limit"):
                build_ncmhof.inductees()
        self.assertEqual(read.call_count, 2)

    def test_manual_additions_do_not_mask_a_missing_directory_and_other_sections_can_refresh(self):
        announced = {"name": "New inductee", "year": 2027, "url": "https://example.org/new", "places": []}
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            out = root / "generated"
            out.mkdir()
            (root / "ncmhof.json").write_text(json.dumps({"home": {}, "announced": [announced]}))
            old = [{"name": "Returning inductee", "slug": "earlier"}, announced]
            previous = {"inductees": old, "events": [{"title": "Prior event"}]}
            path = out / "ncmhof.json"
            path.write_text(json.dumps(previous))
            latest = [{"title": "New event"}]
            with patch.multiple(build_ncmhof, MANUAL=root, OUT=out, years=lambda: {}, get_json=lambda _: [],
                                photos=lambda _: {}, songs=lambda *_: None, events=lambda: latest, news=lambda: []), \
                    patch.multiple(common, ROOT=root, OUT=out, PROBLEMS=[]):
                build_ncmhof.main()
                warnings = list(common.PROBLEMS)
            result = json.loads(path.read_text())
            self.assertEqual(result["inductees"], old)
            self.assertEqual(result["events"], latest)
            self.assertTrue(any("inductees" in line for line in warnings))

    def test_first_page_error_still_fails(self):
        def get(url, tries=3):
            raise urllib.error.HTTPError(url, 400, "Bad Request", {}, io.BytesIO(b""))
        build_ncmhof.get = get
        with self.assertRaises(urllib.error.HTTPError):
            build_ncmhof.inductees()


if __name__ == "__main__":
    unittest.main()
