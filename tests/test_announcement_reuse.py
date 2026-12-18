"""Extract a qualifying notice from the exact page already read, not a later copy."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_obits as notices  # noqa: E402


URL = "https://example.org/notice"
RECORD = {"@type": "Person", "name": "Example", "deathDate": "December 10, 2026"}
PAGE = ('<p>This example lived in Kannapolis for a long time.</p>'
        f'<script type="application/ld+json">{json.dumps(RECORD)}</script>')


def publish(*pages):
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        hits = [{"url": URL, "date": "2026-12-11", "title": "Example"}]
        (root / "obit_hits.json").write_text(json.dumps({"hits": hits}))
        with (patch.multiple(notices, OUT=root, ROOTS=root / "unused", HOMES=[],
                             kannapolis_today=lambda: dt.date(2026, 12, 14)),
              patch.object(notices, "fetch", side_effect=pages) as fetch,
              patch.object(notices, "Thumbs"), patch.object(notices.time, "sleep"),
              patch.object(notices, "write_json") as save):
            notices.main()
            return fetch.call_count, save.call_args.args[1]


class AnnouncementReuseTests(unittest.TestCase):
    def test_valid_notice_survives_when_the_origin_would_be_unavailable_on_retry(self):
        reads, result = publish(PAGE, TimeoutError())
        self.assertEqual(reads, 1)
        self.assertEqual([o["url"] for o in result["obits"]], [URL])
        self.assertEqual(result["leads_seen"], [])

    def test_later_copy_cannot_mix_identity_and_local_connection(self):
        _, result = publish(PAGE, PAGE.replace("Example", "Different"))
        self.assertEqual([o["name"] for o in result["obits"]], ["Example"])

    def test_page_without_a_local_connection_is_still_skipped(self):
        reads, result = publish(PAGE.replace("Kannapolis", "elsewhere"))
        self.assertEqual((reads, result["obits"]), (1, []))

    def test_manually_listed_page_still_reads_once(self):
        with patch.object(notices, "fetch", return_value=PAGE) as fetch:
            record = notices.read_roots(URL, {"home_name": "Example"})
        fetch.assert_called_once_with(URL)
        self.assertEqual(record["name"], "Example")
