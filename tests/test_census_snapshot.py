"""A partial ACS release must not manufacture percentages or replace a usable comparison."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_census as census  # noqa: E402
import common  # noqa: E402


def area():
    cells = {
        "B01003": {1: 1000.0}, "B01002": {1: 36.9}, "B19013": {1: 70000},
        "B25077": {1: 200000}, "B25064": {1: 1200},
        "B17001": {1: 900, 2: 108}, "B25003": {1: 400, 2: 260},
        "B15003": {1: 700, 22: 112, 23: 28, 24: 0, 25: 7},
        "B08301": {1: 400, 3: 300, 4: 20, 21: 50},
        "B03002": {1: 1000, 3: 550, 4: 190, 5: 15, 6: 50, 7: 0, 8: 15, 9: 30, 12: 150},
        "B01001": {**dict.fromkeys([3, 4, 5, 6, 27, 28, 29, 30], 25),
                   **dict.fromkeys([*range(20, 26), *range(44, 50)], 10)},
    }
    return {table: {"estimate": {f"{table}{n:03d}": v for n, v in values.items()}}
            for table, values in cells.items()}


def report():
    return {"release": {"name": "ACS 2024 5-year", "years": "2020-2024"},
            "data": {geo: area() for geo in census.GEOS}}


def publish(raw, *, reject=False):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        stored = root / "census.json"
        previous = '{"release":"previous"}'
        stored.write_text(previous)
        with (patch.multiple(common, ROOT=root, OUT=root), patch.object(census, "fetch", return_value=raw),
              patch.object(census, "trend", return_value=None)):
            try:
                census.main()
            except RuntimeError:
                if not reject:
                    raise
                assert stored.read_text() == previous, "last usable comparison changed"
            else:
                assert not reject, "published an incomplete comparison"
        return json.loads(stored.read_text())


class SnapshotTests(unittest.TestCase):
    def test_complete_snapshot_including_genuine_zeroes(self):
        result = publish(report())
        self.assertEqual(set(result["geographies"]), set(census.GEOS.values()))
        city = result["geographies"]["Kannapolis"]
        self.assertEqual(city["age"], {"Under 18": 20, "18 to 64": 68, "65 and over": 12})
        self.assertEqual(city["commute_people"]["Other"], 30)
        self.assertEqual(city["commute"]["Other"], 7.5)
        self.assertEqual(city["bachelors_plus_pct"], 21)
        self.assertEqual(city["race_ethnicity"]["Two or more / other"], 6)
        self.assertEqual(city["median_age"], 36.9)
        self.assertIsNone(result["city_moe"]["median_gross_rent"])
        self.assertIsNone(census.moe({}, "B25064", 1))

    def test_missing_comparison_geography_cannot_replace_last_copy(self):
        for geo in census.GEOS:
            with self.subTest(geo=geo):
                raw = report()
                del raw["data"][geo]
                publish(raw, reject=True)

    def test_missing_component_is_not_a_zero_or_a_larger_remainder(self):
        for cell in ["B01001003", "B01001049", "B15003022", "B08301021", "B03002009"]:
            with self.subTest(cell=cell):
                raw = report()
                del raw["data"][census.CITY][cell[:6]]["estimate"][cell]
                publish(raw, reject=True)

    def test_unavailable_or_invalid_measurements_do_not_become_counts(self):
        for value in [None, -666666666, False, float("nan"), float("inf"), 1.5]:
            with self.subTest(value=value):
                raw = report()
                raw["data"][census.CITY]["B08301"]["estimate"]["B08301004"] = value
                publish(raw, reject=True)

    def test_impossible_shares_do_not_become_negative_or_over_a_hundred(self):
        for cell, value in [("B01003001", 200), ("B08301001", 350), ("B17001002", 901), ("B15003001", 0)]:
            with self.subTest(cell=cell):
                raw = report()
                raw["data"][census.CITY][cell[:6]]["estimate"][cell] = value
                publish(raw, reject=True)

    def test_missing_margin_is_distinct_from_a_missing_estimate(self):
        raw = report()
        city = raw["data"][census.CITY]
        city["B19013"]["error"] = {"B19013001": 1200.0}
        city["B25064"]["error"] = {"B25064001": -666666666}
        city["B25077"]["error"] = None
        result = publish(raw)
        self.assertEqual(result["city_moe"], {"median_household_income": 1200,
                                             "median_home_value": None, "median_gross_rent": None})
        self.assertEqual(result["geographies"]["Kannapolis"]["median_gross_rent"], 1200)
