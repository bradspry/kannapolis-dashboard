"""City-limit rings -> GeoJSON: holes (unincorporated pockets) stay holes in the outer ring around them. Offline."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
from build_property import esri_to_geojson_polygon, polygon_area_sqmi  # noqa: E402

# Esri winding: outer rings clockwise, holes counter-clockwise, each hole right after its outer ring.
OUTER_A = [[-80.70, 35.50], [-80.70, 35.52], [-80.68, 35.52], [-80.68, 35.50], [-80.70, 35.50]]
HOLE_A = [[-80.695, 35.505], [-80.690, 35.505], [-80.690, 35.510], [-80.695, 35.510], [-80.695, 35.505]]
OUTER_B = [[-80.60, 35.40], [-80.60, 35.41], [-80.59, 35.41], [-80.59, 35.40], [-80.60, 35.40]]
HOLE_B = [[-80.598, 35.402], [-80.596, 35.402], [-80.596, 35.404], [-80.598, 35.404], [-80.598, 35.402]]


class BoundaryRingsTest(unittest.TestCase):
    def test_holes_stay_with_their_outer_ring(self):
        g = esri_to_geojson_polygon({"rings": [OUTER_A, HOLE_A, OUTER_B, HOLE_B]})
        self.assertEqual(g["type"], "MultiPolygon")
        self.assertEqual(g["coordinates"], [[OUTER_A, HOLE_A], [OUTER_B, HOLE_B]])

    def test_outer_rings_only(self):
        g = esri_to_geojson_polygon({"rings": [OUTER_A, OUTER_B]})
        self.assertEqual(g["coordinates"], [[OUTER_A], [OUTER_B]])

    def test_area_subtracts_holes(self):
        whole = polygon_area_sqmi({"rings": [OUTER_A]})
        holed = polygon_area_sqmi({"rings": [OUTER_A, HOLE_A]})
        self.assertLess(holed, whole)


if __name__ == "__main__":
    unittest.main()
