"""Zoning districts with several parts become one Polygon per part, each with its own holes. Offline."""
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_zoning  # noqa: E402

# Esri winding: outer rings clockwise, holes counter-clockwise, each hole right after its outer ring.
PART_A = [[-80.70, 35.50], [-80.70, 35.52], [-80.68, 35.52], [-80.68, 35.50], [-80.70, 35.50]]
HOLE_A = [[-80.695, 35.505], [-80.690, 35.505], [-80.690, 35.510], [-80.695, 35.510], [-80.695, 35.505]]
PART_B = [[-80.60, 35.40], [-80.60, 35.41], [-80.59, 35.41], [-80.59, 35.40], [-80.60, 35.40]]


class ZoningPartsTest(unittest.TestCase):
    def test_polygons_split_parts_and_keep_holes(self):
        self.assertEqual(build_zoning.polygons([PART_A, HOLE_A, PART_B]), [[PART_A, HOLE_A], [PART_B]])

    def test_counter_clockwise_first_ring_still_starts_a_polygon(self):
        self.assertEqual(build_zoning.polygons([HOLE_A]), [[HOLE_A]])

    def test_map_gets_one_feature_per_part(self):
        written = {}
        stats = {"features": [{"attributes": {"ZONINGCODE": "PD", "sqft": 43560 * 100}}]}
        feats = [{"attributes": {"ZONINGCODE": "pd "}, "geometry": {"rings": [PART_A, HOLE_A, PART_B]}},
                 {"attributes": {"ZONINGCODE": "R8"}, "geometry": {"rings": [PART_B]}}]
        with mock.patch.object(build_zoning.arcgis, "query", return_value=stats), \
             mock.patch.object(build_zoning.arcgis, "object_ids", return_value=[1, 2]), \
             mock.patch.object(build_zoning.arcgis, "features_by_ids", return_value=feats), \
             mock.patch.object(build_zoning, "write_json", side_effect=lambda name, data: written.__setitem__(name, data)), \
             mock.patch.object(build_zoning, "log"):
            build_zoning.main()
        geo = written["zoning.geojson"]["features"]
        self.assertEqual([f["geometry"]["coordinates"] for f in geo], [[PART_A, HOLE_A], [PART_B], [PART_B]])
        self.assertTrue(all(f["geometry"]["type"] == "Polygon" for f in geo))
        self.assertEqual([f["properties"]["code"] for f in geo], ["PD", "PD", "R8"])
        self.assertEqual(geo[0]["properties"]["category"], "Planned development")


if __name__ == "__main__":
    unittest.main()
