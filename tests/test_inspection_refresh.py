"""Restaurant-grade updates using synthetic CSV rows only."""
import csv
import io
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_inspections as inspections  # noqa: E402
import common  # noqa: E402


FIELDS = ["Establishment Type", "State ID#", "Premises Name", "Premise Address 1", "Premise Address 2",
          "Premise ZIP", "Inspection Date", "Final Score", "Grade"]
CURRENT = ["1 - Restaurant", "12", "NEW NAME", "10 Main", "", "28083", "12/14/2026", "95.5", "A"]
OLDER = ["2 - Food stand", "12", "OLD NAME", "15 Main", "", "28083", "09/14/2026", "89", "B"]


def table(*rows, header=FIELDS):
    text = io.StringIO()
    csv.writer(text).writerows([header, *rows])
    return text.getvalue()


def refresh(content):
    with (patch.object(inspections, "export", return_value=content),
          patch.object(inspections, "write_json") as writer,
          patch.object(inspections, "log") as log):
        inspections.main()
    problem = any(common.PROBLEM_RE.search(call.args[0]) for call in log.call_args_list)
    if not writer.called:
        return None, problem
    writer.assert_called_once()
    filename, data = writer.call_args.args
    assert filename == "inspections.json"
    return data, problem


class InspectionRefreshTests(unittest.TestCase):
    def test_empty_or_unreadable_export_cannot_replace_last_copy(self):
        for text in ("", table(), table(CURRENT, header=["Type", *FIELDS[1:]]),
                     table([*CURRENT[:6], "unavailable", "92", "A"]),
                     table(CURRENT, OLDER[:4]), table(CURRENT, header=[*FIELDS[:-1], "Final Score"])):
            with self.subTest(text=text):
                self.assertEqual(refresh(text), (None, True))

    def test_latest_inspection_supplies_name_address_and_type_in_both_orders(self):
        for rows in [(OLDER, CURRENT), (CURRENT, OLDER)]:
            with self.subTest(rows=rows):
                data, problem = refresh(table(*rows))
                self.assertFalse(problem)
                [place] = data["places"]
                self.assertEqual((place["name"], place["address"], place["kind"]), ("New Name", "10 Main", "Restaurant"))
                self.assertEqual([row["score"] for row in place["inspections"]], [95.5, 89])

    def test_no_grade_is_reassigned_to_a_different_name_on_an_unscored_row(self):
        unscored = [*CURRENT[:7], "", ""]
        for records in ([unscored, OLDER], [OLDER, unscored]):
            data, warning = refresh(table(*records))
            self.assertFalse(warning)
            [place] = data["places"]
            self.assertEqual((place["name"], place["inspections"][0]["grade"]), ("Old Name", "B"))
        [place] = refresh(table(unscored))[0]["places"]
        self.assertEqual((place["name"], place["inspections"][0]["score"]), ("New Name", None))

    def test_six_most_recent_scored_rows_survive(self):
        records = [[*CURRENT[:6], f"{month:02}/14/2026", *CURRENT[7:]] for month in range(1, 10)]
        [place] = refresh(table(*records))[0]["places"]
        self.assertEqual([r["date"] for r in place["inspections"]],
                         [f"2026-{m:02}-14" for m in range(9, 3, -1)])

    def test_blank_ids_and_nonnumeric_placeholders_do_not_create_an_extra_place(self):
        for key, score in [(" ", "90"), ("13", "NaN"), ("13", "Infinity")]:
            with self.subTest(key=key, score=score):
                other = [OLDER[0], key, *OLDER[2:7], score, "A"]
                data, problem = refresh(table(other, CURRENT))
                self.assertEqual([p["id"] for p in data["places"]], ["12"])
                self.assertTrue(problem)

    def test_valid_nonfood_rows_still_are_not_inspections_of_a_restaurant(self):
        data, problem = refresh(table(["9 - Other", *OLDER[1:]], CURRENT))
        self.assertFalse(problem)
        self.assertEqual(data["places"][0]["inspections"],
                         [{"date": "2026-12-14", "score": 95.5, "grade": "A"}])
