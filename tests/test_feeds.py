"""Small publisher-shaped samples. All I/O is in a temporary directory or a fake feed."""
import datetime as dt
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_alerts as alerts
import build_compass as compass
import common


def atom(entries):
    return ('<feed xmlns="http://www.w3.org/2005/Atom">' + "".join(entries) + "</feed>").encode()


def entry(host, published, title="Kannapolis holiday concert", element="published"):
    return (f"<entry><title>{title}</title><{element}>{published}</{element}>"
            f'<link rel="alternate" href="https://www.{host}/news/concert/"/>'
            "<content>Open to all.</content></entry>")


def rss(*items):
    return ("<rss><channel>" + "".join(items) + "</channel></rss>").encode()


class FeedTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = self.root / "data" / "generated"
        self.out.mkdir(parents=True)
        for target in (patch.multiple(common, ROOT=self.root, OUT=self.out),
                       patch.multiple(alerts, OUT=self.out, HAND_ADDED=[]),
                       patch.multiple(compass, OUT=self.out, MANUAL=self.root)):
            target.start()
            self.addCleanup(target.stop)

    def test_atom_keeps_good_entries_and_uses_alternate_link(self):
        good = entry("wbtv.com", "2026-12-10T01:10:00Z", element="updated")
        good = good.replace("<link", '<link rel="self" href="https://example.org/feed"/><link')
        bad = ["<entry><title>Draft</title></entry>", entry("wcnc.com", "No date"),
               entry("wcnc.com", "2026-12-11T12:22:00Z", title="")]
        other = entry("wcnc.com", "2026-12-11T12:22:00Z")
        hits = alerts.hits(atom([other, *bad, good]))
        self.assertEqual([(a["date"], a["url"]) for a in hits],
                         [("2026-12-09", "https://www.wbtv.com/news/concert/"),
                          ("2026-12-11", "https://www.wcnc.com/news/concert/")])

    def test_rss_does_not_drop_a_valid_sibling_or_guess_a_timezone(self):
        good = ("<item><title>KANNAPOLIS concert</title><link>https://example.org/a</link>"
                "<pubDate>Wed, 16 Dec 2026 02:00:00 -0000</pubDate></item>")
        bad = ("<item><title>Incomplete</title></item>", good.replace("https://example.org/a", ""),
               good.replace("02:00:00", "bad date"))
        other = good.replace("/a</link>", "/b</link>").replace("02:00:", "18:00:")
        posts = compass.parse(rss(good, *bad, other))
        self.assertEqual([(p["url"], p["date"], p["kannapolis"]) for p in posts],
                         [("https://example.org/b", "2026-12-16", True),
                          ("https://example.org/a", "2026-12-15", True)])

    def test_same_day_syndication_uses_first_publication_in_either_feed_order(self):
        entries = [entry("wbtv.com", "2026-12-10T18:40:00Z"), entry("wcnc.com", "2026-12-10T17:00:00Z")]
        self.assertEqual(alerts.hits(atom(entries)), alerts.hits(atom(reversed(entries))))
        self.assertIn("wcnc.com", alerts.hits(atom(entries))[0]["url"])

    def test_compass_reordering_and_revisions_keep_the_newest_copy(self):
        def post(label, hour):
            return (f"<item><title>{label}</title><link>https://example.org/a</link>"
                    f"<pubDate>Wed, 16 Dec 2026 {hour}:00:00 GMT</pubDate></item>")
        one, two = post("Announcement", 15), post("Updated announcement", 18)
        forward = compass.parse(rss(one, two))
        self.assertEqual(forward, compass.parse(rss(two, one)))
        self.assertEqual(forward[0]["title"], "Updated announcement")

    def test_malformed_or_naive_publication_falls_back_to_a_dated_revision(self):
        for stamp in ("unknown", "2026-12-10T17:00:00", "2026-12-10T17:00:00Z"):
            with self.subTest(published=stamp):
                story = entry("wbtv.com", stamp).replace("<link", "<updated>2026-12-16T01:10:00Z</updated><link")
                day = "2026-12-10" if stamp.endswith("Z") else "2026-12-15"
                self.assertEqual([h["date"] for h in alerts.hits(atom([story]))], [day])

    def test_new_issue_of_the_same_url_survives_an_expired_copy(self):
        now = dt.datetime.now(dt.timezone.utc)
        old = now - dt.timedelta(days=alerts.DAYS + 2)
        one = entry("wbtv.com", old.isoformat(), "Kannapolis original")
        two = entry("wbtv.com", now.isoformat(), "Kannapolis revised")
        path = self.out / "alerts.json"
        saved = {"date": old.date().isoformat(), "title": "Kannapolis original",
                 "links": [{"url": "https://www.wbtv.com/news/concert/", "outlet": "WBTV"}]}
        with patch.dict(os.environ, {"GOOGLE_ALERTS_FEED": "https://example.org/feed"}), patch.object(alerts, "add_pictures"):
            for previous in ([], [saved]):
                with self.subTest(previous=len(previous)), patch.object(alerts, "fetch", return_value=atom([two, one])):
                    path.write_text(json.dumps({"stories": previous}))
                    alerts.main()
                    first = path.read_bytes()
                    self.assertEqual([(s["title"], s["date"]) for s in json.loads(first)["stories"]],
                                     [("Kannapolis revised", now.astimezone(alerts.ZONE).date().isoformat())])
                    alerts.main()
                    self.assertEqual(first, path.read_bytes())

    def test_fall_clock_change_compares_instants_not_local_wall_hours(self):
        first = entry("wbtv.com", "2026-11-01T01:30:00-04:00", "Kannapolis original")
        last = entry("wbtv.com", "2026-11-01T01:11:00-05:00", "Kannapolis correction")
        self.assertEqual([h["title"] for h in alerts.hits(atom([first, last]))], ["Kannapolis correction"])

    def test_same_url_atom_tie_is_order_independent_and_respects_updates(self):
        one = entry("wbtv.com", "2026-12-10T17:00:00Z", "Kannapolis winter")
        two = one.replace("winter", "autumn")
        tied = alerts.hits(atom([one, two]))
        self.assertEqual([h["title"] for h in tied], ["Kannapolis winter"])
        self.assertEqual(tied, alerts.hits(atom([two, one])))
        revised = two.replace("<link", "<updated>2026-12-10T18:00:00Z</updated><link")
        for batch in ([revised, one], [one, revised]):
            self.assertEqual([h["title"] for h in alerts.hits(atom(batch))], ["Kannapolis autumn"])

    def test_latest_edit_wins_without_changing_publication_or_syndication_order(self):
        revised = entry("wbtv.com", "2026-12-10T22:00:00Z", "Kannapolis revised")
        revised = revised.replace("<link", "<updated>2026-12-12T17:00:00Z</updated><link")
        stale = entry("wbtv.com", "2026-12-11T16:00:00Z", "Kannapolis outdated")
        second = entry("wcnc.com", "2026-12-11T15:00:00Z", "Kannapolis concert")
        for batch in ([stale, second, revised], [revised, second, stale]):
            actual = [(h["title"], h["date"]) for h in alerts.hits(atom(batch))]
            self.assertEqual(actual, [("Kannapolis revised", "2026-12-10"), ("Kannapolis concert", "2026-12-11")])

    def test_stale_edit_stamp_cannot_demote_a_new_issue_or_resurrect_replaced_copy(self):
        old = entry("wbtv.com", "2026-12-10T18:00:00Z", "Kannapolis old edition")
        new = entry("wbtv.com", "2026-12-11T12:00:00Z", "Regional edition")
        new = new.replace("<link", "<updated>2026-12-10T15:00:00Z</updated><link")
        chosen = alerts.hits(atom([new, old]))
        self.assertEqual([h["title"] for h in chosen], ["Regional edition"])
        self.assertEqual(alerts.keep(chosen[0]), "not about Kannapolis")

    def test_compass_reordering_same_day_ties_does_not_change_saved_news(self):
        (self.root / "compass.json").write_text(json.dumps({"feed": "https://example.org/feed"}))
        one = ("<item><title>Concert</title><link>https://example.org/a</link>"
               f"<pubDate>{dt.datetime.now(dt.timezone.utc):%a, %d %b %Y %H:%M:%S} GMT</pubDate></item>")
        two = one.replace("</item>", "<description>All welcome</description></item>")
        empty = one.replace("</item>", '<enclosure type="image/png" url=""/></item>')
        self.assertEqual(compass.parse(rss(empty, one)), compass.parse(rss(one, empty)))
        with patch.object(compass, "fetch", side_effect=[rss(one, two), rss(two, one)]):
            compass.main()
            path = self.out / "compass.json"
            first = path.read_bytes()
            compass.main()
            self.assertEqual(first, path.read_bytes())
            self.assertEqual([p["subtitle"] for p in json.loads(first)["posts"]], ["All welcome"])

    def test_unreadable_primary_uses_search_without_supplying_obituary_leads(self):
        now = dt.datetime.now(dt.timezone.utc)
        fallback = {"title": "Kannapolis arts fair", "excerpt": "Open to all.",
                    "date": now.astimezone(alerts.ZONE).date().isoformat(),
                    "url": "https://www.wbtv.com/news/fair/"}
        for payload in (rss(), atom([entry("wbtv.com", "unknown")])):
            with self.subTest(payload=payload), patch.dict(os.environ, {"GOOGLE_ALERTS_FEED": "https://example.org/feed"}), \
                    patch.object(alerts, "fetch", return_value=payload), patch.object(alerts, "add_pictures"), \
                    patch.object(alerts, "wp_hits", return_value=[fallback]) as search, patch.object(alerts, "save_obit_hits") as leads:
                path = self.out / "alerts.json"
                path.write_text('{"stories":[]}')
                alerts.main()
                search.assert_called_once_with()
                leads.assert_not_called()
                self.assertEqual([s["title"] for s in json.loads(path.read_bytes())["stories"]], [fallback["title"]])

    def test_valid_empty_unrelated_and_partial_atom_do_not_trigger_search(self):
        now = dt.datetime.now(dt.timezone.utc).isoformat()
        good = entry("wbtv.com", now)
        cases = [([], []), ([entry("wbtv.com", now, "Other town")], []),
                 ([entry("wcnc.com", "unknown"), good], ["Kannapolis holiday concert"])]
        for items, titles in cases:
            with self.subTest(items=items), patch.dict(os.environ, {"GOOGLE_ALERTS_FEED": "https://example.org/feed"}), \
                    patch.object(alerts, "fetch", return_value=atom(items)), patch.object(alerts, "add_pictures"), \
                    patch.object(alerts, "wp_hits", return_value=[]) as search, patch.object(alerts, "save_obit_hits") as leads:
                path = self.out / "alerts.json"
                path.write_text('{"stories":[]}')
                alerts.main()
                search.assert_not_called()
                leads.assert_called_once()
                self.assertEqual([s["title"] for s in json.loads(path.read_bytes())["stories"]], titles)

    def test_obituary_cache_error_does_not_discard_the_primary_news_feed(self):
        body = atom([entry("wbtv.com", dt.datetime.now(dt.timezone.utc).isoformat())])
        path = self.out / "alerts.json"
        path.write_text('{"stories":[]}')
        cache = self.out / "obit_hits.json"
        cache.write_text('{"hits":[{}]}')
        with patch.dict(os.environ, {"GOOGLE_ALERTS_FEED": "https://example.org/feed"}), \
                patch.object(alerts, "fetch", return_value=body), patch.object(alerts, "add_pictures"), \
                patch.object(alerts, "wp_hits", return_value=[]) as search, patch.object(common, "PROBLEMS", []) as problems:
            alerts.main()
            search.assert_not_called()
            self.assertEqual([s["title"] for s in json.loads(path.read_bytes())["stories"]], ["Kannapolis holiday concert"])
            self.assertEqual(cache.read_text(), '{"hits":[{}]}')
            self.assertTrue(any("obituary" in line for line in problems))
            self.assertFalse(any("couldn't read the alert feed" in line for line in problems))

    def test_feed_errors_distinguish_status_timeout_and_bad_xml_without_echoing_the_feed(self):
        feed = "https://example.org/feed"
        path = self.out / "alerts.json"
        path.write_text('{"stories":[]}')
        errors = [(urllib.error.HTTPError(feed, 429, "raw error", {}, None), "HTTP 429"),
                  (urllib.error.URLError(TimeoutError("raw error")), "TimeoutError")]
        with patch.dict(os.environ, {"GOOGLE_ALERTS_FEED": feed}), patch.object(alerts.time, "sleep"), \
                patch.object(alerts, "wp_hits", return_value=[]) as search:
            for err, reason in errors:
                with self.subTest(reason=reason), patch.object(alerts.urllib.request, "urlopen", side_effect=err), \
                        patch.object(alerts, "log") as log:
                    alerts.main()
                    lines = str(log.call_args_list)
                    self.assertNotIn(feed, lines)
                    self.assertNotIn("raw error", lines)
                    self.assertIn(reason, lines)
            with patch.object(alerts, "fetch", return_value=b"<feed>"), patch.object(alerts, "log") as log:
                alerts.main()
                self.assertIn("ParseError", str(log.call_args_list))
            self.assertEqual(search.call_count, len(errors) + 1)

    def test_obituary_leads_are_unique_within_a_batch_and_across_replays(self):
        one = {"title": "Obituary", "url": "https://example.org/obituary", "date": dt.date.today().isoformat()}
        alerts.save_obit_hits([one, one])
        path = self.out / "obit_hits.json"
        snapshot = path.read_bytes()
        alerts.save_obit_hits([one])
        self.assertEqual(snapshot, path.read_bytes())
        self.assertEqual(json.loads(snapshot)["hits"], [one])

    def test_image_feed_downloads_only_when_an_unresolved_headline_needs_one(self):
        one = {"links": [{"url": "https://www.wbtv.com/news/concert/", "outlet": "WBTV"}]}
        with patch.object(alerts, "fetch", return_value=rss()) as fetch:
            alerts.add_pictures([{**one, "image": "thumbs/alerts-a.jpg"}])
            fetch.assert_not_called()
            alerts.add_pictures([one])
            fetch.assert_called_once_with(alerts.RSS["wbtv.com"])

    def test_publisher_hide_list_survives_ingestion_and_replay(self):
        link = "https://example.org/concert"
        (self.root / "compass.json").write_text(json.dumps({"feed": "https://example.org", "hide": [{"url": link}]}))
        item = (f"<item><title>Concert</title><link>{link}</link>"
                f"<pubDate>{dt.datetime.now(dt.timezone.utc):%a, %d %b %Y %H:%M:%S} GMT</pubDate></item>")
        with patch.object(compass, "fetch", return_value=rss(item, item.replace(link, link + "-next"))):
            compass.main()
            saved = (self.out / "compass.json").read_bytes()
            compass.main()
            self.assertEqual(saved, (self.out / "compass.json").read_bytes())
            self.assertEqual([p["url"] for p in json.loads(saved)["posts"]], [link + "-next"])

    def test_alert_replay_and_interruption_preserve_the_saved_story(self):
        now = dt.datetime.now(dt.timezone.utc)
        hits = atom([entry("wbtv.com", now.isoformat()), entry("wcnc.com", (now - dt.timedelta(minutes=2)).isoformat())])
        with patch.dict(os.environ, {"GOOGLE_ALERTS_FEED": "https://example.org/feed"}), patch.object(alerts, "add_pictures"):
            with patch.object(alerts, "fetch", return_value=hits):
                alerts.main()
                path = self.out / "alerts.json"
                first = path.read_bytes()
                alerts.main()
                self.assertEqual(first, path.read_bytes())
                self.assertEqual([l["outlet"] for l in json.loads(first)["stories"][0]["links"]], ["WCNC", "WBTV"])
            with patch.object(alerts, "fetch", side_effect=OSError("source unavailable")):
                alerts.main()
                self.assertEqual(first, path.read_bytes())


if __name__ == "__main__":
    unittest.main()
