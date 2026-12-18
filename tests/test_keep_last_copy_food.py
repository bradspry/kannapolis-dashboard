"""Food Resources map points: a geocoder that couldn't be reached isn't cached as "no match" for 30 days. Offline."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_food  # noqa: E402
import common  # noqa: E402

ADDRESS = "1303 South Cannon Blvd. Kannapolis, NC 28083"
COUNTY_HIT = {"features": [{"attributes": {"FullStreetName": "S CANNON BLVD", "City": "KANNAPOLIS"}, "geometry": {"x": -80.62, "y": 35.48}}]}
CENSUS_NONE = {"result": {"addressMatches": []}}


def groups():
    return {"kannapolis": [{"locations": [{"address": ADDRESS}]}], "serves": []}


class FoodGeocodeTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.saved = build_food.OUT, common.OUT, common.ROOT, build_food.get_json, build_food.time.sleep
        build_food.OUT = common.OUT = common.ROOT = Path(self.tmp.name)  # write_json writes to common.OUT
        build_food.time.sleep = lambda s: None

    def tearDown(self):
        build_food.OUT, common.OUT, common.ROOT, build_food.get_json, build_food.time.sleep = self.saved
        self.tmp.cleanup()

    def answers(self, county, census):
        def get_json(url):
            ans = county if url.startswith(build_food.COUNTY) else census
            if isinstance(ans, Exception):
                raise ans
            return ans
        build_food.get_json = get_json

    def cache(self):
        return json.loads((build_food.OUT / "food_geo.json").read_text())

    def test_timeouts_are_not_cached(self):
        self.answers(TimeoutError("timed out"), TimeoutError("timed out"))
        g = groups()
        build_food.geocode(g)
        self.assertNotIn("lat", g["kannapolis"][0]["locations"][0])
        self.assertNotIn(ADDRESS, self.cache())
        self.answers(COUNTY_HIT, CENSUS_NONE)  # the next run reaches the county
        g = groups()
        build_food.geocode(g)
        self.assertEqual(g["kannapolis"][0]["locations"][0]["lat"], 35.48)

    def test_county_down_and_no_census_match_is_not_cached(self):
        self.answers(TimeoutError("timed out"), CENSUS_NONE)
        build_food.geocode(groups())
        self.assertNotIn(ADDRESS, self.cache())

    def test_a_real_miss_is_still_cached(self):
        self.answers({"features": []}, CENSUS_NONE)
        build_food.geocode(groups())
        self.assertTrue(self.cache()[ADDRESS]["none"])


if __name__ == "__main__":
    unittest.main()
