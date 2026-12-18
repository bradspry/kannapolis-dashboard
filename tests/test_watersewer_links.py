"""Report links should follow the same annual titles cited by the City data snapshot."""
import io
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_watersewer as water  # noqa: E402

INFO = {"quality": {"year": 2025}, "sewer": {"fy": "2025-26"}}
PAGE = "https://example.org/department/reports"


def published(html):
    with patch.object(water.urllib.request, "urlopen", return_value=io.BytesIO(html.encode())):
        return water.newer_reports(INFO, water.page_links(PAGE))


class NewReportsTest(unittest.TestCase):
    def test_water_quality_annual_title(self):
        result = published('<a href="https://example.org/annual">2026 Annual Drinking Water Quality Report (NC ID 01-80-065)</a>')
        self.assertEqual(result, [{"what": "2026 Water Quality Report", "url": "https://example.org/annual"}])

    def test_wastewater_annual_title(self):
        result = published('<a href="https://example.org/sewer">Wastewater Collections System Annual Report FY 2026-27</a>')
        self.assertEqual(result, [{"what": "Wastewater Collections Report FY 2026-27", "url": "https://example.org/sewer"}])

    def test_existing_short_titles_still_work(self):
        html = ('<a href="https://example.org/b">Wastewater Annual Collections Report FY 2026-27</a>'
                '<a href="https://example.org/a">2026 Water Quality Report</a>')
        self.assertEqual(published(html), [{"what": "2026 Water Quality Report", "url": "https://example.org/a"},
                                           {"what": "Wastewater Collections Report FY 2026-27", "url": "https://example.org/b"}])

    def test_four_digit_fiscal_end_retains_the_correct_year(self):
        for fiscal in ("2026-2027", "2026 &ndash; 27", "2026–2027"):
            with self.subTest(fiscal=fiscal):
                html = f'<a href="https://example.org/r">Wastewater Annual Collections Report FY {fiscal}</a>'
                self.assertEqual(published(html), [{"what": "Wastewater Collections Report FY 2026-27",
                                                     "url": "https://example.org/r"}])

    def test_bad_or_partial_range_is_not_a_new_report(self):
        for fiscal in ("2026-20", "2026-2028", "2026-27x", "2026-"):
            with self.subTest(fiscal=fiscal):
                html = f'<a href="https://example.org/b">Wastewater Annual Collections Report FY {fiscal}</a>'
                self.assertEqual(published(html), [])

    def test_newest_report_wins_in_both_orders(self):
        older = '<a href="https://example.org/older">2026 Water Quality Report</a>'
        newer = '<a href="https://example.org/newer">2027 Annual Drinking Water Quality Report</a>'
        for rows in (older + newer, newer + older):
            self.assertEqual(published(rows), [{"what": "2027 Water Quality Report", "url": "https://example.org/newer"}])

    def test_old_reports_and_other_programs_do_not_trigger_an_update(self):
        html = ('<a href="/a">2025 Annual Drinking Water Quality Report</a>'
                '<a href="/b">Wastewater Annual Collections Report FY 2025-2026</a>'
                '<a href="/c">2027 Annual Report on Interbasin Transfers</a>'
                '<a href="/d">2027 Water Quality Reporting Schedule</a>')
        self.assertEqual(published(html), [])

    def test_markup_and_relative_link_preserve_encoded_query(self):
        html = "<A HREF='Annual Report.pdf?ver=A%26B&amp;lang=en'><span>2026</span>&nbsp;Water Quality Report</A>"
        self.assertEqual(published(html), [{"what": "2026 Water Quality Report",
                                            "url": "https://example.org/department/Annual%20Report.pdf?ver=A%26B&lang=en"}])

    def test_root_relative_link_preserves_encoded_components(self):
        html = '<a href="/Reports/Water%20Quality.pdf?ver=A%26B&amp;lang=en">2026 Water Quality Report</a>'
        self.assertEqual(published(html), [{"what": "2026 Water Quality Report",
                                            "url": "https://example.org/Reports/Water%20Quality.pdf?ver=A%26B&lang=en"}])
