"""City procurement tables and deadlines, with synthetic page text only."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_notices as notices  # noqa: E402

HEAD = "<tr><th>Bid#</th><th>Title</th><th>File</th><th>Due</th><th>Addenda</th><th>Status</th></tr>"
ROW = ('<tr><td>001</td><td>Example work</td><td><a href="/doc">Contract</a></td>'
       '<td>Monday, November 30, 2026 11:00 am</td><td><a href="/details">Addendum</a></td><td>Open</td></tr>')
TABLE = "<table>" + HEAD + ROW + "</table>"


class CityBidsTest(unittest.TestCase):
    def test_bid_table_not_the_nearest_layout_table(self):
        before = "<table><tr><td>Contact</td></tr></table>"
        for page in (before + TABLE, TABLE + "footer " * 400, "intro " * 400 + before + TABLE):
            with self.subTest(length=len(page)):
                [bid] = notices.bids(page)
                self.assertEqual((bid["number"], bid["title"], bid["due"]), ("001", "Example work", "2026-11-30T11:00"))
                self.assertEqual(bid["document"]["url"], notices.SITE + "/doc")
                self.assertEqual([a["label"] for a in bid["addenda"]], ["Addendum"])

    def test_formatting_on_rows_does_not_hide_records(self):
        page = TABLE.replace("Bid#", "Bid&nbsp;#").replace("<tr>", '<tr class="data">').replace('"', "'")
        [bid] = notices.bids(page)
        self.assertEqual(bid["document"]["url"], notices.SITE + "/doc")
        self.assertEqual(bid["status"], "Open")

    def test_missing_table_keeps_last_list_but_explicit_empty_clears(self):
        prev = [{"number": "old", "status": "Open"}]
        for content, expected in [("<table><tr><td>Contact</td></tr></table>", prev),
                                  (f"<table>{HEAD}<tr><td>001</td><td>Unreadable</td></tr></table>", prev),
                                  (f"<table>{HEAD}<tr><td colspan='6'>No open bids</td></tr></table>", [])]:
            with self.subTest(content=content), tempfile.TemporaryDirectory() as tmp:
                (Path(tmp) / "notices.json").write_text(json.dumps({"bids": prev}))
                with patch.multiple(notices, OUT=Path(tmp), fetch=lambda _: content), patch.object(notices, "write_json") as save:
                    notices.main()
                    self.assertEqual(save.call_args.args[1]["bids"], expected)

    def test_printed_deadline_never_defaults_to_midnight(self):
        for clock, expected in [("4 pm", "16:00"), ("4:00 P.M.", "16:00"), ("noon", "12:00"),
                                ("12:00 am", "00:00"), ("12:00 pm", "12:00")]:
            with self.subTest(clock=clock):
                self.assertEqual(notices.due("November 30, 2026 - " + clock), "2026-11-30T" + expected)
        self.assertIsNone(notices.due("November 30, 2026"))

    def test_bad_deadline_keeps_raw_text_and_valid_sibling(self):
        first = ROW.replace("Monday, November 30, 2026 11:00 am", "February 30, 2027 3 pm")
        bad, good = notices.bids("<table>" + HEAD + first + ROW + "</table>")
        self.assertIsNone(bad["due"])
        self.assertEqual(bad["due_text"], "February 30, 2027 3 pm")
        self.assertEqual(good["due"], "2026-11-30T11:00")
