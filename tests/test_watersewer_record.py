"""An incomplete ECHO report must not replace the last readable SDWIS snapshot."""
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_watersewer as water  # noqa: E402
from common import PROBLEM_RE  # noqa: E402

ENTRY = {"ViolationID": "sample", "CompliancePeriodBeginDate": "04/01/2026",
         "CompliancePeriodEndDate": "04/02/2026", "FederalRule": "Example",
         "ViolationCategoryDesc": "Example category", "Status": "Resolved"}
SAVED = {"pwsid": water.PWSID, "url": water.ECHO_PAGE, "data_as_of": "2026-10-01",
         "violations": [{"id": "sample", "begin": "2026-04-01", "end": "2026-04-02",
                          "category": "Example category", "rule": "Example", "status": "Resolved",
                          "resolved": None, "actions": []}]}


def report(rows, date="11/01/2026"):
    return {"SystemExtractDates": {"Dates": [{"EPASystem": "SDWIS", "SystemExtractDate": date}]},
            "ViolationsEnforcementActions": {"Sources": [{"Violations": rows}]}}


def publish(results, previous=SAVED):
    logs = []
    response = io.BytesIO(json.dumps({"Results": results}).encode())
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        manual = folder / "manual"
        manual.mkdir()
        info = {"page": "https://example.org/reports", "quality": {"year": 2025}, "sewer": {"fy": "2024-25"}}
        (manual / "watersewer.json").write_text(json.dumps(info))
        if previous is not None:
            (folder / "watersewer.json").write_text(json.dumps({"epa": previous}))
        with (patch.multiple(water, OUT=folder, MANUAL=manual, log=logs.append, ECHO_API="https://example.org/record",
                             page_links=lambda _: [("2026 Water Quality Report", "https://example.org/report")]),
              patch.object(water.urllib.request, "urlopen", return_value=response) as request,
              patch.object(water, "write_json") as saved):
            water.main()
            assert request.call_count == 1
            return saved.call_args.args[1], logs


class EchoRetentionTest(unittest.TestCase):
    def test_incomplete_results_do_not_erase_a_record_or_block_city_updates(self):
        for payload in ({}, {"ViolationsEnforcementActions": {}},
                        {**report([]), "ViolationsEnforcementActions": {"Sources": None}},
                        {**report([]), "ViolationsEnforcementActions": {"Sources": [{}]}},
                        report(None), report([], "02/30/2026"), report([], None)):
            with self.subTest(payload=payload):
                output, logs = publish(payload)
                self.assertEqual(output["epa"], SAVED)
                self.assertEqual(output["newer"][0]["what"], "2026 Water Quality Report")
                self.assertTrue(any(PROBLEM_RE.search(line) for line in logs))

    def test_a_delayed_extract_is_not_a_verified_removal(self):
        output, logs = publish(report([], "09/01/2026"))
        self.assertEqual(output["epa"], SAVED)
        self.assertTrue(any(PROBLEM_RE.search(line) for line in logs))

    def test_first_unreadable_response_is_unavailable_not_a_zero_record(self):
        self.assertIsNone(publish({}, previous=None)[0]["epa"])

    def test_a_complete_newer_empty_response_can_clear_prior_data(self):
        output, _ = publish(report([]))
        self.assertEqual(output["epa"]["violations"], [])
        self.assertEqual(output["epa"]["data_as_of"], "2026-11-01")

    def test_a_dated_violation_missing_its_id_cannot_be_silently_removed(self):
        partial = {key: value for key, value in ENTRY.items() if key != "ViolationID"}
        second = dict(ENTRY, ViolationID="other")
        for row in (partial, dict(partial, ViolationID="  "), dict(partial, ViolationID=None, EnforcementActions=[])):
            for batch in ([row], [row, second], [second, row]):
                with self.subTest(row=row, batch=batch):
                    output, logs = publish(report(batch))
                    self.assertEqual(output["epa"], SAVED)
                    self.assertTrue(any(PROBLEM_RE.search(line) for line in logs))
                    self.assertEqual(output["newer"][0]["what"], "2026 Water Quality Report")
        self.assertIsNone(publish(report([partial]), previous=None)[0]["epa"])

    def test_an_unrecognized_row_is_not_an_explicit_empty_list(self):
        for row in ({"Status": "Unknown"}, {"EnforcementActions": None}, dict(ENTRY, ViolationID=False)):
            with self.subTest(row=row):
                self.assertEqual(publish(report([row]))[0]["epa"], SAVED)

    def test_unlinked_orders_are_not_partial_violations(self):
        order = {"ViolationID": None, "ViolationCategoryDesc": "", "CompliancePeriodBeginDate": None,
                 "EnforcementActions": [{"EnforcementActionTypeDesc": "Example order"}]}
        for rows in ([order], [order, ENTRY], [ENTRY, order]):
            with self.subTest(rows=rows):
                output, _ = publish(report(rows))
                self.assertEqual(output["epa"]["data_as_of"], "2026-11-01")
                self.assertEqual(output["epa"]["violations"], SAVED["violations"] if ENTRY in rows else [])

    def test_a_legacy_order_without_a_violation_id_is_not_a_violation(self):
        output, _ = publish(report([{"EnforcementActions": []}, ENTRY]))
        self.assertEqual(output["epa"]["violations"], SAVED["violations"])
        self.assertEqual(output["epa"]["data_as_of"], "2026-11-01")

    def test_an_unreadable_date_cannot_silently_drop_a_violation_from_the_timeline(self):
        output, _ = publish(report([dict(ENTRY, CompliancePeriodBeginDate="pending")]))
        self.assertEqual(output["epa"], SAVED)

    def test_single_digit_month_and_day_keep_a_real_calendar_date(self):
        output, _ = publish(report([dict(ENTRY, CompliancePeriodBeginDate="4/1/2026")], "11/1/2026"))
        self.assertEqual(output["epa"]["violations"][0]["begin"], "2026-04-01")
        self.assertEqual(output["epa"]["data_as_of"], "2026-11-01")

    def test_nonexistent_sources_do_not_prove_a_clean_record(self):
        for sources in ([], [{"Violations": []}, {}]):
            data = {**report([]), "ViolationsEnforcementActions": {"Sources": sources}}
            self.assertEqual(publish(data)[0]["epa"], SAVED)

    def test_saved_copy_from_another_system_is_not_used_as_fallback(self):
        old = dict(SAVED, pwsid="OTHER")
        output, _ = publish({"ViolationsEnforcementActions": None}, previous=old)
        self.assertIsNone(output["epa"])

    def test_missing_category_used_by_the_notice_cannot_erase_the_previous_details(self):
        output, _ = publish(report([dict(ENTRY, ViolationCategoryDesc=None)]))
        self.assertEqual(output["epa"], SAVED)

    def test_a_same_day_replacement_is_valid(self):
        changed = dict(ENTRY, FederalRule="Updated example")
        output, _ = publish(report([changed], "10/01/2026"))
        self.assertEqual(output["epa"]["violations"][0]["rule"], "Updated example")

    def test_empty_row_is_not_an_explicit_empty_list(self):
        self.assertEqual(publish(report([{}]))[0]["epa"], SAVED)

    def test_invalid_saved_record_is_not_restored(self):
        for rows in ([None], [{"begin": "2026-04-01"}], [dict(SAVED["violations"][0], actions=None)]):
            with self.subTest(rows=rows):
                self.assertIsNone(publish({}, previous=dict(SAVED, violations=rows))[0]["epa"])
