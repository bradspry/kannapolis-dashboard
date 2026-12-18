"""A broken cached entry must not stop otherwise healthy newsrooms or pins."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_alerts as alerts  # noqa: E402
import build_frontpage as front  # noqa: E402
from common import PROBLEM_RE  # noqa: E402

CITY = {"title": "Water service update", "date": "2026-12-16", "url": "https://www.kannapolisnc.gov/news/ID/25/release"}
LOCAL = {"title": "Orchestra recital", "date": "2026-12-08", "url": "https://example.org/arts"}
PRESS = {"title": "Season finale", "date": "2026-12-03",
         "links": [{"title": "Season finale", "url": "https://example.org/sports", "outlet": "Paper"}]}


def publish(*, city=(), posts=(), stories=(), pins=(), previous=None):
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        for name, payload in (("compass", {"posts": posts}), ("alerts", {"stories": stories}),
                              ("news", {"items": city}), ("frontpage_pins", {"pins": pins})):
            (folder / (name + ".json")).write_text(json.dumps(payload))
        if previous is not None:
            (folder / "frontpage.json").write_text(json.dumps({"stories": previous}))
        logs = []
        with patch.multiple(front, OUT=folder, MANUAL=folder, log=logs.append), patch.object(front, "write_json") as save:
            front.main()
            if not save.called:
                return json.loads((folder / "frontpage.json").read_text())["stories"], logs
            return save.call_args.args[1]["stories"], logs


class FrontPageRecoveryTest(unittest.TestCase):
    def test_bad_cached_record_does_not_stop_the_other_newsrooms(self):
        for section in ("posts", "stories", "city"):
            for item in (None, {}, {"title": None, "date": "2026-12-10", "url": "https://example.org/missing"}):
                with self.subTest(section=section, row=item):
                    records = {"city": [CITY], "posts": [LOCAL], "stories": [PRESS]}
                    records[section].insert(0, item)
                    rows, _ = publish(**records)
                    self.assertEqual([r["title"] for r in rows], [CITY["title"], LOCAL["title"], PRESS["title"]])

    def test_an_invalid_iso_day_does_not_break_merging(self):
        for source, item in (("posts", LOCAL), ("stories", PRESS), ("city", CITY)):
            with self.subTest(source=source):
                rows, logs = publish(**{source: [dict(item, date="2026-02-30"), item]})
                self.assertEqual([r["date"] for r in rows], [item["date"]])
                self.assertTrue(any(PROBLEM_RE.search(line) for line in logs))

    def test_bad_optional_excerpt_in_a_readable_alert_does_not_cost_its_headline(self):
        current, _ = alerts.read_stories({"stories": [dict(PRESS, excerpt={"text": "old data"})]}, "2026-12-01")
        rows, _ = publish(stories=current, city=[CITY])
        self.assertEqual([(r["title"], r["dek"]) for r in rows], [(CITY["title"], ""), (PRESS["title"], "")])

    def test_fallback_lead_keeps_its_own_words_only(self):
        rows, _ = publish(stories=[dict(PRESS, title=None, excerpt="Not the surviving title")])
        self.assertEqual([(r["title"], r["dek"]) for r in rows], [(PRESS["links"][0]["title"], "")])

    def test_invalid_pin_date_cannot_restore_a_missing_copy_but_live_pins_still_match(self):
        bad = dict(LOCAL, outlet="Local paper", date="December 8")
        rows, _ = publish(city=[CITY], pins=[bad, dict(bad, url=CITY["url"])])
        self.assertEqual([r["title"] for r in rows if r.get("pinned")], [CITY["title"]])

    def test_bad_only_input_keeps_saved_page_but_valid_empty_input_can_clear_it(self):
        rows, logs = publish(stories=[{"links": []}], previous=[LOCAL])
        self.assertEqual(rows, [LOCAL])
        self.assertTrue(any(PROBLEM_RE.search(line) for line in logs))
        self.assertEqual(publish(previous=[LOCAL])[0], [])

    def test_nonlist_collection_is_not_evidence_of_empty_publication(self):
        rows, logs = publish(stories=[PRESS], posts=None, city={"items": []})
        self.assertEqual([s["title"] for s in rows], [PRESS["title"]])
        self.assertTrue(any(PROBLEM_RE.search(line) for line in logs))
        self.assertEqual(publish(stories=None, previous=[LOCAL])[0], [LOCAL])
