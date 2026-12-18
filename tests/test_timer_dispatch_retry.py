"""A dispatch POST is sent once: a slow answer must not queue a second run. Offline (a local server on 127.0.0.1)."""
import http.server
import sys
import threading
import time
import types
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "timer"))
import refresh_timer as timer  # noqa: E402


class SlowGitHub(http.server.BaseHTTPRequestHandler):
    """Reads the request, then answers after the client has given up (GitHub queued the run but answered late)."""
    posts = gets = 0

    def do_POST(self):
        self.rfile.read(int(self.headers["Content-Length"]))
        type(self).posts += 1
        time.sleep(0.6)
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        type(self).gets += 1
        time.sleep(0.6)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{"workflow_runs": []}')

    def log_message(self, *args):
        pass


class DispatchRetryTest(unittest.TestCase):
    def setUp(self):
        SlowGitHub.posts = SlowGitHub.gets = 0
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), SlowGitHub)
        self.server.daemon_threads = True
        self.server.handle_error = lambda request, address: None  # the client hung up first, as intended
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        urlopen = timer.urllib.request.urlopen
        for patch in (mock.patch.object(timer, "API", f"http://127.0.0.1:{self.server.server_address[1]}"),
                      mock.patch.object(timer, "time", types.SimpleNamespace(sleep=lambda s: None)),
                      mock.patch.object(timer.urllib.request, "urlopen", lambda req, timeout: urlopen(req, timeout=0.2))):
            patch.start()
            self.addCleanup(patch.stop)

    def test_a_dispatch_answered_late_is_not_sent_again(self):
        with self.assertRaises(OSError):
            timer.call("t", "refresh-data.yml/dispatches", {"ref": "main", "inputs": {}})
        self.assertEqual(SlowGitHub.posts, 1)

    def test_a_slow_read_is_still_retried(self):
        with self.assertRaises(OSError):
            timer.call("t", "refresh-data.yml/runs?per_page=50")
        self.assertEqual(SlowGitHub.gets, 5)

    def test_a_dispatch_that_never_left_is_retried(self):
        tries = []

        def refuse(req, timeout):
            tries.append(req.get_method())
            raise urllib.error.URLError(ConnectionRefusedError("network still waking up"))

        with mock.patch.object(timer.urllib.request, "urlopen", refuse), self.assertRaises(urllib.error.URLError):
            timer.call("t", "refresh-data.yml/dispatches", {"ref": "main", "inputs": {}})
        self.assertEqual(tries, ["POST"] * 5)


if __name__ == "__main__":
    unittest.main()
