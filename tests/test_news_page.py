"""Small blocks of City News markup; no requests or writes outside the fixture."""
import itertools
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_news as news


def card(number, title=None, *, date="12/16/2026", lead="", href=None, before="", wrap="div", body="Details"):
    link = href or f"/news/ID/{number}/release"
    heading = f'<a href="{link}">{title or f"Update {number}"}</a>'
    return (f'<div class="article">{lead}<{wrap} class="articleHeadline">{before}{heading}</{wrap}>'
            f'<div class="articleAuthor">{date}</div><div class="articleEntry">{body}</div></div>')


def collect(page):
    result = {}
    with patch.multiple(news, fetch=lambda: page, log=Mock(), write_json=result.__setitem__):
        news.main()
    return result["news.json"]["items"]


class CityReleaseCards(unittest.TestCase):
    def test_headline_inside_the_link_outranks_an_earlier_archive_link(self):
        for tag in ("span", "h3", "div"):
            with self.subTest(tag=tag):
                sample = ('<div class="article"><a href="/news/ID/1/photo">Photo archive</a>'
                          f'<a href="/news/ID/8/current"><{tag} class="articleHeadline">Library <em>hours</em></{tag}></a>'
                          '<div class="articleAuthor">12/16/2026</div></div>')
                row, = collect(sample)
                self.assertEqual(row["title"], "Library hours")
                self.assertTrue(row["url"].endswith("/8/current"))

    def test_raw_text_mentioning_a_template_does_not_hide_later_cards(self):
        for text in ('<script type="text/plain">About the <template> element</script>',
                     '<style>/* Notes on the <template> element */</style>'):
            with self.subTest(text=text):
                page = card(1) + text + "<template>" + card(3) + "</template>" + card(2)
                self.assertEqual([r["title"] for r in collect(page)], ["Update 2", "Update 1"])

    def test_complete_duplicate_beats_longer_ellipsis_but_not_a_later_date(self):
        full = card(3, body="The library reopened.")
        for ending in ("...", "…"):
            teaser = card(3, body="This week the library announced" + ending)
            for page in (full + teaser, teaser + full):
                self.assertEqual(collect(page)[0]["snippet"], "The library reopened.")
            revised = card(3, date="12/17/2026", body="Revised hours" + ending)
            self.assertEqual(collect(full + revised)[0]["snippet"], "Revised hours…")
            self.assertEqual(collect(card(3, body="") + teaser)[0]["snippet"], "This week the library announced…")

    def test_editorial_examples_in_titles_or_textareas_leave_published_cards_visible(self):
        for example in ("<title>Working with a <template> element</title>",
                        '<textarea rows="3">About the <template> element</textarea>',
                        "<TEXTAREA>About the <template> element</TEXTAREA>"):
            with self.subTest(example=example):
                rows = collect(card(1) + example + card(2))
                self.assertEqual([r["title"] for r in rows], ["Update 2", "Update 1"])

    def test_template_boundaries_come_from_markup_not_a_textarea_explanation(self):
        hidden = "<template><textarea>Close the example with </template></textarea>" + card(3) + "</template>"
        rows = collect(card(1) + hidden + card(2))
        self.assertEqual([r["title"] for r in rows], ["Update 2", "Update 1"])

    def test_only_published_cards_are_included(self):
        for hidden in ["<!-- {} -->", "<template>{}</template>", '<template id="archive"><template>{}</template></template>']:
            with self.subTest(hidden=hidden):
                rows = collect(card(3) + hidden.format(card(2)) + card(1))
                self.assertEqual([r["title"] for r in rows], ["Update 3", "Update 1"])
        writer = Mock()
        with patch.multiple(news, fetch=lambda: "<!-- " + card(3) + " -->", log=Mock(), write_json=writer):
            with self.assertRaises(RuntimeError):
                news.main()
        writer.assert_not_called()

    def test_heading_outweighs_an_earlier_archive_link_even_with_nested_spans(self):
        first = '<a href="/news/ID/1/archive">Last month</a>'
        for tag in ["span", "div", "h2", "h3"]:
            with self.subTest(tag=tag):
                page = card(2, "Library <em>opening</em>", lead=first, wrap=tag, before="<span>News</span>")
                [row] = collect(page)
                self.assertEqual(row["title"], "Library opening")
                self.assertEqual(row["url"], "https://www.kannapolisnc.gov/news/ID/2/release")

    def test_empty_link_and_caption_do_not_erase_the_only_usable_anchor(self):
        page = ('<div class="article"><a href="/news/ID/1/photo"><img alt="Map"></a>'
                '<a href="/news/ID/2/update">Park update</a>'
                '<div class="articleEntry">Hours: <a href="/news/ID/1/photo">map</a>.</div></div>')
        [row] = collect(page)
        self.assertEqual(row["title"], "Park update")
        self.assertEqual(row["snippet"], "Hours: map.")

    def test_relative_links_and_character_references_are_decoded_once(self):
        [row] = collect(card(4, "R&amp;D &amp;amp; Co.", href="news/ID/4/release",
                             body="<div>August &amp; September</div><div>Free admission...</div>"))
        self.assertEqual(row["url"], "https://www.kannapolisnc.gov/news/ID/4/release")
        self.assertEqual(row["title"], "R&D &amp; Co.")
        self.assertEqual(row["snippet"], "August & September Free admission…")

    def test_one_record_per_city_id_before_the_limit_in_any_feed_order(self):
        copies = [
            card(8, "New schedule", href="/news/ID/8/current"),
            card(8, "Old schedule", date="12/15/2026", href="/news/ID/8/old"),
            card(8, "Preview", date="TBA", href="//www.kannapolisnc.gov/news/ID/8"),
            card(7),
        ]
        with patch.object(news, "MAX_ITEMS", 2):
            for ordering in itertools.permutations(copies):
                rows = collect("".join(ordering))
                self.assertEqual([r["title"] for r in rows], ["New schedule", "Update 7"])

    def test_equal_dates_are_stable_and_a_complete_teaser_wins_a_duplicate(self):
        rows = [card(5, "Road work", body="First paragraph"), card(5, "Road work", body=""), card(6)]
        for ordering in itertools.permutations(rows):
            stories = collect("".join(ordering))
            self.assertEqual([s["title"] for s in stories], ["Update 6", "Road work"])
            self.assertEqual(stories[1]["snippet"], "First paragraph")
