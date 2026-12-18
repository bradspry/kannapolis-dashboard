"""Replay editor corrections offline without changing the first outlet or publication day."""
import datetime as dt
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_alerts as alerts
import common


class AlertReplayTest(unittest.TestCase):
    lead = "https://www.wbtv.com/news/concert/"
    other = "https://www.wcnc.com/local/concert/"

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name)
        self.path = self.out / "alerts.json"
        self.day = dt.datetime.now(alerts.ZONE).date() - dt.timedelta(days=5)
        for target in (patch.multiple(common, ROOT=self.out.parent, OUT=self.out, PROBLEMS=[]),
                       patch.multiple(alerts, OUT=self.out, HAND_ADDED=[]), patch.object(alerts, "add_pictures"),
                       patch.dict(os.environ, {"GOOGLE_ALERTS_FEED": "https://example.org/feed"})):
            target.start()
            self.addCleanup(target.stop)

    def item(self, url, label="Saturday", day=0, edited=None):
        date = self.day + dt.timedelta(days=day)
        edit = "" if edited is None else f"<updated>{self.day + dt.timedelta(days=edited)}T18:00:00Z</updated>"
        return (f"<entry><title>Kannapolis winter concert: {label}</title><published>{date}T15:00:00Z</published>"
                f'{edit}<link href="{url}"/><content>Doors open {label}.</content></entry>')

    def refresh(self, *rows):
        body = ('<feed xmlns="http://www.w3.org/2005/Atom">' + "".join(rows) + "</feed>").encode()
        with patch.object(alerts, "fetch", return_value=body), patch.object(alerts, "wp_hits", return_value=[]) as fallback:
            alerts.main()
            fallback.assert_not_called()
        return json.loads(self.path.read_bytes())["stories"]

    def test_one_unreadable_record_does_not_block_fresh_and_saved_stories(self):
        first, = self.refresh(self.item(self.lead))
        new = self.item("https://www.wbtv.com/news/market/", "market", day=1)
        for broken in (None, {**first, "date": "2026-02-30"}, {**first, "title": ""},
                       {**first, "links": []}, {**first, "links": [{"url": ""}]}):
            with self.subTest(broken=broken):
                common.PROBLEMS.clear()
                self.path.write_text(json.dumps({"stories": [broken, first]}))
                stories = self.refresh(new)
                self.assertEqual([s["title"] for s in stories], ["Kannapolis winter concert: market", first["title"]])
                self.assertEqual(stories[1], first)
                self.assertTrue(any("couldn't read" in msg for msg in common.PROBLEMS))

    def test_a_partial_secondary_does_not_erase_an_outlet_or_block_a_correction(self):
        story, = self.refresh(self.item(self.lead), self.item(self.other, day=1))
        lead, other = story["links"]
        story["links"] = [lead, None, other]
        self.path.write_text(json.dumps({"stories": [story]}))
        result, = self.refresh(self.item(self.other, "Monday", day=1, edited=2))
        self.assertEqual(result["links"][0], lead)
        self.assertEqual([x["outlet"] for x in result["links"]], ["WBTV", "WCNC"])
        self.assertEqual(result["links"][1]["title"], "Kannapolis winter concert: Monday")

    def test_a_missing_lead_never_attaches_its_words_to_a_different_outlet(self):
        story, = self.refresh(self.item(self.lead), self.item(self.other, "Monday", day=1))
        other = story["links"][1]
        story.update(links=[None, other], image="old.jpg", image_from="WBTV", focus=[0.4, 0.2])
        self.path.write_text(json.dumps({"stories": [story]}))
        result, = self.refresh()
        self.assertEqual(result["links"], [other])
        self.assertEqual(result["title"], other["title"])
        self.assertFalse(result.get("excerpt"))
        self.assertFalse(any(k in result for k in ("image", "image_from", "focus")))

    def test_no_readable_replacement_does_not_overwrite_or_prune(self):
        for saved in ({"stories": [None]}, {"stories": {}}, {}):
            with self.subTest(saved=saved):
                self.path.write_text(json.dumps(saved))
                before = self.path.read_bytes()
                with patch.object(alerts, "add_pictures") as pictures, self.assertRaises(ValueError):
                    self.refresh()
                self.assertEqual(self.path.read_bytes(), before)
                pictures.assert_not_called()

    def test_replay_checks_each_saved_link_once_and_only_retained_stories_claim_pages(self):
        story, = self.refresh(self.item(self.lead))
        def one(i):
            link = {**story["links"][0], "url": f"https://www.wbtv.com/news/story-{i}/"}
            return {**story, "links": [link]}

        rows = [one(i) for i in range(20)]
        duplicate = {**story, "links": rows[0]["links"] + rows[-1]["links"]}
        self.path.write_text(json.dumps({"stories": [rows[0], duplicate, *rows[1:]]}))
        with patch.object(alerts, "page_key", wraps=alerts.page_key) as key:
            self.assertEqual(self.refresh(), rows)
            self.assertLessEqual(key.call_count, len(rows) + 2)

    def test_nonfinite_saved_revision_cannot_block_a_dated_correction(self):
        for stamp in (float("nan"), float("inf"), float("-inf")):
            with self.subTest(stamp=stamp):
                self.path.write_text('{"stories":[]}')
                story, = self.refresh(self.item(self.lead))
                story["links"][0]["source_time"] = stamp
                self.path.write_text(json.dumps({"stories": [story]}))
                clean, = self.refresh()
                self.assertNotIn("source_time", clean["links"][0])
                self.assertEqual(clean["title"], story["title"])
                result, = self.refresh(self.item(self.lead, "Sunday", edited=1))
                self.assertEqual(result["title"], "Kannapolis winter concert: Sunday")

    def test_incomplete_revision_metadata_falls_back_to_the_legacy_publication_day(self):
        story, = self.refresh(self.item(self.lead))
        story.update(updated="not set")
        story["links"][0]["source_time"] = ""
        self.path.write_text(json.dumps({"stories": [story]}))
        result, = self.refresh(self.item(self.lead, "Sunday", edited=1))
        self.assertEqual(result["title"], "Kannapolis winter concert: Sunday")
        self.assertNotIn("updated", result)
        self.assertEqual(result["date"], self.day.isoformat())

    def test_a_legacy_lead_can_reuse_its_story_title_but_not_for_other_outlets(self):
        story, = self.refresh(self.item(self.lead), self.item(self.other, day=1))
        for link in story["links"]:
            del link["title"]
        self.path.write_text(json.dumps({"stories": [story]}))
        restored, = self.refresh()
        self.assertEqual([l["outlet"] for l in restored["links"]], ["WBTV"])
        self.assertEqual(restored["links"][0]["title"], story["title"])
        self.assertEqual(restored["excerpt"], story["excerpt"])

    def test_lead_correction_replaces_stale_text_but_not_the_story_date(self):
        first = self.item(self.lead)
        self.refresh(first, self.item(self.other, day=1))
        revised = self.item(self.lead, "Sunday", edited=2)
        story, = self.refresh(revised)
        self.assertEqual(story["title"], "Kannapolis winter concert: Sunday")
        self.assertEqual(story["links"][0]["title"], story["title"])
        self.assertEqual(story["excerpt"], "Doors open Sunday.")
        self.assertEqual(story["date"], self.day.isoformat())
        self.assertEqual([l["outlet"] for l in story["links"]], ["WBTV", "WCNC"])
        snapshot = self.path.read_bytes()
        for row in (revised, first, self.item(self.lead, "Friday", edited=1)):
            self.refresh(row)
            self.assertEqual(self.path.read_bytes(), snapshot)

    def test_alias_of_secondary_does_not_replace_lead_or_duplicate_outlet(self):
        self.refresh(self.item(self.lead), self.item(self.other, day=1))
        alias = "https://wcnc.com/local/concert?utm_source=feed"
        story, = self.refresh(self.item(alias, "Sunday", day=1, edited=2))
        self.assertEqual(story["title"], "Kannapolis winter concert: Saturday")
        self.assertEqual(story["excerpt"], "Doors open Saturday.")
        self.assertEqual([l["url"] for l in story["links"]], [self.lead, self.other])
        self.assertEqual(story["links"][1]["title"], "Kannapolis winter concert: Sunday")

    def test_a_legacy_secondary_cannot_be_rewound_by_comparing_it_to_the_lead_date(self):
        story, = self.refresh(self.item(self.lead), self.item(self.other, "Wednesday", day=2))
        del story["links"][1]["source_time"]
        self.path.write_text(json.dumps({"stories": [story]}))
        saved, = self.refresh(self.item(self.other, "Tuesday", day=1))
        self.assertEqual(saved, story)

    def test_reordered_query_finds_the_stored_edition_without_rewriting_the_original_address(self):
        url = self.lead + "?id=7&amp;edition=local"
        self.refresh(self.item(url))
        changed = self.lead + "?edition=local&amp;utm_source=feed&amp;id=7&amp;outputType=amp"
        result, = self.refresh(self.item(changed, "Sunday", edited=2))
        self.assertEqual(result["title"], "Kannapolis winter concert: Sunday")
        self.assertEqual(result["links"][0]["url"], self.lead + "?id=7&edition=local")

    def test_meaningful_query_changes_and_ordered_repeated_values_are_distinct(self):
        url = self.lead + "?id=1&amp;id=2&amp;edition=local"
        old, = self.refresh(self.item(url))
        for suffix in ("?edition=local&amp;id=2&amp;id=1", "?edition=state&amp;id=1&amp;id=2"):
            saved, = self.refresh(self.item(self.lead + suffix, "Sunday", edited=2))
            self.assertEqual(saved, old)

    def test_distinct_query_is_not_evidence_for_overwriting_a_stored_edition(self):
        self.refresh(self.item(self.lead + "?id=1"))
        story = self.refresh(self.item(self.lead + "?id=2", "Sunday", edited=2))[0]
        self.assertEqual(story["title"], "Kannapolis winter concert: Saturday")

    def test_partial_amp_copy_does_not_erase_a_summary_or_attach_it_to_a_new_title(self):
        self.refresh(self.item(self.lead))
        alias = self.lead + "?outputType=amp"
        same = self.item(alias, edited=1).replace("Doors open Saturday.", "Most Read")
        self.assertEqual(self.refresh(same)[0]["excerpt"], "Doors open Saturday.")
        changed = self.item(alias, "Sunday", edited=2).replace("Doors open Sunday.", "")
        corrected, = self.refresh(changed)
        self.assertEqual(corrected["title"], "Kannapolis winter concert: Sunday")
        self.assertEqual(corrected["excerpt"], "")

    def test_publication_can_be_recovered_without_replacing_fresher_words(self):
        provisional = self.item(self.lead, "Sunday", edited=2).replace(
            f"<published>{self.day}T15:00:00Z</published>", "")
        for revised in (None, 1, 2):
            with self.subTest(revised=revised):
                self.path.write_text('{"stories":[]}')
                guessed, = self.refresh(provisional)
                self.assertEqual(guessed["date"], (self.day + dt.timedelta(days=2)).isoformat())
                earlier = self.item(self.lead, "Sunday", edited=revised).replace("Doors open Sunday.", "Earlier report")
                restored, = self.refresh(earlier)
                self.assertEqual(restored["date"], self.day.isoformat())
                self.assertEqual(restored["excerpt"], "Doors open Sunday.")
                self.assertEqual(restored["links"][0]["source_time"], guessed["links"][0]["source_time"])
                self.assertEqual(self.refresh(provisional), [restored])

    def test_an_explicit_date_is_not_backdated_by_an_older_copy_or_another_outlet(self):
        current, = self.refresh(self.item(self.lead, "Sunday", day=2))
        self.assertEqual(self.refresh(self.item(self.lead, "Sunday", day=1)), [current])
        other, = self.refresh(self.item(self.other, "Sunday"))
        self.assertEqual(other["date"], current["date"])

    def test_an_older_unrelated_issue_cannot_supply_a_provisional_publication_day(self):
        provisional = self.item(self.lead, "Sunday", edited=2).replace(
            f"<published>{self.day}T15:00:00Z</published>", "")
        current, = self.refresh(provisional)
        self.assertEqual(self.refresh(self.item(self.lead, "Earlier edition")), [current])

    def test_legacy_lead_can_take_a_provably_later_edit_without_guessing_publication(self):
        story, = self.refresh(self.item(self.lead, "Sunday", day=2))
        del story["links"][0]["source_time"]
        self.path.write_text(json.dumps({"stories": [story]}))
        for change in (self.item(self.lead, "Another issue", day=0, edited=3),
                       self.item(self.lead, "Sunday", day=0, edited=2)):
            self.assertEqual(self.refresh(change), [story])
        edit = self.item(self.lead, "Sunday", day=0, edited=3).replace("Doors open Sunday.", "New arrival times.")
        revised, = self.refresh(edit)
        self.assertEqual(revised["date"], story["date"])
        self.assertEqual(revised["excerpt"], "New arrival times.")
        self.assertEqual(self.refresh(self.item(self.lead, "Sunday", edited=1)), [revised])

    def test_legacy_row_can_accept_a_dated_correction(self):
        story, = self.refresh(self.item(self.lead))
        story["links"][0] = {k: story["links"][0][k] for k in ("title", "url", "outlet")}
        self.path.write_text(json.dumps({"stories": [story]}))
        updated, = self.refresh(self.item(self.lead, "Tuesday", edited=1))
        self.assertEqual(updated["title"], "Kannapolis winter concert: Tuesday")

    def test_date_only_prior_story_is_not_overwritten_by_an_older_or_ambiguous_row(self):
        story, = self.refresh(self.item(self.lead))
        story["links"][0] = {k: story["links"][0][k] for k in ("title", "url", "outlet")}
        self.path.write_text(json.dumps({"stories": [story]}))
        for row in (self.item(self.lead, "Monday", day=-2, edited=-1), self.item(self.lead, "Thursday")):
            self.assertEqual(self.refresh(row), [story])

    def test_unstamped_fallback_does_not_overwrite_a_confirmed_correction(self):
        saved = self.refresh(self.item(self.lead, "Friday", edited=1))
        fallback = {"title": "Kannapolis winter concert: Saturday", "date": self.day.isoformat(),
                    "excerpt": "Doors open Saturday.", "url": self.lead}
        with patch.dict(os.environ, {"GOOGLE_ALERTS_FEED": ""}), \
                patch.object(alerts, "wp_hits", return_value=[fallback]), patch.object(alerts, "add_pictures"):
            alerts.main()
        self.assertEqual(json.loads(self.path.read_bytes())["stories"], saved)


if __name__ == "__main__":
    unittest.main()
