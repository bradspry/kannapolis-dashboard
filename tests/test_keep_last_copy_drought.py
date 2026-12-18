"""Drought: abbreviated month names on the City's page, and a USDM outage that keeps the last weeks while the City's
level still updates. Offline."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_drought  # noqa: E402
import common  # noqa: E402

PAGE = """<h2>Current Drought Conditions</h2><p>The City is moving to Level 2, Mandatory Water Restrictions effective Dec. 20, 2026.</p>
<h2>Drought News</h2><p>Sept 5, 2026</p><a href="/news/ID/500/x">City Updates Restrictions</a>
<p>Nov. 3, 2026</p><a href="/news/ID/461/y">Voluntary Conservation</a><h2>What Does This Mean</h2>"""
WEEKS = [{"date": f"2026-{1 + i // 5:02d}-{1 + i % 5 * 5:02d}", "none": 100, "d0": 0, "d1": 0, "d2": 0, "d3": 0, "d4": 0} for i in range(52)]


class DroughtTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.saved = build_drought.OUT, common.OUT, common.ROOT, build_drought.get, build_drought.time.sleep
        build_drought.OUT = common.OUT = common.ROOT = Path(self.tmp.name)  # write_json writes to common.OUT
        build_drought.time.sleep = lambda s: None

    def tearDown(self):
        build_drought.OUT, common.OUT, common.ROOT, build_drought.get, build_drought.time.sleep = self.saved
        self.tmp.cleanup()

    def serve(self, usdm_down: bool):
        def get(url, accept="*/*", retries=3):
            if url == build_drought.CITY_PAGE:
                return PAGE.encode()
            if usdm_down:
                raise RuntimeError(f"{url} failed: HTTP Error 503: Service Unavailable")
            return json.dumps([{"mapDate": w["date"] + "T00:00:00", **{k: w[k] for k in ("none", "d0", "d1", "d2", "d3", "d4")}} for w in WEEKS]).encode()
        build_drought.get = get

    def test_abbreviated_months(self):
        self.serve(False)
        city = build_drought.city_status()
        self.assertEqual((city["level"], city["effective"]), (2, "2026-12-20"))
        self.assertEqual([n["date"] for n in city["news"]], ["2026-09-05", "2026-11-03"])

    def test_usdm_outage_keeps_the_last_weeks_and_updates_the_city(self):
        old = [{"fips": f, "name": n, "weeks": WEEKS[:50]} for f, n in build_drought.COUNTIES]
        (build_drought.OUT / "drought.json").write_text(json.dumps({"city": {"level": 1, "effective": "2026-11-03"}, "counties": old}))
        self.serve(True)
        build_drought.main()
        got = json.loads((build_drought.OUT / "drought.json").read_text())
        self.assertEqual((got["city"]["level"], got["city"]["effective"]), (2, "2026-12-20"))
        self.assertEqual([c["weeks"] for c in got["counties"]], [WEEKS[:50], WEEKS[:50]])

    def test_usdm_outage_with_no_last_copy_still_fails(self):
        self.serve(True)
        with self.assertRaises(RuntimeError):
            build_drought.main()


if __name__ == "__main__":
    unittest.main()
