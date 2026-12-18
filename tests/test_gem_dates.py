"""The Gem's listing dates, including the abbreviated months the theatre sometimes posts. Offline."""
import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
from build_gem import parse_listings, parse_range  # noqa: E402

TODAY = dt.date(2026, 12, 16)


class GemDatesTest(unittest.TestCase):
    def test_full_month_names(self):
        self.assertEqual(parse_range("December 3-16", TODAY), ("2026-12-03", "2026-12-16"))
        self.assertEqual(parse_range("November 19 - December 2", TODAY), ("2026-11-19", "2026-12-02"))

    def test_abbreviated_months_across_the_new_year(self):
        self.assertEqual(parse_range("Dec. 17- Jan. 6", TODAY), ("2026-12-17", "2027-01-06"))
        self.assertEqual(parse_range("Jan. 9 - 22", TODAY), ("2027-01-09", "2027-01-22"))
        self.assertEqual(parse_range("Sept. 3 - Sept. 9", dt.date(2027, 8, 20)), ("2027-09-03", "2027-09-09"))

    def test_only_the_inferred_year_needs_a_leap_day(self):
        leap = dt.date(2028, 2, 20)
        self.assertEqual(parse_range("Feb. 29 – Mar. 3", leap), ("2028-02-29", "2028-03-03"))
        self.assertEqual(parse_range("Feb. 27–29", leap), ("2028-02-27", "2028-02-29"))
        self.assertEqual(parse_range("Feb. 29–Mar. 3", dt.date(2027, 2, 20)), (None, None))

    def test_explicit_year_is_not_guessed_from_refresh_day(self):
        self.assertEqual(parse_range("Dec. 3-16, 2025", TODAY), ("2025-12-03", "2025-12-16"))
        self.assertEqual(parse_range("Dec. 31 – Jan. 4, 2026", TODAY), ("2025-12-31", "2026-01-04"))
        self.assertEqual(parse_range("Dec. 31, 2025 - Jan. 4", TODAY), ("2025-12-31", "2026-01-04"))
        self.assertEqual(parse_range("Dec. 31, 2025 - Jan. 4, 2026", TODAY), ("2025-12-31", "2026-01-04"))

    def test_invalid_range_is_not_fabricated(self):
        for label in ("Dec. 3–Unlisted 9", "December 15–2", "Feb. 29–Mar. 5, 2026",
                      "Dec. 31, 2026 - Jan. 4, 2026", "Dec. 12–15, 20"):
            with self.subTest(label=label):
                self.assertEqual(parse_range(label, TODAY), (None, None))

    def test_unreadable_listing_does_not_suppress_its_sibling(self):
        page = "<h3>Feb. 30 – Mar. 3 | First</h3><h3>Dec. 17–Jan. 6 | Second (PG)</h3>"
        first, second = parse_listings(page, TODAY)
        self.assertEqual((first["dates"], first["start"], first["end"]), ("Feb. 30 – Mar. 3", None, None))
        self.assertEqual((second["title"], second["start"], second["end"]), ("Second", "2026-12-17", "2027-01-06"))

    def test_not_a_date(self):
        self.assertEqual(parse_range("Coming soon", TODAY), (None, None))
        self.assertEqual(parse_range("Ma 3-4", TODAY), (None, None))


if __name__ == "__main__":
    unittest.main()
