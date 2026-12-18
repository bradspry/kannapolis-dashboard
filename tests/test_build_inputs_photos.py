"""Photo paths in the data stay inside site/photos/: a scraped string that climbs out with ".." is left as text. Offline."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_site  # noqa: E402


class PhotoPathTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.out, self.site = root / "generated", root / "site"
        self.out.mkdir()
        for d in ("js", "photos", "icons"):
            (self.site / d).mkdir(parents=True)
        (self.site / "js" / "main.js").write_text("// sample\n")
        (self.site / "index.html").write_text('<head><meta charset="utf-8" /></head>')
        (self.site / "style.css").write_text("")
        (self.site / "icons" / "icon.svg").write_text("<svg/>")
        (self.site / "photos" / "ok.jpg").write_bytes(b"photo")
        modules = patch.multiple(build_site, OUT=self.out, SITE=self.site, MANUAL=root, PHOTOS=set())
        modules.start()
        self.addCleanup(modules.stop)

    def test_dot_dot_paths_are_not_published(self):
        bad = ["photos/../icons/icon.svg", "photos/../../site/icons/icon.svg"]
        (self.out / "pickers.json").write_text(json.dumps({"titles": bad, "picture": "photos/ok.jpg"}))
        _, assets = build_site.build()
        self.assertEqual(build_site.PHOTOS, {"photos/ok.jpg"})
        raw = next(v for k, v in assets.items() if k.startswith("assets/data-"))
        data = json.loads(raw.removeprefix(b"window.KDASH_DATA = ").removesuffix(b";\n"))
        self.assertEqual(data["pickers.json"]["titles"], bad)  # left as plain text
        self.assertTrue(data["pickers.json"]["picture"].startswith("photos/ok.jpg?v="))


if __name__ == "__main__":
    unittest.main()
