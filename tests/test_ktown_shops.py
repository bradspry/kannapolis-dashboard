"""Shops and Provisions share the same curated K-Town video lookup."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_ktown as show  # noqa: E402
import build_shops as shops  # noqa: E402


def clip(n):
    return {"id": f"v{n}", "url": f"https://example.org/watch?v=v{n}", "thumb": "poster",
            "title": f"Local story {n} | EP {n}", "published": f"2026-12-{n:02d}",
            "summary": "Local conversation", "short": False, "views": 4}


class ShopEpisodes(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.path = self.root / "ktown.json"
        self.info = {"ktown_episodes": [clip(11)["url"], clip(13)["url"]]}
        swap = patch.object(shops, "OUT", self.root)
        swap.start()
        self.addCleanup(swap.stop)

    def test_real_feed_output_with_an_audio_exclusive_keeps_the_selected_videos(self):
        self.path.write_text(json.dumps({"youtube_channel_id": "channel", "podcast_feed": "local"}))
        pod = {"page": "show", "audio": "local.mp3", "seconds": 42,
               "title": "Interview | EP 14", "published": "2026-12-14"}
        with patch.multiple(show, MANUAL=self.root, OUT=self.root,
                            videos=lambda _: [clip(12), clip(11), clip(13)], podcast=lambda _: [pod],
                            log=lambda _: None, write_json=lambda name, body: self.path.write_text(json.dumps(body))):
            show.main()
        self.assertIsNone(json.loads(self.path.read_text())["episodes"][0]["video"])
        links = shops.ktown_for(self.info)
        self.assertEqual([row["ep"] for row in links], [13, 11])
        self.assertEqual([row["url"] for row in links], [clip(13)["url"], clip(11)["url"]])
        self.assertEqual(links[0]["date"], "2026-12-13")
        self.assertEqual(links[0]["summary"], "Local conversation")

    def test_audio_only_never_guesses_a_video_by_episode_number(self):
        episode = {"ep": 11, "title": "Local story 11", "video": None, "audio": {"url": "local.mp3"}}
        self.path.write_text(json.dumps({"episodes": [episode]}))
        self.assertEqual(shops.ktown_for(self.info), [])

    def test_an_incomplete_sibling_cannot_mask_a_valid_video(self):
        ok = {"title": "Interview", "ep": 11, "published": "2026-12-11", "video": clip(11)}
        for other in (None, {}, {"video": "audio"}, {"video": {"id": "v13"}},
                      {**ok, "published": None}, {**ok, "video": {"id": "v13"}},
                      {**ok, "published": "2026-12-12", "video": {"id": "v11", "url": None}}):
            with self.subTest(other=other):
                self.path.write_text(json.dumps({"episodes": [other, ok]}))
                selected = shops.ktown_for(self.info)
                self.assertEqual([(row["ep"], row["date"], row["url"]) for row in selected],
                                 [(11, "2026-12-11", clip(11)["url"])])

    def test_missing_feed_or_no_hand_picked_links_returns_no_extras(self):
        self.assertEqual(shops.ktown_for(self.info), [])
        self.path.write_text(json.dumps({"episodes": None}))
        self.assertEqual(shops.ktown_for(self.info), [])
        self.assertEqual(shops.ktown_for({}), [])
