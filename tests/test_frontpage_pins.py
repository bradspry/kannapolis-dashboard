"""A pinned article can come back with a new tracking link or a corrected headline."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_frontpage as frontpage

URL = "https://www.salisburypost.com/2026/12/03/winter-music/"
PIN = {"url": URL, "date": "2026-12-03", "title": "Winter concert", "outlet": "Salisbury Post", "pinned": "2026-12-15"}


def publish(links, pins):
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder)
        (path / "frontpage_pins.json").write_text(json.dumps({"pins": pins}))
        stories = [{"title": "Updated concert schedule", "date": PIN["date"], "links": links}] if links else []
        (path / "alerts.json").write_text(json.dumps({"stories": stories}))
        with patch.multiple(frontpage, OUT=path, MANUAL=path, log=lambda line: None), \
                patch.object(frontpage, "write_json") as save:
            frontpage.main()
        return save.call_args.args[1]["stories"]


class PinsTest(unittest.TestCase):
    def test_same_article_marks_existing_reporting_instead_of_reviving_old_copy(self):
        for link in (URL, URL + "?utm_source=site", URL + "?outputType=amp", URL.rstrip("/").replace("www.", "")):
            with self.subTest(link=link):
                rows = publish([{"outlet": PIN["outlet"], "title": "Corrected", "url": link}], [PIN])
                self.assertEqual(len(rows), 1)
                self.assertEqual(rows[0]["pinned"], PIN["pinned"])
                self.assertEqual(rows[0]["title"], "Updated concert schedule")
                self.assertEqual(rows[0]["links"][0]["url"], link)

    def test_matching_secondary_outlet_keeps_lead_and_source_order(self):
        lead = {"title": "News", "outlet": "WBTV", "url": "https://www.wbtv.com/music/"}
        other = {"title": "Corrected", "outlet": PIN["outlet"], "url": URL + "?utm_medium=rss"}
        rows = publish([lead, other], [PIN])
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["pinned"], PIN["pinned"])
        self.assertEqual([link["outlet"] for link in rows[0]["links"]], ["WBTV", "Salisbury Post"])

    def test_pin_copy_survives_if_no_article_or_only_a_distinct_edition_exists(self):
        for link in (None, URL + "?id=7", URL.replace("/03/", "/04/"), URL.replace("salisburypost", "wbtv")):
            with self.subTest(link=link):
                rows = publish([{"title": "Another", "url": link, "outlet": "Paper"}] if link else [], [PIN])
                pinned = [s for s in rows if s.get("pinned")]
                self.assertEqual([row["title"] for row in pinned], [PIN["title"]])
                self.assertEqual(len(rows), 2 if link else 1)

    def test_query_order_cannot_duplicate_the_same_edition_or_replace_its_source_link(self):
        published = URL + "?edition=local&id=7&utm_source=feed"
        pin = dict(PIN, url=URL + "?id=7&edition=local")
        rows = publish([{"outlet": PIN["outlet"], "title": "Corrected", "url": published}], [pin])
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["title"], "Updated concert schedule")
        self.assertEqual(rows[0]["links"][0]["url"], published)
        self.assertEqual(rows[0]["pinned"], pin["pinned"])

    def test_order_inside_a_repeated_field_and_distinct_edition_values_still_matter(self):
        lead = {"outlet": PIN["outlet"], "title": "Corrected", "url": URL + "?id=7&id=8&edition=local"}
        for query in ("?edition=local&id=8&id=7", "?edition=state&id=7&id=8", "?edition=local&id=7"):
            with self.subTest(query=query):
                rows = publish([lead], [dict(PIN, url=URL + query)])
                self.assertEqual(len(rows), 2)
                self.assertEqual([s["title"] for s in rows if s.get("pinned")], [PIN["title"]])

    def test_two_saved_query_orders_restore_only_the_first_copy(self):
        pin = dict(PIN, url=URL + "?id=7&city=Kannapolis")
        reordered = dict(PIN, url=URL + "?city=Kannapolis&id=7")
        rows = publish([], [pin, reordered])
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["links"][0]["url"], pin["url"])

    def test_incomplete_manual_entries_do_not_stop_other_pins(self):
        for incomplete in (None, {}, dict(PIN, url=None), dict(PIN, url=[]), dict(PIN, url="  "),
                           dict(PIN, url="winter-music"), {"url": "https://example.org/another/"}):
            with self.subTest(incomplete=incomplete):
                rows = publish([], [incomplete, PIN])
                self.assertEqual([s["title"] for s in rows], [PIN["title"]])

    def test_incomplete_story_link_does_not_hide_a_good_secondary_or_inherit_its_words(self):
        other = {"title": "Secondary outlet account", "url": URL, "outlet": PIN["outlet"]}
        for incomplete in (None, {}, {"url": 42}, {"url": " "}, {"url": None}):
            with self.subTest(incomplete=incomplete):
                rows = publish([incomplete, other], [PIN])
                self.assertEqual(len(rows), 1)
                self.assertEqual(rows[0]["pinned"], PIN["pinned"])
                self.assertEqual(rows[0]["title"], other["title"])
                self.assertEqual([link["url"] for link in rows[0]["links"]], [URL])

    def test_parse_failure_is_local_to_that_entry_not_the_whole_refresh(self):
        original = frontpage.edition_key
        missing = "https://example.org/missing/"

        def lookup(value):
            if value == missing:
                raise ValueError("unreadable address")
            return original(value)

        link = {"url": URL, "title": "Corrected", "outlet": PIN["outlet"]}
        with patch.object(frontpage, "edition_key", side_effect=lookup):
            rows = publish([link, {**link, "url": missing}], [dict(PIN, url=missing), PIN])
        self.assertEqual(len(rows), 1)
        self.assertEqual([s["url"] for s in rows[0]["links"]], [URL])
        self.assertEqual(rows[0]["title"], "Updated concert schedule")
        self.assertEqual(rows[0]["pinned"], PIN["pinned"])

    def test_each_article_address_is_examined_once_for_many_pins(self):
        links = [{"outlet": "Paper", "url": URL, "title": "Corrected"},
                 {"outlet": "Other", "url": "https://example.org/music/", "title": "Another report"}]
        pins = [dict(PIN, url=URL + "?id=" + str(i)) for i in range(12)]
        with patch.object(frontpage, "edition_key", wraps=frontpage.edition_key) as keys:
            rows = publish(links, pins)
        self.assertEqual(len(rows), len(pins) + 1)
        self.assertEqual(keys.call_count, len(links) + len(pins))

    def test_saved_pin_can_restore_a_story_with_no_readable_source(self):
        rows = publish([{"outlet": "Paper", "title": "Incomplete"}], [PIN])
        self.assertEqual([s["title"] for s in rows], [PIN["title"]])
        self.assertEqual(rows[0]["links"][0]["url"], URL)

    def test_aliases_of_an_expired_story_restore_only_one_copy(self):
        rows = publish([], [PIN, {**PIN, "url": URL + "?utm_campaign=winter"}])
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["links"][0]["url"], URL)


if __name__ == "__main__":
    unittest.main()
