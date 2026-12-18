"""CCM and Explore Cabarrus reads: a one-off failure is tried again, a failed Explore sitemap is reported and keeps
what's known of its pages, and a missing second sitemap is normal. Offline: urlopen and the fetch helpers are stand-ins."""
import io
import json
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_ccm as ccm  # noqa: E402
import build_explore as explore  # noqa: E402
from common import PROBLEM_RE  # noqa: E402


class Response(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def flaky(failures: int, error: Exception):
    calls = []

    def urlopen(req, timeout=None):
        calls.append(req.full_url)
        if len(calls) <= failures:
            raise error
        return Response(b"<html>ok</html>")
    return urlopen, calls


class RetryTest(unittest.TestCase):
    def test_ccm_tries_again_after_a_timeout(self):
        urlopen, calls = flaky(2, urllib.error.URLError("timed out"))
        with patch.object(ccm.urllib.request, "urlopen", urlopen), patch.object(ccm.time, "sleep"):
            self.assertEqual(ccm.get("/"), "<html>ok</html>")
        self.assertEqual(len(calls), 3)

    def test_ccm_gives_up_after_three_tries(self):
        urlopen, calls = flaky(9, urllib.error.URLError("timed out"))
        with patch.object(ccm.urllib.request, "urlopen", urlopen), patch.object(ccm.time, "sleep"), self.assertRaises(Exception):
            ccm.get("/")
        self.assertEqual(len(calls), 3)

    def test_explore_tries_again_but_not_on_404(self):
        urlopen, calls = flaky(1, urllib.error.URLError("timed out"))
        with patch.object(explore.urllib.request, "urlopen", urlopen), patch.object(explore.time, "sleep"):
            self.assertEqual(explore.get("/events-sitemap.xml"), "<html>ok</html>")
        self.assertEqual(len(calls), 2)
        urlopen, calls = flaky(9, urllib.error.HTTPError("u", 404, "Not Found", {}, None))
        with patch.object(explore.urllib.request, "urlopen", urlopen), patch.object(explore.time, "sleep"), self.assertRaises(urllib.error.HTTPError):
            explore.get("/events-sitemap2.xml")
        self.assertEqual(len(calls), 1)


A, B = "https://www.explorecabarrus.com/events/a/", "https://www.explorecabarrus.com/events/b/"


def sitemap(url):
    return f"<url><loc>{url}</loc><lastmod>2020-01-01T00:00:00+00:00</lastmod></url>"


class ExploreSitemapTest(unittest.TestCase):
    def run_main(self, sitemaps: dict) -> tuple[dict, list[str]]:
        logs, written = [], {}

        def get(path):
            v = sitemaps[path]
            if isinstance(v, Exception):
                raise v
            return v
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "explore.json").write_text(json.dumps({"events": [], "checked": {A: ["2020-01-01T00:00:00+00:00", False], B: ["2020-01-01T00:00:00+00:00", False]}}))
            with patch.object(explore, "OUT", Path(d)), patch.object(explore, "get", get), patch.object(explore, "log", logs.append), \
                    patch.object(explore, "write_json", lambda name, data: written.__setitem__(name, data)):
                explore.main()
        return written["explore.json"], logs

    def test_a_failed_sitemap_is_reported_and_keeps_its_pages(self):
        out, logs = self.run_main({"/events-sitemap.xml": RuntimeError("/events-sitemap.xml after 3 tries: HTTP Error 503"), "/events-sitemap2.xml": sitemap(B)})
        self.assertTrue(any(PROBLEM_RE.search(m) for m in logs), logs)
        self.assertEqual(set(out["checked"]), {A, B})

    def test_a_missing_second_sitemap_is_normal(self):
        out, logs = self.run_main({"/events-sitemap.xml": sitemap(A), "/events-sitemap2.xml": urllib.error.HTTPError("u", 404, "Not Found", {}, None)})
        self.assertFalse(any(PROBLEM_RE.search(m) for m in logs), logs)
        self.assertEqual(set(out["checked"]), {A})


if __name__ == "__main__":
    unittest.main()
