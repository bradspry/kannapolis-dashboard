"""USGS flow and calendar statistics are independent HTTP responses. Offline only."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_water as water  # noqa: E402
from common import PROBLEM_RE  # noqa: E402

DAY = dt.date(2026, 12, 31)
CFG = {"USGS_IV_URL": "https://example.org/iv",
       "USGS_SITES": {"North": {"site_no": "001", "lat": 0, "lon": 0},
                      "South": {"site_no": "002", "lat": 1, "lon": 1}}}
HEADER = ("# daily streamflow\nagency_cd\tsite_no\tparameter_cd\tmonth_nu\tday_nu\tbegin_yr\tend_yr\tp05_va\tp50_va\tp95_va\n"
          "5s\t15s\t5s\t2n\t2n\t4n\t4n\t10n\t10n\t10n\n")
NORTH = "USGS\t001\t00060\t12\t31\t1998\t2025\t0\t14\t28\n"
SOUTH = "USGS\t002\t00060\t12\t31\t1999\t2025\t0\t6\t12\n"
STATS = HEADER + NORTH + SOUTH
NEWER = "2026-12-30T23:50:00-05:00"
OLDER = "2026-12-31T04:35:00+00:00"


def measurement(value, timestamp=NEWER):
    return {"value": value, "dateTime": timestamp}


def series(site, *groups):
    return {"sourceInfo": {"siteCode": [{"value": site}]}, "values": [{"value": group} for group in groups]}


def read(rows, stats=STATS):
    calls = [json.dumps({"value": {"timeSeries": rows}}), stats]
    with patch.object(water, "get", side_effect=calls) as get, patch.object(water, "log") as log:
        result = water.usgs(CFG, DAY)
        assert get.call_count == 2
        return result, [call.args[0] for call in log.call_args_list]


class USGSReadingTest(unittest.TestCase):
    def test_statistics_unavailable_does_not_discard_a_healthy_live_flow(self):
        out, messages = read([series("001", [measurement("14")])], RuntimeError("daily statistics unavailable"))
        self.assertEqual(out["North"]["flow_cfs"], 14)
        self.assertIsNone(out["North"]["median_cfs"])
        self.assertIsNone(out["North"]["percentile"])
        self.assertTrue(any(PROBLEM_RE.search(x) for x in messages))

    def test_partial_statistics_table_does_not_discard_the_sibling_record(self):
        rows = [series("001", [measurement("14")]), series("002", [measurement("6")])]
        out, messages = read(rows, HEADER + "USGS\t001\t00060\t12\n" + SOUTH)
        self.assertEqual(out["North"]["flow_cfs"], 14)
        self.assertIsNone(out["North"]["percentile"])
        self.assertEqual(out["South"]["percentile"], 50)
        self.assertTrue(any(PROBLEM_RE.search(x) for x in messages))

    def test_wrong_document_loses_only_the_rank_and_reports_a_problem(self):
        out, messages = read([series("001", [measurement("14")])], "Statistics currently offline")
        self.assertEqual(out["North"]["flow_cfs"], 14)
        self.assertIsNone(out["North"]["percentile"])
        self.assertTrue(any(PROBLEM_RE.search(x) for x in messages))

    def test_missing_group_in_one_gauge_does_not_erase_a_valid_sibling(self):
        out, _ = read([series("001"), series("002", [measurement("0")])])
        self.assertIsNone(out["North"]["flow_cfs"])
        self.assertEqual(out["South"]["flow_cfs"], 0)
        self.assertEqual(out["South"]["percentile"], 5)

    def test_flow_order_uses_real_time_not_response_order_or_offset_text(self):
        recent, old = measurement("14"), measurement("20", OLDER)
        for records in ([series("001", [recent, old])], [series("001", [old], [recent])],
                        [series("001", [recent]), series("001", [old])]):
            with self.subTest(records=records):
                out, _ = read(records)
                self.assertEqual((out["North"]["flow_cfs"], out["North"]["at"]), (14, NEWER))
                self.assertEqual(out["North"]["percentile"], 50)

    def test_gap_at_latest_hour_does_not_replace_previous_valid_measurement(self):
        out, _ = read([series("001", [measurement("20", OLDER), measurement("-999999")])])
        self.assertEqual((out["North"]["flow_cfs"], out["North"]["at"]), (20, OLDER))
        self.assertEqual(out["North"]["record_years"], "1998–2025")

    def test_builder_keeps_new_flow_in_history_even_when_statistics_timeout(self):
        cfg = {**CFG, "LAKES": {}, "NOAA_LAKES": {}, "CUBE_LAKES": {}, "SUPPLY_SOURCES": [],
               "KANNAPOLIS_HUB": [], "EXISTING_CAPACITY_MGD": 1, "OWN_COLOR": "", "NEIGHBOR_COLOR": "",
               "UNVERIFIED_COLOR": "", "LAKE_URL": "", "CUBE_HYDRO_URL": ""}
        old = {"streams": [{"site_no": "001", "name": "North", "flow_cfs": 5, "percentile": 90}],
               "history": [{"date": "2026-12-30", "usgs:001": 5}]}
        series_data = [series("001", [measurement("14")]), series("002", [measurement("6")])]
        calls = [json.dumps({"value": {"timeSeries": series_data}}), RuntimeError("stats timeout")]
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            manual = folder / "manual"
            manual.mkdir()
            (manual / "water.json").write_text("{}")
            (folder / "water.json").write_text(json.dumps(old))
            with (patch.object(water, "get", side_effect=calls), patch.object(water, "write_json") as saved,
                  patch.multiple(water, OUT=folder, MANUAL=manual, repo_constants=lambda *_: cfg,
                                 kannapolis_today=lambda: DAY, city_lakes=lambda _: ({}, None),
                                 noaa=lambda _: {}, cube=lambda _: ({}, None), log=lambda _: None)):
                water.main()
            out = saved.call_args.args[1]
            self.assertEqual(out["history"][-1], {"date": DAY.isoformat(), "usgs:001": 14, "usgs:002": 6})
            self.assertEqual(out["streams"][0]["change_cfs"], 9)
            self.assertIsNone(out["streams"][0]["percentile"])
