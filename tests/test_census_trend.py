"""The historical series must use Kannapolis rows with usable ACS values."""
import io
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_census as census  # noqa: E402


HEADER = [*census.TREND_VARS.values(), "state", "place"]
CITY = ["50000", "70000", "210000", "1100", "48000", "6000", "37", "35200"]


def historical(records):
    with (patch.object(census, "os", SimpleNamespace(environ={"CENSUS_API_KEY": "fixture"})),
          patch.object(census.urllib.request, "urlopen",
                       side_effect=lambda *_a, **_kw: io.BytesIO(json.dumps(records).encode()))):
        return census.trend()


class TrendTests(unittest.TestCase):
    def test_choose_city_by_geography_and_header_not_position(self):
        other = ["14", *CITY[1:-1], "12345"]
        for entries in ([HEADER, other, CITY], [HEADER, CITY, other]):
            rows = historical([r[::-1] for r in entries])
            self.assertEqual([row["years"] for row in rows], ["2010-2014", "2015-2019", "2020-2024"])
            for row in rows:
                self.assertEqual((row["population"], row["poverty_rate"]), (50000, 12.5))

    def test_missing_or_ambiguous_geography_is_not_our_city(self):
        for rows in ([HEADER, [*CITY[:-2], "38", "35200"]],
                     [HEADER, CITY, ["8", *CITY[1:]]], [HEADER[:-2], CITY[:-2]]):
            with self.subTest(rows=rows), self.assertRaises(RuntimeError):
                historical(rows)

    def test_unavailable_or_inconsistent_estimates_are_not_data(self):
        for column, value in [(1, "-666666666"), (2, None), (3, False), (0, "20.5"),
                              (5, "48001"), (5, "NaN"), (4, "0")]:
            row = CITY.copy()
            row[column] = value
            with self.subTest(column=column, value=value), self.assertRaises(RuntimeError):
                historical([HEADER, row])
        self.assertEqual(historical([HEADER, [*CITY[:5], "0", *CITY[6:]]])[0]["poverty_rate"], 0)

    def test_disabled_trend_never_requests_data(self):
        with (patch.object(census, "os", SimpleNamespace(environ={})),
              patch.object(census.urllib.request, "urlopen") as request):
            self.assertIsNone(census.trend())
            request.assert_not_called()
