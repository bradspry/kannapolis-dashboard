"""Only comparable, finished daily bars can become index closes. No provider requests."""
import datetime as dt
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_stocks as stocks  # noqa: E402

DAYS = ["2026-01-02", "2026-01-05", "2026-01-06"]
STAMPS = [int(dt.datetime.fromisoformat(day + "T14:30:00+00:00").timestamp()) for day in DAYS]
OPEN = STAMPS[-1]
CLOSE = OPEN + 6 * 3600 + 1800


def snapshot(closes, *, stamps=STAMPS, now=CLOSE + 60, quote_time=CLOSE, price=12, extras=None, reject=False):
    regular = {"start": OPEN, "end": CLOSE}
    meta = {"gmtoffset": -18000, "regularMarketTime": quote_time, "regularMarketPrice": price,
            "currentTradingPeriod": {"regular": regular}}
    meta.update(extras or {})
    row = {"meta": meta, "timestamp": stamps, "indicators": {"quote": [{"close": closes}]}}
    reply = io.BytesIO(json.dumps({"chart": {"result": [row]}}).encode())
    constant = {"COMPANIES": [("EXAMPLE", "Example")], "BASELINE_INDEX": 1000}
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "stocks.json").write_text(json.dumps({"index_start": DAYS[0], "about": {}}))
        with (patch.multiple(stocks, MANUAL=folder, repo_constants=lambda *args: constant, log=lambda _: None),
              patch.object(stocks.time, "time", return_value=now), patch.object(stocks.time, "sleep"),
              patch.object(stocks.urllib.request, "urlopen", return_value=reply) as read,
              patch.object(stocks, "write_json") as save):
            try:
                stocks.main()
            except RuntimeError:
                if not reject:
                    raise
                save.assert_not_called()
            else:
                assert not reject, "unexpected index publication"
                assert save.call_args.args[0] == "stocks.json"
                return save.call_args.args[1]
            finally:
                read.assert_called_once()


class DailyBarTests(unittest.TestCase):
    def test_provisional_daily_bar_is_not_a_finished_close(self):
        for now in (OPEN, OPEN + 3600, CLOSE - 1):
            with self.subTest(now=now):
                result = snapshot([10, 11, 57], now=now, quote_time=now)
                self.assertEqual(result["as_of"], DAYS[1])
                self.assertEqual(result["index"], [1000, 1100])

    def test_premarket_metadata_is_not_a_closing_price(self):
        result = snapshot([10, 11, None], now=OPEN - 30, quote_time=OPEN - 60)
        self.assertEqual(result["dates"], DAYS[:2])

    def test_just_closed_market_accepts_a_bar_or_completed_session_price(self):
        for close in (12, None):
            with self.subTest(close=close):
                result = snapshot([10, 11, close], now=CLOSE)
                self.assertEqual(result["dates"], DAYS)
                self.assertEqual(result["index"], [1000, 1100, 1200])

    def test_null_gaps_do_not_shift_later_dates(self):
        result = snapshot([10, None, 12])
        self.assertEqual(result["dates"], [DAYS[0], DAYS[-1]])
        self.assertEqual(result["companies"][0]["closes"], [10, 12])

    def test_bad_arrays_cannot_silently_truncate_history(self):
        for closes in ([10, 11], [10, 11, 12, 13]):
            with self.subTest(closes=closes):
                snapshot(closes, reject=True)

    def test_invalid_close_cannot_publish_a_fake_change(self):
        for value in (0, -1, True, float("nan"), float("inf")):
            with self.subTest(value=value, source="bar"):
                snapshot([10, 11, value], reject=True)
            with self.subTest(value=value, source="substitute"):
                snapshot([10, 11, None], price=value, reject=True)

    def test_conflicting_same_day_closes_are_not_resolved_by_position(self):
        for a, b in [(12, 13), (13, 12)]:
            with self.subTest(a=a, b=b):
                snapshot([10, 11, a, b], stamps=STAMPS + [OPEN], reject=True)
        duplicate = snapshot([10, 11, 12, 12], stamps=STAMPS + [OPEN])
        self.assertEqual(duplicate["dates"], DAYS)

    def test_same_date_does_not_count_as_after_close(self):
        result = snapshot([10, 11, None], quote_time=OPEN - 3600)
        self.assertEqual(result["as_of"], DAYS[1])

    def test_order_does_not_change_which_null_close_can_be_recovered(self):
        reversed_rows = snapshot([None, 11, 10], stamps=STAMPS[::-1])
        self.assertEqual(reversed_rows, snapshot([10, 11, None]))

    def test_bad_optional_range_is_not_written_as_non_json_or_false_zeroes(self):
        result = snapshot([10, 11, 12], extras={"fiftyTwoWeekHigh": float("inf"), "fiftyTwoWeekLow": 0})
        row = result["companies"][0]
        self.assertIsNone(row["high52"])
        self.assertIsNone(row["low52"])
        json.dumps(result, allow_nan=False)
