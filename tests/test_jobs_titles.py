"""Job titles that a scraper hands back as raw HTML text ("Health &amp; Safety") are decoded once at harvest,
so the Jobs tab shows "&" and jobs.rss escapes it exactly once. Offline: a stand-in scraper, no network."""
import json
import sys
import tempfile
import types
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_jobs  # noqa: E402
import build_site  # noqa: E402

URL = "https://jobs.example.com/job/123?src=a&amp;lang=en"


class FakeScraper:
    def fetch(self, _query):
        return [types.SimpleNamespace(title="Environmental Health &amp; Safety Intern - Summer 2027", location="Kannapolis,&#32;NC",
                                      url=URL, department="EH&amp;S"),
                types.SimpleNamespace(title="Plain  Title", location="Concord, NC", url="https://jobs.example.com/job/124")]


class JobTitleEntitiesTest(unittest.TestCase):
    def setUp(self):
        pkg, mod = types.ModuleType("scrapers"), types.ModuleType("scrapers.fake_corning")
        pkg.__path__ = []
        mod.Fake = FakeScraper
        mods = patch.dict(sys.modules, {"scrapers": pkg, "scrapers.fake_corning": mod})
        mods.start()
        self.addCleanup(mods.stop)

    def test_harvest_decodes_text_but_keeps_the_url(self):
        jobs = build_jobs.harvest("fake_corning.Fake")
        self.assertEqual(jobs[0]["title"], "Environmental Health & Safety Intern - Summer 2027")
        self.assertEqual(jobs[0]["location"], "Kannapolis, NC")
        self.assertEqual(jobs[0]["department"], "EH&S")
        self.assertEqual(jobs[0]["url"], URL)  # first_seen is keyed by URL: unchanged, so nothing looks new again
        self.assertEqual(jobs[1]["title"], "Plain Title")

    def test_jobs_rss_escapes_the_title_once(self):
        jobs = build_jobs.harvest("fake_corning.Fake")
        with tempfile.TemporaryDirectory() as tmp:
            out, dist = Path(tmp) / "generated", Path(tmp) / "dist"
            out.mkdir()
            dist.mkdir()
            (out / "jobs.json").write_text(json.dumps({"tracking_since": "2026-12-01", "sectors": {},
                                                       "employers": [{"name": "Corning", "slug": "corning", "jobs": jobs}]}))
            with patch.multiple(build_site, OUT=out, DIST=dist):
                build_site.jobs_rss()
            raw = (dist / "jobs.rss").read_text()
        self.assertIn("<title>Environmental Health &amp; Safety Intern", raw)
        self.assertNotIn("&amp;amp; Safety", raw)
        titles = [t.text for t in ET.fromstring(raw).iter("title")]
        self.assertIn("Environmental Health & Safety Intern - Summer 2027 — Corning", titles)


if __name__ == "__main__":
    unittest.main()
