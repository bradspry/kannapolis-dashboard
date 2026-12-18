"""City stories reach the daily front page without extending explicitly dated past events."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_news as news
import build_frontpage as frontpage


def article(number, date, opening='<div class="article">'):
    return (f'{opening}<a href="/news/ID/{number}/story">Kannapolis park {number}</a>'
            f'<div class="articleAuthor">{date}</div>'
            '<div class="articleEntry"><p>Open all day...</p></div></div>')


class EventDatesTest(unittest.TestCase):
    def test_explicit_year_beats_rollover(self):
        self.assertIsNone(frontpage.event_date("Restrictions in place May 15, 2026", "2026-10-08"))
        self.assertEqual(frontpage.event_date("Nov. 2, 2026 through January 15, 2027", "2026-10-20"), "2027-01-15")
        self.assertEqual(frontpage.event_date("Ceremony on May 1 2028", "2026-10-08"), "2028-05-01")

    def test_unqualified_date_still_rolls_over(self):
        self.assertEqual(frontpage.event_date("Drop-off on Jan. 3", "2026-12-28"), "2027-01-03")

    def test_leap_day_around_a_year_boundary(self):
        self.assertEqual(frontpage.event_date("Deadline February 29", "2027-12-18"), "2028-02-29")
        self.assertIsNone(frontpage.event_date("Program began February 29", "2024-11-20"))
        self.assertIsNone(frontpage.event_date("After February 29, 2027", "2026-12-20"))

    def test_weekday_on_an_explicit_past_date_is_not_next_week(self):
        self.assertIsNone(frontpage.event_date("Will close Saturday, May 16, 2026", "2026-10-08"))
        self.assertEqual(frontpage.event_date("Will close Saturday", "2026-10-08"), "2026-10-10")

    def test_separated_historic_weekday_is_not_a_future_announcement(self):
        for phrase in ("Saturday — May 16, 2026", "Saturday afternoon, May 16, 2026",
                       "Saturday (May 16, 2026)", "May 16, 2026 (Saturday)",
                       "Saturday at 8 p.m., May 16, 2026"):
            with self.subTest(phrase=phrase):
                self.assertIsNone(frontpage.event_date("Will close " + phrase, "2026-10-08"))
        self.assertEqual(frontpage.event_date("Moved from Saturday, May 16, 2026 to Friday. Will reopen then.",
                                              "2026-10-08"), "2026-10-09")


class CityNewsTest(unittest.TestCase):
    def test_extra_classes_and_attributes_and_a_cut_short_teaser(self):
        raw = (article(1, "12/03/2026").split("<p>")[0] + "<p>continues" +
               article(2, "12/02/2026", '<div id="story" class="featured article archive" data-day="Wednesday">') +
               article(3, "12/01/2026", "<div class='article' data-day='Tuesday'>"))
        expected = ["Kannapolis park 1", "Kannapolis park 2", "Kannapolis park 3"]
        self.assertEqual([a["title"] for a in news.parse(raw)], expected)

    def test_two_dated_releases_keep_their_own_links_despite_identical_slugs(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            def write(name, data):
                (root / name).write_text(json.dumps(data))

            raw = article(1, "12/03/2026") + article(2, "12/04/2026")
            with patch.object(news, "fetch", return_value=raw), patch.object(news, "write_json", write):
                news.main()
            with patch.multiple(frontpage, OUT=root, MANUAL=root, write_json=write):
                frontpage.main()
            releases = json.loads((root / "news.json").read_text())["items"]
            self.assertEqual(len(releases), 2)
            stories = json.loads((root / "frontpage.json").read_text())["stories"]
            self.assertEqual([(s["title"], s["date"], s["links"][0]["url"]) for s in stories],
                             [(n["title"], n["date"], n["url"]) for n in releases])

    def test_a_slug_change_cannot_split_the_same_numbered_release(self):
        def link(path):
            return {"title": "City update", "outlet": "City of Kannapolis",
                    "url": "https://www.kannapolisnc.gov/news/ID/" + path}

        story = {"title": "City update", "date": "2026-12-01", "links": [link("7/notice")]}
        for path, expected in [("7/revised-notice", True), ("007?archive=1", True), ("8/notice", False)]:
            with self.subTest(path=path):
                other = {"title": "City update", "date": "2026-12-02", "links": [link(path)]}
                self.assertEqual(frontpage.same_story(story, other), expected)

    def test_an_undated_city_release_does_not_block_other_stories(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            def write(name, data):
                (root / name).write_text(json.dumps(data))
            raw = article(1, "12/03/2026") + article(2, "Not dated")
            with patch.object(news, "fetch", return_value=raw), patch.object(news, "write_json", write):
                news.main()
            with patch.multiple(frontpage, OUT=root, MANUAL=root, write_json=write):
                frontpage.main()
            self.assertEqual(len(json.loads((root / "news.json").read_text())["items"]), 2)
            stories = json.loads((root / "frontpage.json").read_text())["stories"]
            self.assertEqual([s["title"] for s in stories], ["Kannapolis park 1"])


if __name__ == "__main__":
    unittest.main()
