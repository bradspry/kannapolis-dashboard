"""School Bus Drivers widget: its rows carry first_seen (the New tag), evening and department, as the employer's own
rows do, since both lists use the same row renderer (jobs.js tags()). Offline: the --school-bus rules are stand-ins."""
import re
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_jobs  # noqa: E402

RULES = (["kcs"], re.compile(r"bus driver|transportation", re.IGNORECASE), re.compile(r"mechanic", re.IGNORECASE))
JOBS = [{"title": "Bus Driver", "location": "Kannapolis", "url": "https://x/1", "part_time": True, "evening": True, "department": "Transportation", "first_seen": "2026-12-15"},
        {"title": "Assistant Director of Operations - Transportation", "location": "Kannapolis", "url": "https://x/2", "part_time": False, "evening": False, "first_seen": None},
        {"title": "Bus Mechanic", "location": "Kannapolis", "url": "https://x/3", "part_time": False, "first_seen": "2026-12-15"}]


class SchoolBusFieldsTest(unittest.TestCase):
    def test_rows_keep_the_tag_fields(self):
        employers = [{"slug": "kcs", "name": "Kannapolis City Schools", "jobs": JOBS}]
        with patch.multiple(build_jobs, school_bus_rules=lambda: RULES, log=lambda _m: None):
            got = build_jobs.school_bus(employers)["districts"][0]["jobs"]
        self.assertEqual(got[0], {"title": "Assistant Director of Operations - Transportation", "location": "Kannapolis", "url": "https://x/2", "part_time": False})
        self.assertEqual(got[1], {"title": "Bus Driver", "location": "Kannapolis", "url": "https://x/1", "part_time": True,
                                  "first_seen": "2026-12-15", "evening": True, "department": "Transportation"})
        self.assertEqual(len(got), 2)  # the --school-bus exclusions still apply


if __name__ == "__main__":
    unittest.main()
