"""Validate the holiday calendars independently before publishing the pickup data."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_waste as waste  # noqa: E402
from common import PROBLEM_RE  # noqa: E402


class Today(dt.date):
    @classmethod
    def today(cls):
        return cls(2026, 12, 16)


def holiday(day):
    return {"date": day, "name": "Example"}


def refresh(delay, yard, season=None):
    info = {"delay_holidays": delay, "yard_holidays": yard,
            "leaf_season": season or {"start": "2026-11-02", "end": "2027-01-15"},
            "missed": {"email": "pickup@example.org", "phone": "example"}}
    logs = []
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "waste.json").write_text(json.dumps(info))
        with (patch.multiple(waste, MANUAL=folder, log=logs.append, dt=SimpleNamespace(date=Today, timedelta=dt.timedelta)),
              patch.object(waste, "write_json") as save):
            try:
                waste.main()
            except ValueError:
                save.assert_not_called()
                raise
            save.assert_called_once()
            return save.call_args.args[1], [line for line in logs if PROBLEM_RE.search(line)]


class WasteCalendarTest(unittest.TestCase):
    def test_another_calendar_cannot_hide_expiring_holidays(self):
        old, new = [holiday("2026-12-25")], [holiday("2027-12-24")]
        for delay, yard, key in ((old, new, "delay_holidays"), (new, old, "yard_holidays")):
            with self.subTest(key=key):
                _, warnings = refresh(delay, yard)
                self.assertTrue(any(key in line and "2026-12-25" in line for line in warnings))

    def test_order_and_identical_repeats_do_not_change_a_holiday_span(self):
        first, last = holiday("2027-12-23"), holiday("2027-12-24")
        data, warnings = refresh([last, first], [last, first, last])
        self.assertEqual(data["yard_holidays"], [first, last])
        self.assertEqual(data["delay_holidays"], [first, last])
        self.assertFalse(warnings)

    def test_an_empty_list_cannot_masquerade_as_a_complete_schedule(self):
        rows = [holiday("2027-12-24")]
        for delay, yard in (([], rows), (rows, []), ([], [])):
            with self.subTest(delay=delay, yard=yard), self.assertRaises(ValueError):
                refresh(delay, yard)

    def test_ambiguous_duplicate_on_one_calendar_does_not_publish(self):
        row = holiday("2027-12-24")
        with self.assertRaises(ValueError):
            refresh([row], [row, dict(row, name="Another label")])

    def test_dates_are_real_dash_separated_calendar_days(self):
        dates = [holiday("2027-12-24")]
        for value in ("20261225", "2026-02-30"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                refresh(dates, [holiday(value)])
        with self.assertRaises(ValueError):
            refresh(dates, dates, season={"start": "20261102", "end": "2027-01-15"})

    def test_distinct_calendars_can_share_a_day_with_different_names(self):
        row = holiday("2027-12-24")
        result, warnings = refresh([row], [dict(row, name="Yard closure")])
        self.assertFalse(warnings)
        self.assertEqual(result["yard_holidays"][0]["name"], "Yard closure")
