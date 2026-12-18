"""jobs.rss names the number of employers with openings, the ones the Jobs tab shows a window for (main.js hides
employers with none), not every employer tracked. Offline."""
import json
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_site  # noqa: E402

JOB = {"title": "Lab Technician", "url": "https://jobs.example.com/1", "location": "Kannapolis, NC", "first_seen": "2026-12-15"}
EMPLOYERS = [{"name": "Has openings", "slug": "a", "jobs": [JOB]}, {"name": "Also has openings", "slug": "b", "jobs": [dict(JOB, url="https://jobs.example.com/2")]},
             {"name": "None today", "slug": "c", "jobs": []}, {"name": "Never read", "slug": "d"}]


class JobsEmployerCountTest(unittest.TestCase):
    def test_rss_counts_employers_with_openings(self):
        with tempfile.TemporaryDirectory() as tmp:
            out, dist = Path(tmp) / "generated", Path(tmp) / "dist"
            out.mkdir()
            dist.mkdir()
            (out / "jobs.json").write_text(json.dumps({"tracking_since": "2026-12-01", "sectors": {}, "employers": EMPLOYERS}))
            with patch.multiple(build_site, OUT=out, DIST=dist):
                build_site.jobs_rss()
            desc = ET.fromstring((dist / "jobs.rss").read_text()).find("channel/description").text
        self.assertTrue(desc.startswith("Job openings at 2 Kannapolis-area employers"), desc)


if __name__ == "__main__":
    unittest.main()
