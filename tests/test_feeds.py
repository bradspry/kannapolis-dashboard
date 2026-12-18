"""Small publisher-shaped samples. All I/O is in a temporary directory or a fake feed."""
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
        hits = alerts.hits(atom([*bad, good]))
        self.assertEqual([(a["date"], a["url"]) for a in hits],
                         [("2026-12-09", "https://www.wbtv.com/news/concert/")])

    def test_rss_does_not_drop_a_valid_sibling_or_guess_a_timezone(self):
        good = ("<item><title>KANNAPOLIS concert</title><link>https://example.org/a</link>"
                "<pubDate>Wed, 16 Dec 2026 02:00:00 -0000</pubDate></item>")
        bad = ("<item><title>Incomplete</title></item>", good.replace("https://example.org/a", ""),
               good.replace("02:00:00", "bad date"))
        posts = compass.parse(rss(*bad, good))
        self.assertEqual([(p["date"], p["kannapolis"]) for p in posts], [("2026-12-15", True)])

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
