"""Use the same index window for every company's closes and since-start change."""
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

DAYS = ["2026-01-02", "2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09"]


def answer(rows):
    stamps = [int(dt.datetime.fromisoformat(day + "T14:30:00+00:00").timestamp()) for day, _ in rows]
    result = {"meta": {"gmtoffset": -18000}, "timestamp": stamps,
              "indicators": {"quote": [{"close": [price for _, price in rows]}]}}
    return io.BytesIO(json.dumps({"chart": {"result": [result]}}).encode())


def refresh(prices, start=DAYS[0]):
    constants = {"COMPANIES": [(k, k) for k in prices], "BASELINE_INDEX": 1000}
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "stocks.json").write_text(json.dumps({"index_start": start, "about": {}}))
        with (patch.multiple(stocks, MANUAL=folder, repo_constants=lambda *args: constants, log=lambda _: None),
              patch.object(stocks.time, "sleep"),
              patch.object(stocks.urllib.request, "urlopen", side_effect=[answer(rows) for rows in prices.values()]) as read,
              patch.object(stocks, "write_json") as saved):
            stocks.main()
            assert read.call_count == len(prices)
            assert saved.call_args.args[0] == "stocks.json"
            return saved.call_args.args[1]


class TradingWindowTest(unittest.TestCase):
    def test_two_days_starting_exactly_on_the_baseline(self):
        data = refresh({"A": list(zip(DAYS, [10, 11])), "B": list(zip(DAYS, [40, 38]))})
        self.assertEqual(data["index"], [1000, 1025])
        self.assertEqual(data["dates"], DAYS[:2])
        self.assertEqual(data["day_pct"], 2.5)
        self.assertEqual([row["start_pct"] for row in data["companies"]], [10, -5])
        self.assertEqual([row["closes"] for row in data["companies"]], [[10, 11], [40, 38]])

    def test_optional_preceding_day_does_not_shift_company_baselines(self):
        common = list(zip(DAYS, [10, 11, 12, 13, 14, 15]))
        both = refresh({"A": [("2025-12-31", 9)] + common, "B": [("2025-12-31", 7)] + common})
        partial = refresh({"A": [("2025-12-31", 9)] + common, "B": common})
        self.assertEqual(partial, both)
        self.assertEqual(partial["companies"][0]["week_pct"], 50)
        self.assertEqual(partial["companies"][0]["start_pct"], 50)

    def test_a_missing_start_close_moves_all_companies_together(self):
        data = refresh({"A": list(zip(DAYS, [10, 11, 12])), "B": list(zip(DAYS, [None, 50, 55]))})
        self.assertEqual(data["dates"], DAYS[1:3])
        self.assertEqual(data["companies"][0]["closes"], [11, 12])
        self.assertEqual(data["companies"][0]["start_pct"], 9.091)

    def test_one_baseline_day_with_preceding_close_still_reports_day_change(self):
        data = refresh({"A": [("2025-12-31", 10), (DAYS[0], 11)]})
        self.assertEqual(data["index"], [1000])
        self.assertEqual(data["day_pct"], 0)
        row = data["companies"][0]
        self.assertEqual((row["change_pct"], row["start_pct"], row["closes"]), (10, 0, [11]))
        self.assertIsNone(row["week_pct"])

    def test_no_shared_day_on_or_after_start_is_a_controlled_failure(self):
        with self.assertRaisesRegex(RuntimeError, "trading days"):
            refresh({"A": [("2025-12-30", 9), ("2025-12-31", 10)]})

    def test_no_prior_close_and_one_day_is_insufficient(self):
        with self.assertRaisesRegex(RuntimeError, "trading days"):
            refresh({"A": [(DAYS[0], 11)]})
