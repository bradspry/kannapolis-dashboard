"""Drought-monitor history: one batch per county with scripted, local source data."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_drought as drought  # noqa: E402
from common import PROBLEM_RE  # noqa: E402

END = dt.date(2026, 12, 8)
CITY = {"level": 1, "name": "Voluntary", "effective": "2026-11-03", "news": []}


def weeks(end=END, dry=10):
    return [{"date": (end - dt.timedelta(weeks=i)).isoformat(), "none": 100 - dry, "d0": dry,
             "d1": 0, "d2": 0, "d3": 0, "d4": 0} for i in range(51, -1, -1)]


def response(values):
    return json.dumps([{**row, "mapDate": row["date"] + "T00:00:00"} for row in values]).encode()


def run(first, second=None, saved=None):
    if saved is None:
        saved = [{"fips": code, "weeks": weeks()} for code, _ in drought.COUNTIES]
    if second is None:
        second = weeks(END + dt.timedelta(weeks=1), 50)
    logs = []
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "drought.json").write_text(json.dumps({"counties": saved}))
        with (patch.multiple(drought, OUT=folder, city_status=lambda: CITY, log=logs.append),
              patch.object(drought, "get", side_effect=[response(first), response(second)]) as read,
              patch.object(drought.time, "sleep"), patch.object(drought, "write_json") as save):
            drought.main()
            assert read.call_count == 2
            return save.call_args.args[1], logs


class CountyHistoryTest(unittest.TestCase):
    def check_saved(self, batch):
        result, logs = run(batch)
        first, second = result["counties"]
        self.assertEqual(first["weeks"], weeks())
        self.assertEqual(second["weeks"], weeks(END + dt.timedelta(weeks=1), 50))
        self.assertEqual(result["city"], CITY)
        self.assertTrue(any(PROBLEM_RE.search(x) for x in logs))

    def test_repeated_week_cannot_pass_as_fifty_weeks(self):
        self.check_saved(weeks()[-1:] * 52)

    def test_a_delayed_response_cannot_move_the_county_backwards(self):
        self.check_saved(weeks(END - dt.timedelta(weeks=1), 0))

    def test_same_week_conflicts_are_not_resolved_by_response_order(self):
        a, b = weeks()[-1], weeks(dry=40)[-1]
        for pair in ([a, b], [b, a]):
            self.check_saved(weeks()[:-1] + pair)

    def test_impossible_dates_and_non_cumulative_values_are_not_new_conditions(self):
        for change in ({"date": "2026-11-31"}, {"d1": 30}, {"d4": -5}, {"d0": 150}, {"d0": "NaN"}):
            with self.subTest(change=change):
                self.check_saved(weeks()[:-1] + [{**weeks()[-1], **change}])

    def test_bad_saved_sibling_does_not_erase_a_valid_fallback(self):
        result, _ = run([], saved=[None, {"fips": "37025", "weeks": weeks()}])
        self.assertEqual(result["counties"][0]["weeks"], weeks())

    def test_real_revision_of_same_day_accepted_and_identical_duplicates_collapse(self):
        revised = weeks(dry=60)
        result, _ = run(list(reversed(revised)) + revised[:1])
        self.assertEqual(result["counties"][0]["weeks"], revised)

    def test_invalid_cold_start_cannot_publish_a_short_history(self):
        with self.assertRaises(RuntimeError):
            run(weeks()[:1] * 52, saved=[])
