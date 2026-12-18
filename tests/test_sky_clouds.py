"""NWS may combine equal consecutive hourly values into a single interval."""
import datetime as dt
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_sky as sky  # noqa: E402


def forecast(dusk, *values):
    rows = [{"validTime": span, "value": value} for span, value in values]
    body = {"properties": {"skyCover": {"values": rows}}}
    with patch.object(sky, "get", return_value=json.dumps(body)):
        return sky.clouds_tonight(dt.datetime.fromisoformat(dusk))


class EveningCloudTest(unittest.TestCase):
    def test_equal_weather_means_the_same_even_when_the_grid_coalesces_intervals(self):
        dusk = "2026-12-16T18:00-05:00"
        clear = ("2026-12-16T23:00Z/PT1H", 0)
        hourly = [(f"2026-12-17T0{n}:00Z/PT1H", 100) for n in range(5)]
        expected = {"percent": 83, "label": "Cloudy"}
        self.assertEqual(forecast(dusk, clear, *hourly), expected)
        self.assertEqual(forecast(dusk, clear, ("2026-12-17T00:00Z/PT5H", 100)), expected)

    def test_count_only_the_part_between_dusk_and_eastern_midnight(self):
        # Twenty minutes overcast and six hours clear. The next morning is unrelated.
        rows = [("2026-12-16T20:00Z/PT3H", 100), ("2026-12-16T23:00Z/PT9H", 0)]
        self.assertEqual(forecast("2026-12-16T17:40-05:00", *rows), {"percent": 5, "label": "Clear"})

    def test_summer_offset_and_values_touching_but_outside_the_window(self):
        rows = [("2026-07-14T23:00Z/PT2H", 0), ("2026-07-15T01:00Z/PT3H", 75),
                ("2026-07-15T04:00Z/P1D", 0)]
        self.assertEqual(forecast("2026-07-14T21:00-04:00", *rows), {"percent": 75, "label": "Cloudy"})

    def test_minute_and_day_durations_use_the_same_local_window(self):
        rows = [("2026-12-16T23:00Z/PT90M", 100), ("2026-12-17T00:30Z/P1D", 0)]
        self.assertEqual(forecast("2026-12-16T18:00-05:00", *rows), {"percent": 25, "label": "Clear"})

    def test_missing_cloud_cover_is_not_zero_or_a_reason_to_drop_other_hours(self):
        dusk = "2026-12-16T18:00-05:00"
        unknown = ("2026-12-16T23:00Z/PT1H", None)
        self.assertEqual(forecast(dusk, unknown, ("2026-12-17T00:00Z/PT5H", 80)),
                         {"percent": 80, "label": "Cloudy"})
        self.assertIsNone(forecast(dusk, unknown))
        self.assertIsNone(forecast(dusk))
