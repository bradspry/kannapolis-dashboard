"""Area news when the Google Alert is unset or can't be read: the WordPress outlets' own search, under the same rules.
Fake sites only, no network."""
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

TODAY = dt.datetime.now(alerts.ZONE).date().isoformat()
FEED = "https://example.org/feed"


def post(link, title, excerpt="", when=f"{TODAY}T09:00:00"):
    return {"date": when, "link": link, "title": {"rendered": title},
            "excerpt": {"rendered": f"<p>{excerpt} [&hellip;]</p>\n", "protected": False}}


SP = [post("https://www.salisburypost.com/2026/12/15/kannapolis-appoints-beard-as-fire-chief/", "Kannapolis appoints Beard as fire chief",
           "KANNAPOLIS &mdash; Kirk Beard has been appointed."),
      post("https://www.salisburypost.com/2026/12/14/blotter/", "Blotter for Dec. 15", "In Rowan County ..."),
      post("https://www.salisburypost.com/2026/12/13/holiday-parade/", "Holiday parade draws crowds", "KANNAPOLIS &#8212; Thousands lined Main Street."),
      post("https://www.salisburypost.com/2026/12/12/obituary-jane-doe/", "Obituary: Jane Doe")]
QCN = [post("https://www.qcnews.com/news/u-s/north-carolina/kannapolis/longtime-firefighter-named-chief/",
            "Longtime Kannapolis firefighter Kirk Beard named new fire chief | Queen City News", when=f"{TODAY}T10:16:04")]


def site(responses):
    """fetch() for a fake web: the first matching prefix answers (bytes, a list/dict to send as JSON, or an exception)."""
    calls = []

    def fetch(url, retries=3):
        calls.append(url)
        for prefix, answer in responses.items():
            if url.startswith(prefix):
                if isinstance(answer, Exception):
                    raise answer
                return answer if isinstance(answer, bytes) else json.dumps(answer).encode()
        raise AssertionError(f"unexpected request {url}")
    return fetch, calls


class AlertFallbackTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name)
        for target in (patch.multiple(common, ROOT=self.out.parent, OUT=self.out), patch.multiple(alerts, OUT=self.out, HAND_ADDED=[]),
                       patch.object(alerts, "add_pictures"), patch.object(common, "PROBLEMS", [])):
            target.start()
            self.addCleanup(target.stop)

    def run_alerts(self, env, responses):
        fetch, calls = site(responses)
        with patch.dict(os.environ, env), patch.object(alerts, "fetch", fetch):
            if not env.get("GOOGLE_ALERTS_FEED"):
                os.environ.pop("GOOGLE_ALERTS_FEED", None)
            alerts.main()
        return json.loads((self.out / "alerts.json").read_text())["stories"], calls

    WP = {"https://www.salisburypost.com/wp-json/wp/v2/posts?search=": SP, "https://www.qcnews.com/wp-json/wp/v2/posts?search=": QCN}

    def test_unset_feed_uses_the_outlets_search_under_the_same_rules(self):
        stories, _ = self.run_alerts({"GOOGLE_ALERTS_FEED": ""}, self.WP)
        titles = sorted(s["title"] for s in stories)
        # The blotter isn't about Kannapolis; the parade has a Kannapolis dateline; Beard is one story from two outlets.
        self.assertEqual(titles, ["Holiday parade draws crowds", "Kannapolis appoints Beard as fire chief"])
        beard = next(s for s in stories if "Beard" in s["title"])
        self.assertEqual([l["outlet"] for l in beard["links"]], ["Salisbury Post", "Queen City News"])
        self.assertEqual(beard["links"][1]["title"], "Longtime Kannapolis firefighter Kirk Beard named new fire chief")
        self.assertEqual(beard["excerpt"], "KANNAPOLIS — Kirk Beard has been appointed.")
        self.assertFalse((self.out / "obit_hits.json").exists())  # obituary leads stay the alert's only
        self.assertTrue(any("not set; keeping the last list" in p for p in common.PROBLEMS))

    def test_unreadable_feed_uses_the_search_and_skips_stories_already_listed(self):
        (self.out / "alerts.json").write_text(json.dumps({"stories": [
            {"title": "Kannapolis appoints Beard as fire chief", "date": TODAY, "excerpt": "",
             "links": [{"outlet": "Salisbury Post", "title": "Kannapolis appoints Beard as fire chief", "url": SP[0]["link"]}]}]}))
        stories, calls = self.run_alerts({"GOOGLE_ALERTS_FEED": FEED}, {FEED: OSError("timed out"), **self.WP})
        self.assertEqual(calls[0], FEED)
        self.assertEqual(len(stories), 2)
        beard = next(s for s in stories if "Beard" in s["title"])
        self.assertEqual([l["url"] for l in beard["links"]], [SP[0]["link"], QCN[0]["link"]])
        self.assertTrue(any("couldn't read the alert feed" in p for p in common.PROBLEMS))

    def test_a_working_feed_never_asks_the_outlets(self):
        feed = (f'<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Kannapolis holiday concert</title>'
                f'<published>{TODAY}T12:00:00-05:00</published><link href="https://www.wbtv.com/news/concert/"/>'
                "<content>Open to all.</content></entry></feed>").encode()
        stories, calls = self.run_alerts({"GOOGLE_ALERTS_FEED": FEED}, {FEED: feed})
        self.assertEqual(calls, [FEED])
        self.assertEqual([s["title"] for s in stories], ["Kannapolis holiday concert"])

    def test_repeated_search_results_use_the_newest_copy_before_syndication(self):
        latest = post(SP[0]["link"], "Kannapolis names a new fire chief", when=f"{TODAY}T09:30:00")
        for order in ([SP[0], latest], [latest, SP[0]]):
            with self.subTest(first=order[0]["date"]):
                responses = {**self.WP, "https://www.salisburypost.com/wp-json/wp/v2/posts?search=": order}
                with patch.object(alerts, "fetch", site(responses)[0]):
                    self.assertEqual([p["title"] for p in alerts.wp_hits()], [
                        "Kannapolis names a new fire chief", "Longtime Kannapolis firefighter Kirk Beard named new fire chief",
                    ])
                stories, _ = self.run_alerts({"GOOGLE_ALERTS_FEED": ""}, responses)
                self.assertEqual([s["title"] for s in stories], ["Kannapolis names a new fire chief"])
                self.assertEqual([l["outlet"] for l in stories[0]["links"]], ["Salisbury Post", "Queen City News"])

    def test_one_outlet_down_still_reads_the_other(self):
        stories, _ = self.run_alerts({"GOOGLE_ALERTS_FEED": ""}, {"https://www.salisburypost.com/": RuntimeError("timed out"),
                                                                  "https://www.qcnews.com/": QCN})
        self.assertEqual([s["title"] for s in stories], ["Longtime Kannapolis firefighter Kirk Beard named new fire chief"])
        self.assertTrue(any("couldn't read Salisbury Post's WordPress search" in p for p in common.PROBLEMS))


if __name__ == "__main__":
    unittest.main()
