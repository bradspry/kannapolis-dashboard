"""City Roads: an Overpass answer that ran out of time (HTTP 200 with a "remark") keeps the last major roads. Offline."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_roads  # noqa: E402

LAST = {"motorway": [[0, 0, 5, 5]], "primary": [[1, 1, 2, 2]], "secondary": [[3, 3, 4, 4]]}
TIMED_OUT = {"version": 0.6, "elements": [], "remark": "runtime error: Query timed out in \"query\" at line 1 after 121 seconds."}
WAY = {"type": "way", "tags": {"highway": "primary"}, "geometry": [{"lon": -80.60, "lat": 35.50}, {"lon": -80.61, "lat": 35.51}]}


class RoadsOverpassTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.saved = build_roads.OUT, build_roads.get
        build_roads.OUT = Path(self.tmp.name)
        (build_roads.OUT / "roads.json").write_text(json.dumps({"major": LAST}))

    def tearDown(self):
        build_roads.OUT, build_roads.get = self.saved
        self.tmp.cleanup()

    def answer(self, body):
        build_roads.get = lambda url, data=None, retries=3: json.dumps(body).encode()

    def major(self):
        return build_roads.major_roads((35.4, -80.7, 35.6, -80.5), (-80.7, 35.4))

    def test_remark_keeps_the_last_set(self):
        self.answer(TIMED_OUT)
        self.assertEqual(self.major(), LAST)

    def test_empty_answer_keeps_the_last_set(self):
        self.answer({"elements": []})
        self.assertEqual(self.major(), LAST)

    def test_good_answer_replaces_the_set(self):
        self.answer({"elements": [WAY]})
        got = self.major()
        self.assertEqual(len(got["primary"]), 1)
        self.assertEqual(got["motorway"], [])

    def test_city_query_raises_on_remark(self):
        self.answer(TIMED_OUT)
        with self.assertRaisesRegex(RuntimeError, "timed out"):
            build_roads.overpass("[out:json];way;out;")


if __name__ == "__main__":
    unittest.main()
