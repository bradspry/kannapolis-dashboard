"""Members of Congress: once the Census Bureau posts a new Congress's district file, the CONGRESS reminder reaches the
Harvester problems issue; before then it stays a log line. Offline."""
import sys
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_federal  # noqa: E402
from common import PROBLEM_RE  # noqa: E402

NEXT = build_federal.CONGRESS + 1


def run(newer_posted: bool) -> list[str]:
    def get(url):
        if f"_cd{NEXT}20_" in url and newer_posted:
            return f"OID_CD{NEXT}_20|GEOID_CD{NEXT}_20|NAMELSAD_CD{NEXT}_20|GEOID_PLACE_20|AREALAND_PART\n"
        raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)

    class Th:
        def prune(self):
            pass

    logged = []
    with mock.patch.multiple(build_federal, get=get, Thumbs=lambda *a, **k: Th(), log=logged.append, write_json=lambda *a: None,
                             districts=lambda geoid: [{"district": 8, "share": 1.0}],
                             representatives=lambda *a: ([{"district": 8, "share": 1.0, "vacant": True}], NEXT), senators=lambda *a: []):
        build_federal.main()
    return [m for m in logged if PROBLEM_RE.search(m)]


class CongressFileTest(unittest.TestCase):
    def test_newer_district_file_posted_is_a_problem(self):
        self.assertTrue(run(newer_posted=True))

    def test_newer_district_file_not_yet_posted_is_quiet(self):
        self.assertEqual(run(newer_posted=False), [])


if __name__ == "__main__":
    unittest.main()
