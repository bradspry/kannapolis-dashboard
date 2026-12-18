"""NCDOT incidents (DriveNC): when DriveNC can't be read, keep the last incidents.json and report it, rather than crash
the step. Offline: urlopen is replaced."""
import io
import json
import os
import sys
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_incidents  # noqa: E402
import common  # noqa: E402

KEY = "test-drivenc-key-123"


class Answer(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()


class KeepLastIncidentsTest(unittest.TestCase):
    def setUp(self):
        self.written = []
        p = [mock.patch.dict(os.environ, {"DRIVENC_API_KEY": KEY}),
             mock.patch.object(build_incidents, "write_json", lambda name, data: self.written.append((name, data))),
             mock.patch.object(common, "PROBLEMS", [])]
        for x in p:
            x.start()
            self.addCleanup(x.stop)

    def run_with(self, urlopen):
        with mock.patch.object(build_incidents.urllib.request, "urlopen", urlopen):
            build_incidents.main()  # must not raise
        return common.PROBLEMS

    def test_http_error_keeps_the_last_copy_and_is_reported(self):
        def bad(req, timeout=None):
            raise urllib.error.HTTPError(req.full_url, 502, "Bad Gateway", {}, None)
        problems = self.run_with(bad)
        self.assertEqual(self.written, [], "the last incidents.json must be kept")
        self.assertEqual(len(problems), 1)
        self.assertIn("DriveNC answered HTTP 502", problems[0])
        self.assertNotIn(KEY, problems[0])

    def test_timeout_and_error_body_keep_the_last_copy(self):
        def timeout(req, timeout=None):
            raise TimeoutError("timed out")
        self.assertEqual(len(self.run_with(timeout)), 1)
        self.assertEqual(len(self.run_with(lambda req, timeout=None: Answer(b'{"Message": "Invalid Key"}'))), 2)
        self.assertEqual(self.written, [])

    def test_good_answer_still_writes(self):
        ev = [{"ID": 1, "EventType": "accidentsAndIncidents", "Latitude": 35.49, "Longitude": -80.62, "Description": "Crash on I-85",
               "StartDate": 1765900000}]
        self.assertEqual(self.run_with(lambda req, timeout=None: Answer(json.dumps(ev).encode())), [])
        self.assertEqual([n for n, _ in self.written], ["incidents.json"])
        self.assertEqual(len(self.written[0][1]["events"]), 1)


if __name__ == "__main__":
    unittest.main()
