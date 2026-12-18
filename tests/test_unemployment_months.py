"""BLS refresh: only comparable months and counts reach the generated local snapshot."""
import datetime as dt
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_unemployment as labor  # noqa: E402
import common  # noqa: E402

CITY = labor.AREAS["kannapolis"][1]
COUNTS = labor.COUNTS
PREV = {"latest": "2026-10", "released": "2026-12-01",
        "areas": [{"id": "kannapolis", "series": CITY, "rates": [{"month": "2026-10", "rate": 3.4}]}]}


def point(value="3.4", period="M10", year="2026", preliminary=False):
    return {"year": year, "period": period, "value": value, "footnotes": [{"code": "P"}] if preliminary else [{}]}


def series(rows, sid=CITY):
    return {"seriesID": sid, "data": rows}


def counts(month="M10"):
    return [series([point(value, month)], COUNTS[name]) for name, value in
            (("unemployed", "34"), ("employed", "966"), ("labor_force", "1000"))]


def run(batch, previous=PREV, reject=False, *, today=dt.date(2026, 12, 31)):
    reply = {"status": "REQUEST_SUCCEEDED", "Results": {"series": batch}}
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        path = folder / "unemployment.json"
        path.write_text(json.dumps(previous))
        saved = path.read_bytes()
        logs = []
        with (patch.multiple(common, OUT=folder, ROOT=folder, log=logs.append, kannapolis_today=lambda: today),
              patch.multiple(labor, OUT=folder, log=logs.append),
              patch.object(labor.urllib.request, "urlopen", return_value=io.BytesIO(json.dumps(reply).encode())) as read):
            try:
                labor.main()
            except RuntimeError:
                if not reject:
                    raise
            else:
                assert not reject, "unexpected publication"
            assert read.call_count == 1
            body = json.loads(read.call_args.args[0].data)
            assert body["startyear"] == str(today.year - 2) and body["endyear"] == str(today.year)
            if reject:
                assert path.read_bytes() == saved, "last good snapshot changed"
            return json.loads(path.read_text()), logs


class LaborMonthTest(unittest.TestCase):
    def test_valid_rate_without_current_counts_is_publishable(self):
        result, _ = run([series([point(preliminary=True)])] + counts("M09"))
        self.assertEqual(result["counts"], dict.fromkeys(COUNTS))
        self.assertEqual(result["latest"], "2026-10")
        self.assertTrue(result["preliminary"])

    def test_same_month_revision_keeps_its_original_release_date(self):
        result, _ = run([series([point("3.5")])] + counts())
        self.assertEqual(result["released"], "2026-12-01")
        self.assertEqual(result["areas"][0]["rates"], [{"month": "2026-10", "rate": 3.5}])
        self.assertEqual(result["counts"]["unemployed"], 34)

    def test_old_city_batch_cannot_be_announced_as_a_new_release(self):
        run([series([point(period="M09")])] + counts("M09"), reject=True)

    def test_missing_annual_and_non_monthly_periods_do_not_replace_city_month(self):
        rows = [point(), point("-", "M11"), point("3.8", "M13"), point("3.9", "M14"), point("1", "M00")]
        result, _ = run([series(rows)] + counts())
        self.assertEqual(result["areas"][0]["rates"], [{"month": "2026-10", "rate": 3.4}])

    def test_conflicting_same_month_values_are_not_resolved_by_input_order(self):
        for values in (["3.4", "4.4"], ["4.4", "3.4"]):
            with self.subTest(values=values):
                run([series([point(x) for x in values])] + counts(), reject=True)

    def test_matching_values_collapse_and_final_wins_in_either_order(self):
        first, last = point(preliminary=True), point()
        for rows in ([first, last], [last, first]):
            result, _ = run([series(rows)] + counts())
            self.assertFalse(result["preliminary"])
            self.assertEqual(result["areas"][0]["rates"], [{"month": "2026-10", "rate": 3.4}])

    def test_nonfinite_and_impossible_rates_never_reach_json(self):
        for value in ("NaN", "Inf", "-1", "101", True):
            with self.subTest(value=value):
                run([series([point(value)])] + counts(), reject=True)

    def test_fractional_or_negative_people_are_not_truncated(self):
        for value in ("-1", "34.9"):
            with self.subTest(value=value):
                run([series([point()]), series([point(value)], COUNTS["unemployed"])] + counts()[1:], reject=True)

    def test_absent_previous_object_allows_clean_recovery(self):
        result, _ = run([series([point()])] + counts(), previous=[])
        self.assertEqual(result["latest"], "2026-10")

    def test_comparison_areas_can_legitimately_lead_or_lag_the_city(self):
        us, county = labor.AREAS["us"][1], labor.AREAS["rowan"][1]
        result, _ = run([series([point()]), series([point(period="M11")], us), series([point(period="M09")], county)] + counts())
        self.assertEqual(result["latest"], "2026-10")
        self.assertEqual(result["areas"][-1]["rates"][0]["month"], "2026-11")
        self.assertEqual(result["areas"][2]["rates"][0]["month"], "2026-09")

    def test_new_release_uses_kannapolis_day_and_retains_prior_gap(self):
        values = [point("3.8", "M11"), point(), point("-", "M10", "2025"), point("4.2", "M10", "2024")]
        result, _ = run([series(values)] + counts("M11"))
        self.assertEqual((result["latest"], result["released"], result["fetched"]), ("2026-11", "2026-12-31", "2026-12-31"))
        self.assertEqual([x["month"] for x in result["areas"][0]["rates"]], ["2024-10", "2026-10", "2026-11"])

    def test_future_month_is_not_new_city_data(self):
        run([series([point(period="M01", year="2027")])] + counts(), reject=True)

    def test_zero_and_a_missing_individual_count_are_not_confused(self):
        result, _ = run([series([point("0")]), series([point("0")], COUNTS["unemployed"])])
        self.assertEqual(result["counts"], {"unemployed": 0, "employed": None, "labor_force": None})

    def test_repeated_series_do_not_erase_earlier_months(self):
        result, _ = run([series([point(period="M10")]), series([point(period="M09")])] + counts())
        self.assertEqual([x["month"] for x in result["areas"][0]["rates"]], ["2026-09", "2026-10"])

    def test_orphaned_month_without_saved_city_rate_cannot_block_a_valid_refresh(self):
        for previous in ({"latest": "2026-11"}, {**PREV, "latest": "2026-11"}, {**PREV, "areas": [None], "latest": "2026-11"}):
            with self.subTest(previous=previous):
                result, _ = run([series([point()])] + counts(), previous=previous)
                self.assertEqual(result["latest"], "2026-10")

    def test_lagging_batch_still_detected_when_same_month_national_rate_arrives(self):
        us = labor.AREAS["us"][1]
        run([series([point(period="M09")]), series([point(period="M10")], us)] + counts("M09"), reject=True)


