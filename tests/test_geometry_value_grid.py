"""The value grid comes out in the same order whatever order the county's server returns parcels in. Offline."""
import json
import random
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
from build_property import GRID_DEG, value_grid  # noqa: E402


def parcels() -> list[dict]:
    rnd = random.Random(7)
    out = []
    for k in range(300):
        x, y = -80.65 + rnd.random() * 20 * GRID_DEG, 35.48 + rnd.random() * 20 * GRID_DEG
        d = 0.0003
        ring = [[x, y], [x, y + d], [x + d, y + d], [x + d, y], [x, y]]
        out.append({"attributes": {"MarketValue": 100000 + k * 1000, "_acres": 0.5 + (k % 5) * 0.25},
                    "geometry": {"rings": [ring]}})
    return out


class ValueGridOrderTest(unittest.TestCase):
    def test_same_parcels_in_any_order_give_the_same_file(self):
        feats = parcels()
        first = value_grid(feats, "MarketValue")
        shuffled = feats[:]
        random.Random(1).shuffle(shuffled)
        second = value_grid(shuffled, "MarketValue")
        self.assertGreater(len(first["features"]), 10)
        self.assertEqual(json.dumps(first), json.dumps(second))

    def test_cells_run_west_to_east_then_south_to_north(self):
        corners = [tuple(f["geometry"]["coordinates"][0][0]) for f in value_grid(parcels(), "MarketValue")["features"]]
        self.assertEqual(corners, sorted(corners))


if __name__ == "__main__":
    unittest.main()
