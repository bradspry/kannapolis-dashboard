"""Keep the current conservation headline and dates tied to their own City sections."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_drought as drought  # noqa: E402

HEAD = "<h2>Current Drought Conditions</h2>"
LEVEL = "<p>Level 2, Mandatory Restrictions effective Dec. 20, 2026.</p>"
NEWS = "<h2>Drought News</h2>"
END = "<h2>What Does This Mean</h2>"
DATE = "<p>Nov. 3, 2026</p>"
LINK = '<a href="/news/ID/461/v">Voluntary Conservation</a>'
ROW = {"date": "2026-11-03", "title": "Voluntary Conservation", "url": "https://www.kannapolisnc.gov/news/ID/461/v"}


def parse(body):
    with patch.object(drought, "get", return_value=body.encode()):
        return drought.city_status()


class CityDroughtTest(unittest.TestCase):
    def test_prior_headline_inside_archives_is_not_the_current_status(self):
        archived = '<p>Level 1, Voluntary effective Nov. 3, 2026.</p>'
        with self.assertRaises(RuntimeError):
            parse(HEAD + "<p>Awaiting update.</p>" + NEWS + archived + LINK + END)

    def test_unfinished_status_cannot_borrow_a_date_from_an_earlier_release(self):
        with self.assertRaises(RuntimeError):
            parse(HEAD + "<p>Level 2, Mandatory Restrictions</p>" + NEWS + DATE +
                  '<a href="/news/ID/461/v">Restrictions effective Nov. 3, 2026</a>' + END)

    def test_missing_news_section_cannot_use_the_effective_day_as_a_publication_date(self):
        city = parse(HEAD + LEVEL + LINK + END)
        self.assertEqual((city["level"], city["effective"]), (2, "2026-12-20"))
        self.assertEqual(city["news"], [])

    def test_split_annotated_heading_and_single_quoted_link(self):
        city = parse(HEAD + LEVEL + "<h2>Drought&nbsp;<span>News</span></h2>" +
                     DATE + "<A HREF='/news/ID/461/v'><b>Voluntary</b> Conservation</A>" + END)
        self.assertEqual(city["news"], [ROW])

    def test_undated_article_does_not_copy_the_preceding_story_date(self):
        page = HEAD + LEVEL + NEWS + DATE + LINK + '<p><a href="/news/ID/462/x">Related report</a></p>' + END
        self.assertEqual(parse(page)["news"], [ROW])

    def test_invalid_date_does_not_affect_the_following_valid_story(self):
        page = HEAD + LEVEL + NEWS + "<p>Feb. 30, 2026</p>" + LINK + DATE + LINK + END
        self.assertEqual(parse(page)["news"], [ROW])

    def test_distinct_dates_on_same_day_and_repeated_read_more(self):
        page = (HEAD + LEVEL + NEWS + DATE + LINK + '<a href="/news/ID/461/v">(read more)</a>' +
                DATE + '<a href="/news/ID/462/x">Second report</a>' + END)
        self.assertEqual(parse(page)["news"], [ROW, {**ROW, "title": "Second report",
                                                     "url": "https://www.kannapolisnc.gov/news/ID/462/x"}])

    def test_explanatory_section_does_not_contribute_links(self):
        city = parse(HEAD + LEVEL + NEWS + "<h2>What Does <em>This</em> Mean?</h2>" + DATE + LINK)
        self.assertEqual(city["news"], [])

    def test_split_current_heading_does_not_select_an_earlier_level(self):
        page = ('<p>Level 1, Voluntary effective Nov. 3, 2026.</p><h2>Current <span>Drought</span> Conditions</h2>' +
                LEVEL + NEWS + DATE + LINK + END)
        self.assertEqual(parse(page), {"level": 2, "name": "Mandatory Restrictions", "effective": "2026-12-20", "news": [ROW]})

    def test_markup_without_whitespace_between_heading_and_copy(self):
        body = HEAD + "Level 2, Mandatory effective Dec. 20, 2026." + NEWS + "Nov. 3, 2026 " + LINK + END
        self.assertEqual(parse(body), {"level": 2, "name": "Mandatory", "effective": "2026-12-20", "news": [ROW]})

    def test_two_slugs_for_one_release_do_not_consume_two_positions(self):
        body = HEAD + LEVEL + NEWS + DATE + LINK + DATE + LINK.replace("/461/v", "/461/alternate") + END
        self.assertEqual(parse(body)["news"], [ROW])

    def test_title_text_not_eligible_for_preceding_publication_day(self):
        first = '<a href="/news/ID/461/v">Restrictions beginning Dec. 3, 2026</a>'
        second = '<a href="/news/ID/462/x">Follow-up</a>'
        self.assertEqual(parse(HEAD + LEVEL + NEWS + DATE + first + second + END)["news"],
                         [{**ROW, "title": "Restrictions beginning Dec. 3, 2026"}])

    def test_does_not_take_a_level_number_prefix(self):
        with self.assertRaises(RuntimeError):
            parse(HEAD + "<p>Level 12, Example effective Nov. 3, 2026.</p>" + NEWS + END)

    def test_nested_inline_runs_do_not_split_the_month_or_title(self):
        body = HEAD + LEVEL.replace("Dec.", "De<b>c.</b>") + NEWS + DATE + LINK.replace("Conservation", "Conserv<i>ation</i>") + END
        self.assertEqual(parse(body)["news"], [ROW])

    def test_lifted_restrictions_read_as_level_zero_with_a_misspelled_news_date(self):
        lifted = "<p>The City of Kannapolis lifts all Drought-Related Water Restrictions, effective December 18, 2026.</p>"
        link = '<a href="/news/ID/470/lifts">Kannapolis Lifts All Drought-Related Water Restrictions</a>'
        city = parse(HEAD + lifted + "<h2>Drought News &amp; Updates</h2><p>Decemember 18, 2026 |</p>" + link + DATE + LINK + END)
        self.assertEqual((city["level"], city["name"], city["effective"]), (0, "No Water Restrictions", "2026-12-18"))
        self.assertEqual([n["date"] for n in city["news"]], ["2026-12-18", "2026-11-03"])