class LaborYearBoundary(unittest.TestCase):
    january = dt.date(2027, 1, 1)

    def area(self, *pairs, key="kannapolis"):
        return {"id": key, "series": labor.AREAS[key][1],
                "rates": [{"month": month, "rate": rate} for month, rate in pairs]}

    def test_same_release_keeps_the_comparison_when_the_query_year_changes(self):
        # No October 2025 reading. October 2024 is still needed by yearChange.
        archive = self.area(("2024-09", 3.1), ("2024-10", 3.2), ("2024-12", 3.0), ("2025-11", 3.6), ("2026-10", 3.4))
        prev = {**PREV, "areas": [archive]}
        batch = [series([point(), point("3.7", "M11", "2025")])]
        result, _ = run(batch, prev, today=self.january)
        self.assertEqual(result["areas"][0]["rates"], [
            {"month": "2024-10", "rate": 3.2}, {"month": "2024-12", "rate": 3.0},
            {"month": "2025-11", "rate": 3.7}, {"month": "2026-10", "rate": 3.4}])
        self.assertEqual((result["latest"], result["released"]), ("2026-10", PREV["released"]))
        repeated, _ = run(batch, result, today=self.january)
        self.assertEqual(result, repeated)

    def test_prune_by_release_month_and_never_fill_holes_inside_the_request(self):
        prev = {**PREV, "areas": [self.area(("2024-10", 3.2), ("2024-11", 3.6), ("2025-11", 3.8))]}
        moved, _ = run([series([point("4.2", "M11")])], prev, today=self.january)
        self.assertEqual(moved["areas"][0]["rates"], [{"month": "2024-11", "rate": 3.6}, {"month": "2026-11", "rate": 4.2}])
        latest, _ = run([series([point("4.1", "M01", "2027")])], moved, today=dt.date(2027, 2, 1))
        self.assertEqual(latest["areas"][0]["rates"], [{"month": "2027-01", "rate": 4.1}])

    def test_only_exact_matching_series_with_fresh_data_can_reuse_history(self):
        rowan = self.area(("2024-10", 3.1), key="rowan")
        missing = self.area(("2024-10", 3.2), key="nc")
        mismatch = {**self.area(("2024-10", 3.3)), "series": "previous series"}
        prev = {**PREV, "areas": [rowan, None, missing, mismatch]}
        batch = [series([point()]), series([point("3.6")], rowan["series"])]
        result, _ = run(batch, prev, today=self.january)
        rates = {a["id"]: a["rates"] for a in result["areas"]}
        self.assertEqual(rates["kannapolis"], [{"month": "2026-10", "rate": 3.4}])
        self.assertEqual(rates["rowan"], [{"month": "2024-10", "rate": 3.1}, {"month": "2026-10", "rate": 3.6}])
        self.assertEqual(rates["nc"], [])

    def test_bad_history_neither_invents_comparisons_nor_blocks_a_good_read(self):
        old = self.area(("2024-10", 3.2), ("2024-10", 3.8), ("2024-11", True), ("2024-12", -1), ("2024-13", 4.1))
        old["rates"].append(None)
        for prev in ({}, {"areas": None}, {"areas": [old]}, {"areas": [dict(old, rates=None)]}):
            with self.subTest(prev=prev):
                result, _ = run([series([point()])], prev, today=self.january)
                self.assertEqual(result["areas"][0]["rates"], [{"month": "2026-10", "rate": 3.4}])
