"""Build from local sample data only. No share-card rendering or remote calls."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_site


class SiteBuildTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.out = root / "generated"
        self.site = root / "site"
        self.out.mkdir()
        (self.site / "js").mkdir(parents=True)
        (self.site / "photos").mkdir()
        (self.site / "js" / "main.js").write_text("// sample\n")
        (self.site / "index.html").write_text('<head><meta charset="utf-8" /></head>')
        (self.site / "style.css").write_text("")
        modules = patch.multiple(build_site, OUT=self.out, SITE=self.site, MANUAL=root, PHOTOS=set())
        modules.start()
        self.addCleanup(modules.stop)

    def test_intermediate_tables_do_not_change_the_browser_bundle(self):
        for name in ("obits.json", "food.json", "events.json", "falls.json", "zoning.geojson"):
            (self.out / name).write_text('{"data":true}')
        expected = build_site.build()
        for name in ("obit_hits.json", "food_geo.json", "explore.json", "falls_catalog.json"):
            (self.out / name).write_text('{"changed":true}')
        actual = build_site.build()
        self.assertEqual(set(expected[1]), set(actual[1]))
        self.assertEqual(expected, actual)
        raw = next(v for k, v in actual[1].items() if k.startswith("assets/data-"))
        data = json.loads(raw.removeprefix(b"window.KDASH_DATA = ").removesuffix(b";\n"))
        self.assertEqual(set(data), {"obits.json", "food.json", "events.json", "falls.json", "zoning.geojson"})
        (self.out / "obits.json").write_text('{"data":false}')
        self.assertNotEqual(set(expected[1]), set(build_site.build()[1]))

    def test_a_second_build_does_not_retain_removed_photos(self):
        photo = self.site / "photos" / "example.jpg"
        photo.write_bytes(b"sample")
        (self.out / "events.json").write_text('{"picture":"photos/example.jpg"}')
        build_site.build()
        self.assertEqual(build_site.PHOTOS, {"photos/example.jpg"})
        photo.unlink()
        (self.out / "events.json").write_text("{}")
        build_site.build()
        self.assertEqual(build_site.PHOTOS, set())


if __name__ == "__main__":
    unittest.main()
