"""A hung Chrome or picture script (subprocess.TimeoutExpired) costs the share pictures, not the deploy: each share
card step logs a reported problem and carries on. Offline: Chrome and Node are stubs that time out."""
import datetime as dt
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import share_cards  # noqa: E402
from common import PROBLEM_RE  # noqa: E402

DAY = dt.date(2026, 12, 16)
GAS = {"grades": {"regular": {"stations": [{"name": "Speedway", "address": "1 Main St", "price": 2.6}]}}}


def hang(args, **kw):
    raise subprocess.TimeoutExpired(args, kw.get("timeout"))


class ShareTimeoutTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dist = Path(tmp.name)
        self.logged = []
        for p in (patch.object(share_cards, "chrome", lambda: "chrome"), patch.object(share_cards.shutil, "which", lambda c: "/usr/bin/node"),
                  patch.object(share_cards.subprocess, "run", hang), patch.object(share_cards, "log", self.logged.append),
                  patch.dict(os.environ, {"KDASH_CARDS": "1"})):
            p.start()
            self.addCleanup(p.stop)

    def assertReported(self):
        self.assertTrue(any(PROBLEM_RE.search(m) for m in self.logged), self.logged)

    def test_gas_card_falls_back_to_the_generic_picture(self):
        g = share_cards.gas_share(GAS, self.dist, DAY)
        self.assertEqual(g["image"], "share/home.jpg")
        self.assertReported()

    def test_widget_pictures_are_skipped(self):
        self.assertEqual(share_cards.widget_shares(self.dist, DAY), {})
        self.assertReported()

    def test_tab_pictures_keep_the_ones_drawn_earlier_today(self):
        (self.dist / "share" / "t").mkdir(parents=True)
        (self.dist / "share" / "t" / "home-2026-12-16.jpg").write_bytes(b"x" * 2000)
        have = share_cards.tab_shares(self.dist, {"home": "home", "news": "news"}, DAY)
        self.assertEqual(have, {"home": "share/t/home-2026-12-16.jpg"})
        self.assertReported()


if __name__ == "__main__":
    unittest.main()
