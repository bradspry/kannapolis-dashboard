"""Plot and MapLibre load through a shim each (build_site.cdn_shims), so a jsDelivr outage can't leave the page blank.
Local files only: no network."""
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_site

JS = Path(__file__).resolve().parents[1] / "site" / "js"


def site_sources():
    return {f"kdash/{p}": build_site.rewrite_imports((JS / p).read_text(), p) for p in sorted(q.relative_to(JS).as_posix() for q in JS.rglob("*.js"))}


def exported(shim):
    return set(filter(None, re.search(r"export const \{ ([^}]*) \} = m;", shim).group(1).split(", ")))


class CdnShimTest(unittest.TestCase):
    def test_each_shim_exports_every_member_the_site_uses(self):
        sources = site_sources()
        shims = build_site.cdn_shims(sources)
        self.assertEqual(set(shims), set(build_site.CDN))
        for name, alias in (("@observablehq/plot", "Plot"), ("maplibre-gl", "maplibregl")):
            used = {m for src in sources.values() for m in re.findall(rf"\b{alias}\.(\w+)", src)}
            self.assertTrue(used)
            self.assertLessEqual(used, exported(shims[name]))
            self.assertIn(build_site.CDN[name], shims[name])  # the pinned version still loads when jsDelivr is up
            self.assertIn(".catch(", shims[name])

    def test_a_member_used_through_a_re_export_is_exported(self):
        shims = build_site.cdn_shims({
            "kdash/maps.js": 'import * as maplibregl from "maplibre-gl";\nexport { maplibregl };\n',
            "kdash/sections/a.js": 'import { maplibregl } from "kdash/maps.js";\nnew maplibregl.FullscreenControl();\n',
        })
        self.assertEqual(exported(shims["maplibre-gl"]), {"FullscreenControl"})

    def test_a_named_import_the_shim_cannot_see_stops_the_build(self):
        with self.assertRaises(SystemExit):
            build_site.cdn_shims({"kdash/a.js": 'import { plot } from "@observablehq/plot";\n'})

    def test_the_page_maps_the_libraries_to_their_shims_not_to_the_cdn(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "generated").mkdir()
            (root / "site" / "js").mkdir(parents=True)
            (root / "site" / "js" / "main.js").write_text('import * as Plot from "@observablehq/plot";\nPlot.plot({});\n')
            (root / "site" / "index.html").write_text('<head><meta charset="utf-8" /></head>')
            (root / "site" / "style.css").write_text("")
            with patch.multiple(build_site, OUT=root / "generated", SITE=root / "site", MANUAL=root, PHOTOS=set()):
                _, assets = build_site.build()
        loader = next(v for k, v in assets.items() if k.startswith("assets/app-")).decode()
        src = json.loads(re.search(r"const src = (.*);\n", loader).group(1))
        self.assertIn("const imports = {};", loader)  # every module, the two shims included, is a blob in the import map
        self.assertEqual(exported(src["@observablehq/plot"]), {"plot"})
        self.assertEqual(exported(src["maplibre-gl"]), set())  # nothing here uses MapLibre

if __name__ == "__main__":
    unittest.main()
