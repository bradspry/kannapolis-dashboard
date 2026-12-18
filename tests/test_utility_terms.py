"""Synthetic calculator inputs only; no billing account, payments, or network."""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_utility as utility  # noqa: E402


def fixture():
    return {
        "terms": {"past_due_day": 10, "late_fee_day": 15, "disconnect_day": 35,
                  "late_fee_rate": 0.08, "late_fee_max": 5},
        "card_fee": {"minimum": 1.25, "rate": 0.025},
    }


class UtilityTerms(unittest.TestCase):
    def publish(self, data):
        manual = MagicMock()
        manual.__truediv__.return_value.read_text.return_value = json.dumps(data)
        with patch.object(utility, "MANUAL", manual), patch.object(utility, "write_json") as self.writer:
            utility.main()

    def reject(self, data):
        with self.assertRaises(ValueError):
            self.publish(data)
        self.writer.assert_not_called()

    def test_numeric_inputs_keep_both_calculators_unchanged(self):
        for minimum in (0, 1.25, 3):
            data = fixture()
            data["card_fee"]["minimum"] = minimum
            self.publish(data)
            self.writer.assert_called_once_with("utility.json", data)

    def test_quoted_offsets_cannot_concatenate_with_the_bill_day(self):
        data = fixture()
        for key in ("past_due_day", "late_fee_day", "disconnect_day"):
            data["terms"][key] = str(data["terms"][key])
        self.reject(data)

    def test_invalid_offsets_do_not_overwrite_the_old_snapshot(self):
        for key, value in (("past_due_day", -1), ("past_due_day", True), ("late_fee_day", 14.5),
                           ("late_fee_day", 10), ("disconnect_day", "35")):
            with self.subTest(field=key, value=value):
                data = fixture()
                data["terms"][key] = value
                self.reject(data)

    def test_unusable_fee_values_are_not_published_as_calculator_inputs(self):
        for section, key, value in (("card_fee", "minimum", "1.25"), ("card_fee", "minimum", None),
                                    ("card_fee", "minimum", -1), ("card_fee", "rate", True),
                                    ("terms", "late_fee_rate", "0.08"), ("terms", "late_fee_max", -1)):
            with self.subTest(field=key, value=value):
                data = fixture()
                data[section][key] = value
                self.reject(data)


if __name__ == "__main__":
    unittest.main()
