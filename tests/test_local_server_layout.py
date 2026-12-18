"""serve.py's POST /api/layout: only the dashboard's own page (same-origin JSON from a local host name) can save. Offline."""
from __future__ import annotations

import json
import socket
import sys
import tempfile
import threading
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import serve  # noqa: E402

GOOD = json.dumps({"tabs": {"home": {"order": ["weather", "news"], "hidden": [], "sizes": {}, "spacers": []}}}).encode()
EVIL = json.dumps({"tabs": {"home": {"order": [], "hidden": ["weather", "alerts", "news"]}}}).encode()


class LayoutPostTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.layout = Path(self.tmp.name) / "home_layout.json"
        self.layout.write_text("{}\n")
        self.old_layout, serve.LAYOUT = serve.LAYOUT, self.layout
        self.addCleanup(setattr, serve, "LAYOUT", self.old_layout)
        self.httpd = serve.Server(("127.0.0.1", 0), lambda *a: serve.Handler(*a, directory=self.tmp.name))
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.addCleanup(self.httpd.server_close)
        self.addCleanup(self.httpd.shutdown)

    def post(self, body: bytes, headers: dict) -> int:
        """Send a raw POST (so Host, Origin and Content-Length are exactly what a browser or attacker would send); the status."""
        head = "".join(f"{k}: {v}\r\n" for k, v in headers.items())
        with socket.create_connection(self.httpd.server_address, timeout=5) as s:
            s.sendall(f"POST /api/layout HTTP/1.1\r\n{head}Connection: close\r\n\r\n".encode() + body)
            try:
                s.shutdown(socket.SHUT_WR)
            except OSError:  # a refused request: the server may answer and close before this, its answer already here
                pass
            data = b""
            try:
                while chunk := s.recv(65536):
                    data += chunk
            except ConnectionResetError:  # the server answered without reading the whole body; the answer is already here
                pass
        return int(data.split(b" ", 2)[1])

    def json_post(self, host: str, origin: str | None, body: bytes = GOOD, ctype: str = "application/json") -> int:
        h = {"Host": host, "Content-Type": ctype, "Content-Length": str(len(body))}
        if origin is not None:
            h["Origin"] = origin
        return self.post(body, h)

    def saved(self) -> dict:
        return json.loads(self.layout.read_text())

    def test_the_pages_own_save_still_works(self):
        for host in ("localhost:5180", "127.0.0.1:5180", "192.168.1.20:5180", "10.0.0.7:5180", "172.20.3.4:5180", "Brads-Mac.local:5180"):
            with self.subTest(host=host):
                self.layout.write_text("{}\n")
                self.assertEqual(self.json_post(host, f"http://{host}"), 200)
                self.assertEqual(self.saved()["tabs"]["home"]["order"], ["weather", "news"])
        self.layout.write_text("{}\n")
        self.assertEqual(self.json_post("localhost:5180", None, ctype="application/json; charset=utf-8"), 200)  # curl, no Origin

    def test_a_cross_site_simple_post_is_refused(self):
        # what fetch(..., {mode: "no-cors", body}) from any web page sends: text/plain, the page's own Origin
        h = {"Host": "localhost:5180", "Origin": "https://evil.example", "Content-Type": "text/plain;charset=UTF-8", "Content-Length": str(len(EVIL))}
        self.assertEqual(self.post(EVIL, h), 403)
        self.assertEqual(self.saved(), {})

    def test_text_plain_without_an_origin_is_refused(self):
        self.assertEqual(self.json_post("localhost:5180", None, body=EVIL, ctype="text/plain"), 403)
        self.assertEqual(self.saved(), {})

    def test_a_foreign_origin_is_refused(self):
        self.assertEqual(self.json_post("localhost:5180", "https://evil.example", body=EVIL), 403)
        self.assertEqual(self.saved(), {})

    def test_dns_rebinding_host_names_are_refused(self):
        # a rebinding page is same-origin with its own name, so Origin matches Host; the name itself must be refused
        for host in ("rebind.evil.example:5180", "localhost.evil.example:5180", "10.evil.example:5180", "127.0.0.1.evil.example:5180"):
            with self.subTest(host=host):
                self.assertEqual(self.json_post(host, f"http://{host}", body=EVIL), 403)
                self.assertEqual(self.saved(), {})

    def test_a_negative_content_length_is_refused(self):
        # int("-1") passed the size cap and rfile.read(-1) read the whole stream, however large
        body = GOOD + b" " * 20000
        self.assertEqual(self.post(body, {"Host": "localhost:5180", "Origin": "http://localhost:5180", "Content-Type": "application/json", "Content-Length": "-1"}), 400)
        self.assertEqual(self.saved(), {})


if __name__ == "__main__":
    unittest.main()
