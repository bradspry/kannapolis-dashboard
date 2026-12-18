"""Cannon Ballers headlines: in-memory RSS and no image requests."""
import datetime as dt
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_baseball as baseball  # noqa: E402


def article(i, *, kind="wins", stamp=None, title=None):
    label = title or f"Kannapolis {kind} {i}"
    date = stamp or f"Wed, 16 Dec 2026 {i:02d}:00:00 GMT"
    return (f"<item><title>{label}</title><link>https://example.org/item/{i}</link>"
            f'<pubDate>{date}</pubDate><image href="https://example.org/photo/{i}"/></item>')


def rss(*items):
    return ("<rss><channel>" + "".join(items) + "</channel></rss>").encode()


class TeamNewsTest(unittest.TestCase):
    def read(self, data):
        with (patch.object(baseball.urllib.request, "urlopen", return_value=io.BytesIO(data)),
              patch.object(baseball, "Thumbs") as thumbs):
            thumbs.return_value.get.side_effect = lambda url: url
            posts = baseball.news()
            return posts, thumbs.return_value

    def test_newest_recap_and_feature_quotas_before_thumbnails(self):
        rows = [article(i) for i in range(5, 13)] + [article(i, kind="announces") for i in range(13, 23)]
        a, th = self.read(rss(*rows))
        b, _ = self.read(rss(*reversed(rows)))
        self.assertEqual(a, b)
        self.assertEqual([p["url"].split("/")[-1] for p in a], [str(i) for i in range(22, 14, -1)] +
                         [str(i) for i in range(12, 6, -1)])
        self.assertEqual(th.get.call_count, 14)

    def test_duplicates_do_not_use_an_extra_slot(self):
        newer = article(12, stamp="Wed, 16 Dec 2026 17:00:00 GMT", title="Kannapolis wins again")
        rows = [newer, *[article(i) for i in range(12, 6, -1)]]
        for ordered in (rows, reversed(rows)):
            posts, _ = self.read(rss(*ordered))
            self.assertEqual(len({p["url"] for p in posts}), 6)
            self.assertEqual(posts[0]["title"], "Kannapolis wins again")

    def test_bad_sibling_and_utc_rollover(self):
        posts, _ = self.read(rss(article(6, stamp="unconfirmed"), article(7, stamp="Thu, 17 Dec 2026 02:00:00 GMT")))
        self.assertEqual([p["date"] for p in posts], ["2026-12-16"])

    def test_repeated_autumn_hour_is_sorted_by_instant(self):
        early = article(1, stamp="Sun, 01 Nov 2026 01:55:00 -0400")
        later = article(2, stamp="Sun, 01 Nov 2026 01:10:00 -0500")
        posts, _ = self.read(rss(early, later))
        self.assertEqual([p["title"] for p in posts], ["Kannapolis wins 2", "Kannapolis wins 1"])

    def test_unavailable_is_not_a_confirmed_empty_feed(self):
        for data in (b"<rss/>", rss(article(1, stamp="unknown"))):
            with self.subTest(data=data):
                posts, th = self.read(data)
                self.assertIsNone(posts)
                th.prune.assert_not_called()
        self.assertEqual(self.read(rss())[0], [])
        self.assertEqual(self.read(rss(article(1, title="Another town's meeting")))[0], [])

    def test_schedule_still_refreshes_if_the_feed_loses_its_channel(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "cannonballers.json").write_text(json.dumps({"teams": {"T": "Visiting team"}}))
            (folder / "baseball.json").write_text(json.dumps({"news": [{"title": "Saved"}]}))
            games = [f"{dt.date(2027, 4, 1) + dt.timedelta(i)},{'home' if i % 2 else 'away'},T,18:00," for i in range(132)]
            (folder / "cannonballers_2027.csv").write_text("date,home,opponent,time,note\n" + "\n".join(games))
            with (patch.multiple(baseball, MANUAL=folder, OUT=folder), patch.object(baseball, "write_json") as write,
                  patch.object(baseball.urllib.request, "urlopen", return_value=io.BytesIO(b"<rss/>"))):
                baseball.main()
                name, data = write.call_args.args
                self.assertEqual(name, "baseball.json")
                self.assertEqual(data["news"], [{"title": "Saved"}])
                self.assertEqual(len(data["games"]), 132)
