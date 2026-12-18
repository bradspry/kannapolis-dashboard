"""build_jobs.main(): if kannapolis-jobs' run.py stops defining the --school-bus constants, the day's harvest is still
written and the School Bus widget keeps its last list. Offline: harvest and write_json are stand-ins."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_jobs  # noqa: E402
from common import PROBLEM_RE  # noqa: E402

RUN_PY = '''import re
SCHOOL_BUS_MODULES = ["kcs"]
SCHOOL_BUS_RE = re.compile(r"bus driver", re.IGNORECASE)
SCHOOL_BUS_EXCLUDE_RE = re.compile(r"mechanic", re.IGNORECASE)
'''
LAST_SB = {"districts": [{"slug": "kcs", "name": "KCS", "fetched": "2026-12-10", "jobs": []}], "filter": "--school-bus"}


class SchoolBusDriftTest(unittest.TestCase):
    def run_main(self, run_py: str):
        with tempfile.TemporaryDirectory() as tmp:
            kj, manual, out = Path(tmp) / "kj", Path(tmp) / "manual", Path(tmp) / "generated"
            (kj / "scrapers").mkdir(parents=True)
            (kj / "scrapers" / "base.py").write_text("")
            (kj / "run.py").write_text(run_py)
            manual.mkdir()
            out.mkdir()
            (manual / "jobs.json").write_text(json.dumps({"repo": "x", "sectors": {}, "employers": [
                {"slug": "kcs", "name": "KCS", "scraper": "kcs.Kcs"}]}))
            (out / "jobs.json").write_text(json.dumps({"tracking_since": "2026-12-01", "school_bus": LAST_SB, "employers": []}))
            written, logged = {}, []
            jobs = [{"title": "School Bus Driver", "location": "Kannapolis", "url": "https://x/1", "part_time": True, "evening": False}]
            with patch.multiple(build_jobs, KJ=kj, MANUAL=manual, OUT=out, harvest=lambda _s: [dict(j) for j in jobs],
                                write_json=lambda name, data: written.__setitem__(name, data), log=logged.append), \
                    patch.object(sys, "path", list(sys.path)):
                build_jobs.main()
            return written, logged

    def test_harvest_is_written_when_the_rules_move(self):
        written, logged = self.run_main("import re\nSCHOOL_BUS_MODULES = ['kcs']\n")
        self.assertIn("jobs.json", written)
        self.assertEqual(written["jobs.json"]["employers"][0]["jobs"][0]["title"], "School Bus Driver")
        self.assertEqual(written["jobs.json"]["school_bus"], LAST_SB)
        self.assertTrue(any("school bus FAILED" in m and PROBLEM_RE.search(m) for m in logged))

    def test_rules_still_build_the_widget(self):
        written, _ = self.run_main(RUN_PY)
        sb = written["jobs.json"]["school_bus"]
        self.assertEqual([j["title"] for j in sb["districts"][0]["jobs"]], ["School Bus Driver"])


if __name__ == "__main__":
    unittest.main()
