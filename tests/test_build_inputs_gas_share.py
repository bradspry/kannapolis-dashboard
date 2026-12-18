"""The gas share page's description names the cheapest 100LL price, not a cheaper Jet A one. Offline (no Chrome)."""
import datetime as dt
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import share_cards  # noqa: E402

DAY = dt.date(2026, 12, 16)
REG = {"regular": {"stations": [{"name": "Speedway", "address": "1 Main St", "price": 2.6}]}}


def describe(aviation):
    with tempfile.TemporaryDirectory() as tmp, patch.object(share_cards, "render", lambda *a, **k: False), patch.object(share_cards, "log"):
        return share_cards.gas_share({"grades": REG, "aviation": aviation}, Path(tmp), DAY)["description"]


class GasShareTest(unittest.TestCase):
    def test_jet_a_cheapest_is_not_called_100ll(self):
        d = describe([{"fuel": "Jet A", "price": 6.41, "code": "KJQF"}, {"fuel": "100LL", "price": 6.58, "code": "KRUQ"}])
        self.assertIn("100LL avgas $6.58", d)
        self.assertNotIn("$6.41", d)

    def test_no_100ll_leaves_avgas_out(self):
        self.assertNotIn("avgas", describe([{"fuel": "Jet A", "price": 6.75}]))
        self.assertNotIn("avgas", describe([]))


if __name__ == "__main__":
    unittest.main()
