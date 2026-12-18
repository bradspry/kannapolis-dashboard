"""Annual tax and debt histories must be usable regardless of input row order."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_budget as budget  # noqa: E402

DEBT = "debt_history.csv"
TAX = "tax_rate_history.csv"
SERVICE = "debt_service_fy2027.csv"


def tables():
    link = "https://example.org/annual.pdf"
    cite = {"source": "source Table 1", "source_url": link + "#page=4"}
    data = {
        "sources.csv": [dict(id="source", title="Annual", publisher="City", format="PDF",
                             url=link, used_for="Example", widgets="debt")],
        "general_fund_by_function.csv": [{**cite, "fiscal_year": "2027", "amount": "8"}],
        "general_fund_revenue.csv": [{**cite, "fiscal_year": "2027", "amount": "9"}],
        "funds_fy2027.csv": [{**cite, "fund": "General Fund", "amount": "8"}],
        SERVICE: [dict(cite, fund=fund, principal=str(total), interest="0", other="0")
                  for fund, total in budget.DEBT_SERVICE_FY2027.items()],
        TAX: [dict(cite, fiscal_year="2026", rate_per_100="0.55", assessed_value="", levy="10"),
              dict(cite, fiscal_year="2027", rate_per_100="0.56", assessed_value="2000", levy="")],
        DEBT: [dict(cite, fiscal_year=str(year), total_debt="1000", governmental_debt="700",
                    business_debt="300", debt_per_capita="10", debt_limit="5000", net_debt_applicable="900",
                    legal_debt_margin="4100", population="100") for year in [2024, 2025]],
    }
    return data


def build(data):
    with (patch.object(budget, "rows", side_effect=data.__getitem__),
          patch.object(budget, "write_json") as save):
        try:
            budget.main()
        except ValueError:
            save.assert_not_called()
            raise
        save.assert_called_once()
        assert save.call_args.args[0] == "budget.json"
        return save.call_args.args[1]


class BudgetHistoryTests(unittest.TestCase):
    def test_latest_fiscal_year_is_last_even_after_an_older_correction(self):
        data = tables()
        expected = build(data)
        for name in (TAX, DEBT):
            data[name].reverse()
        result = build(data)
        self.assertEqual(result, expected)
        self.assertEqual(result["tax_rate_history"][-1]["rate_per_100"], 0.56)
        self.assertEqual(result["debt_history"][-1]["fiscal_year"], 2025)

    def test_unreported_assessment_or_levy_is_not_zero_and_need_not_block(self):
        result = build(tables())
        self.assertIsNone(result["tax_rate_history"][0]["assessed_value"])
        self.assertIsNone(result["tax_rate_history"][1]["levy"])
        self.assertEqual(result["debt_service_fy2027"][0]["interest"], 0)
        self.assertEqual(result["general_fund_revenue"][0]["amount"], 9)

    def test_empty_or_duplicate_annual_history_is_not_published(self):
        for name in (TAX, DEBT):
            for case in ("empty", "duplicate", "missing year"):
                data = tables()
                if case == "duplicate":
                    data[name].append(data[name][0].copy())
                elif case == "empty":
                    data[name].clear()
                else:
                    data[name][0]["fiscal_year"] = ""
                with self.subTest(name=name, case=case), self.assertRaisesRegex(ValueError, name):
                    build(data)

    def test_gaps_in_required_numbers_do_not_replace_the_current_history(self):
        for name, key in [(TAX, "rate_per_100"), (TAX, "assessed_value"), (DEBT, "population"),
                          (DEBT, "governmental_debt")]:
            data = tables()
            data[name][-1][key] = ""
            with self.subTest(name=name, key=key), self.assertRaisesRegex(ValueError, name):
                build(data)

    def test_government_and_business_debt_must_reconcile_to_published_total(self):
        data = tables()
        data[DEBT][1]["business_debt"] = "299"
        with self.assertRaisesRegex(ValueError, "debt_history.csv.*2025"):
            build(data)

    def test_extra_fund_cannot_escape_the_ordinance_cross_check(self):
        data = tables()
        data[SERVICE].append(dict(data[SERVICE][0], fund="Unknown Fund", principal="5"))
        with self.assertRaisesRegex(ValueError, SERVICE):
            build(data)
