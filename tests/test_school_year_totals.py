"""Only synthetic school-year aggregates; no student-level, directory or network information."""
import csv
import json
import sys
import unittest
from io import StringIO
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_homeless as hm  # noqa: E402


class YearlyTotals(unittest.TestCase):
    def setUp(self):
        self.lea, self.enr, self.pop, self.res = [], [], [], []
        for year in (2021, 2022):
            dates = {"school_year_start": str(year), "school_year": f"{year}-{year+1}"}
            for id_, n in (("a", 12), ("b", 7)):
                key = {**dates, "leaid": id_}
                self.lea.append(dict(key, homeless_enrolled=str(n), homeless_status="reported",
                                     children_5_17_poverty="90", saipe_poverty_rate_pct="10.2"))
                self.enr.append(dict(key, enrollment="1000"))
                self.pop.append(dict(key, pop_total="3400", pop_5_17="1100"))
            for place, count in (("Family", 15), ("Shelter", 4)):
                self.res.append(dict(dates, residence=place, residence_detail=place, students=str(count)))
        self.files = {"lea_homeless": self.lea, "lea_enrollment": self.enr,
                      "lea_population": self.pop, "state_residence": self.res}

    def src(self, repo, path):
        data = self.files[path.removeprefix(hm.P).removesuffix(".csv")]
        text = StringIO()
        writer = csv.DictWriter(text, fieldnames=list(data[0]))
        writer.writeheader()
        writer.writerows(data)
        return text.getvalue()

    def collect(self):
        cfg = {"DISTRICTS": {d: {"name": d, "short": d} for d in ("a", "b")}, "COVID_YEARS": []}
        manual = MagicMock()
        manual.__truediv__.return_value.read_text.return_value = json.dumps(
            {"liaisons": {}, "directory": None, "state": {}, "checked": None})
        with patch.object(hm, "repo_constants", return_value=cfg), patch.object(hm, "repo_file", self.src), \
                patch.object(hm, "MANUAL", manual), patch.object(hm, "log"), patch.object(hm, "write_json") as put:
            self.put = put
            hm.main()
            put.assert_called_once()
            name, out = put.call_args.args
            self.assertEqual(name, "homeless.json")
            return out

    def test_a_late_start_cannot_relabel_other_districts_results(self):
        self.lea.pop(1)  # B first reports in the second year
        result = self.collect()
        a, b = result["districts"]
        self.assertEqual([y["year"] for y in a["years"]], ["2021-2022", "2022-2023"])
        self.assertEqual([y["year"] for y in b["years"]], [y["year"] for y in a["years"]])
        self.assertEqual([y["students"] for y in b["years"]], [None, 7])
        self.assertIsNone(b["years"][0]["per_1000_enrolled"])
        self.assertEqual(b["years"][1]["per_1000_enrolled"], 7.0)

    def test_missing_year_in_first_district_does_not_hide_the_others(self):
        self.lea.pop(-2)  # A has not yet reported its second year
        self.lea[-1]["homeless_enrolled"] = "0"
        self.lea.reverse()
        result = self.collect()
        a, b = result["districts"]
        self.assertEqual(result["latest"], "2021-2022")  # latest actual first-district input
        self.assertEqual([y["students"] for y in a["years"]], [12, None])
        self.assertEqual([y["students"] for y in b["years"]], [7, 0])
        self.assertEqual([y["year"] for y in a["years"]], [y["year"] for y in b["years"]])
        self.assertEqual([y["start"] for y in a["years"]], [2021, 2022])
        self.assertEqual(b["years"][1]["per_1000_enrolled"], 0)

    def test_an_internal_gap_is_not_a_zero_or_a_shifted_observation(self):
        for rows in self.files.values():
            for raw in rows[:2]:
                rows.append({**raw, "school_year_start": "2023", "school_year": "2023-2024"})
        self.lea.pop(3)
        self.lea[-1]["homeless_enrolled"] = "9"
        self.lea.reverse()
        result = self.collect()
        a, b = result["districts"]
        self.assertEqual([y["students"] for y in a["years"]], [12, 12, 12])
        self.assertEqual([y["students"] for y in b["years"]], [7, None, 9])
        self.assertEqual([y["per_1000_enrolled"] for y in b["years"]], [7, None, 9])
        self.assertEqual([y["year"] for y in a["years"]], [y["year"] for y in b["years"]])
        self.assertEqual(b["years"][0].keys(), b["years"][1].keys())
        self.assertIsNone(b["years"][1]["status"])
        self.assertEqual(b["years"][2]["status"], "reported")

    def test_misaligned_year_and_chart_coordinates_do_not_replace_the_last_copy(self):
        self.lea[1]["school_year_start"] = "2022"
        with self.assertRaises(ValueError):
            self.collect()
        self.put.assert_not_called()

    def test_exact_repeat_rows_leave_state_total_and_rates_intact(self):
        expected = self.collect()
        self.assertEqual(expected["state"][-1]["students"], 19)
        self.assertEqual(expected["state"][-1]["per_1000_enrolled"], 9.5)
        for feed in self.files.values():
            feed.append(feed[-1].copy())
        self.assertEqual(self.collect(), expected)

    def test_distinct_details_add_to_the_same_display_group_in_either_order(self):
        self.res.append({**self.res[-1], "residence_detail": "Shelter annex", "students": "6"})
        for _ in range(2):
            state = self.collect()["state"][-1]
            self.assertEqual(state["residence"], {"Family": 15, "Shelter": 10})
            self.assertEqual(state["students"], 25)
            self.res.reverse()

    def test_missing_detail_does_not_erase_a_reported_sibling(self):
        self.res.append({**self.res[-1], "residence_detail": "Shelter annex", "students": ""})
        for _ in range(2):
            state = self.collect()["state"][-1]
            self.assertEqual(state["residence"]["Shelter"], 4)
            self.assertEqual(state["students"], 19)
            self.res.reverse()

    def test_conflicting_duplicate_totals_do_not_overwrite_saved_data(self):
        for feed, field in ((self.res, "students"), (self.enr, "enrollment"), (self.lea, "homeless_enrolled"),
                            (self.pop, "pop_5_17")):
            with self.subTest(column=field):
                feed.append({**feed[-1], field: "51"})
                try:
                    with self.assertRaises(ValueError):
                        self.collect()
                    self.put.assert_not_called()
                finally:
                    feed.pop()

    def test_an_unreported_state_year_is_not_a_zero(self):
        self.res[-1]["students"] = self.res[-2]["students"] = ""
        out = self.collect()
        self.assertIsNone(out["state"][-1]["students"])
        self.assertIsNone(out["state"][-1]["per_1000_enrolled"])
        self.assertEqual(out["state"][0]["students"], 19)

    def test_reported_zero_remains_zero_per_thousand(self):
        self.res[-1]["students"] = self.res[-2]["students"] = "0"
        state = self.collect()["state"][-1]
        self.assertEqual((state["students"], state["per_1000_enrolled"]), (0, 0))

    def test_partially_reported_categories_follow_the_existing_sum_convention(self):
        self.res[-1]["students"] = ""
        self.assertEqual(self.collect()["state"][-1]["students"], 15)

    def test_unusable_values_do_not_make_non_numeric_rates(self):
        for raw in ("NaN", "Infinity", "-1", "", "not reported"):
            with self.subTest(raw=raw):
                self.assertIsNone(hm.num(raw))
        self.assertEqual(hm.num("10.2"), 10.2)

    def test_a_missing_configured_district_does_not_write_an_unrenderable_snapshot(self):
        self.lea[:] = [r for r in self.lea if r["leaid"] != "a"]
        with self.assertRaises(ValueError):
            self.collect()
        self.put.assert_not_called()

    def test_no_usable_state_series_never_replaces_the_stored_snapshot(self):
        for y in self.res:
            y["students"] = ""
        with self.assertRaises(ValueError):
            self.collect()
        self.put.assert_not_called()


if __name__ == "__main__":
    unittest.main()
