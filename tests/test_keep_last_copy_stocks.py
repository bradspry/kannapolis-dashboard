"""KANDEX: when Yahoo leaves the newest day's close null after that session, the close comes from meta's last
regular-market price, but never while the market is still open. Offline."""
import io
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_stocks  # noqa: E402
from build_stocks import dt  # noqa: E402

DEC = [1796999400, 1797258600, 1797345000]  # Dec 11, 14, 15 2026 at 9:30 ET (Yahoo's daily bar times)
DEC15_CLOSE = 1797368401  # Dec 15 2026, 4:00:01 pm ET
DEC16 = {"start": 1797431400, "end": 1797454800}  # Dec 16's regular session
DEC15 = {"start": 1797345000, "end": 1797368400}


def answer(market_time, session):
    meta = {"regularMarketPrice": 262.57, "regularMarketTime": market_time, "gmtoffset": -18000,
            "currentTradingPeriod": {"regular": {**session, "gmtoffset": -18000}}}
    return {"chart": {"result": [{"meta": meta, "timestamp": DEC, "indicators": {"quote": [{"close": [268.85, 266.59, None]}]}}]}}


class StocksNullCloseTest(unittest.TestCase):
    def setUp(self):
        self.saved = build_stocks.urllib.request.urlopen

    def tearDown(self):
        build_stocks.urllib.request.urlopen = self.saved

    def days(self, body):
        build_stocks.urllib.request.urlopen = lambda req, timeout=None: io.BytesIO(json.dumps(body).encode())
        return build_stocks.chart("GOOGL", dt.date(2026, 12, 1))["days"]

    def test_next_morning_fills_the_newest_close(self):
        self.assertEqual(self.days(answer(DEC15_CLOSE, DEC16)), {"2026-12-11": 268.85, "2026-12-14": 266.59, "2026-12-15": 262.57})

    def test_market_open_leaves_it_out(self):
        self.assertNotIn("2026-12-15", self.days(answer(DEC15_CLOSE - 3600, DEC15)))

    def test_price_from_another_day_leaves_it_out(self):
        self.assertNotIn("2026-12-15", self.days(answer(DEC15_CLOSE - 86400, DEC16)))


if __name__ == "__main__":
    unittest.main()
